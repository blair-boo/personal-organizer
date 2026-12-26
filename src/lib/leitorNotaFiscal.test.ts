import { describe, expect, it } from 'vitest';
import { folha } from './leitorFolhaDeTeste';
import { itemUnicoDaNota, itensDaNota, lerDescricaoDoProduto, lerNotaFiscal, notaTemDados } from './leitorNotaFiscal';

const DANFE = folha(`
RECEBEMOS DE Loja Exemplo de Eletros Ltda OS PRODUTOS CONSTANTES DA NOTA FISCAL ABAIXO                                  NF-e
                                                                                      CHAVE DE ACESSO
                                                                                      3527.0311.2223.3300.0181.5500.1000.0012.3411.2345.6787
INSCRIÇÃO ESTADUAL                 INSC. EST. SUBST. TRIB.      CNPJ                  CHAVE DE ACESSO P/ CONSULTA
083000000                                                       11.222.333/0001-81    35270311222333000181550010000012341123456787
DESTINATÁRIO/REMETENTE
NOME/RAZÃO SOCIAL                                                           CNPJ / CPF              DATA DA EMISSÃO
Pessoa Inventada da Silva                                                   529.982.247-25          12.03.2027
ENDEREÇO                                   BAIRRO/DISTRITO                  CEP                     DATA DE SAÍDA/ENTRADA
Rua de Exemplo 100                         Centro                           01000-000               14.03.2027
CÁLCULO DO IMPOSTO
BASE CÁLCULO ICMS      VALOR DO ICMS       BASE CÁLCULO ICMS ST       VALOR DO ICMS ST        VALOR TOTAL PRODUTOS
          7.500,00             900,00                      0,00                   0,00                    7.200,00
VALOR DO FRETE         VALOR DO SEGURO     DESCONTO                   OUTRAS DESPESAS         VALOR DO IPI       VALOR TOTAL DA NF
          300,00                 0,00                      0,00                   0,00                0,00             7.500,00
DADOS DOS PRODUTOS/SERVIÇOS
CÓD. PROD.      DESCRIÇÃO DO PRODUTO/SERVIÇO             NCM/SH       CST   CFOP     UN    QTDE.    VL. UNIT.      VL. TOTAL     Bc. ICMS
5000000001   EVAP AR COND SPLIT INVERTER 12K -             8415.10.11   200   6108     UN        2    2.100,0000      4.200,00     4.300,00
                LG - S4NQ12JA3WC.EB2GAMZ                                                                                          101,78
5000000002      REFRIG CONSUL CRM44 220V                 8418.10.00   200   6108     UN        1    3.000,0000      3.000,00     3.100,00
CÁLCULO DO ISSQN
`);

describe('lerNotaFiscal (DANFE)', () => {
  const nota = lerNotaFiscal(DANFE);

  it('lê chave, emissão, valor, frete e loja', () => {
    expect(nota).toMatchObject({ chave: '35270311222333000181550010000012341123456787', emissao: '2027-03-12', valorTotal: 7500, frete: 300, loja: 'Loja Exemplo de Eletros Ltda', cnpjLoja: '11222333000181' });
  });

  it('lê cada produto com marca e modelo quando estão na descrição', () => {
    expect(nota.produtos).toMatchObject([
      { nome: 'Evap AR Cond Split Inverter 12K', marca: 'LG', modelo: 'S4NQ12JA3WC.EB2GAMZ', quantidade: 2, valor: 4200 },
      { nome: 'Refrig Consul CRM44 220V', marca: 'Consul', modelo: 'CRM44', quantidade: 1, valor: 3000 },
    ]);
  });

  it('um item só: valor da nota com o frete, sem dados de quem comprou', () => {
    const item = itemUnicoDaNota(nota);
    expect(item).toMatchObject({ valor: 7500, data_compra: '2027-03-12', marca: null });
    expect(item.observacoes).toContain('Frete de R$ 300,00 incluído no valor.');
    expect(item.observacoes).toContain('Loja Exemplo de Eletros Ltda (CNPJ 11.222.333/0001-81)');
    expect(JSON.stringify(item)).not.toMatch(/Inventada|529|Rua de Exemplo/);
  });

  it('um item para cada produto escolhido', () => {
    expect(itensDaNota(nota, [nota.produtos[1]])).toMatchObject([{ nome: 'Refrig Consul CRM44 220V', valor: 3000 }]);
    expect(itemUnicoDaNota(nota, [nota.produtos[1]]).valor).toBe(3300);
  });
});

describe('lerNotaFiscal (cupom)', () => {
  it('lê os itens em duas linhas e a chave do QR Code', () => {
    const nota = lerNotaFiscal(folha(`
LOJA EXEMPLO COMERCIO LTDA
CNPJ: 11.222.333/0001-81
001 7890000000001 LIQUIDIFICADOR MONDIAL L99 WB 127V
1 UN X 199,90          199,90
002 7890000000002 JOGO DE FACAS TRAMONTINA 2 UN X 50,00 100,00
VALOR TOTAL R$         299,90
Emissão: 12/03/2027 14:33
`, ['https://www.fazenda.exemplo.gov.br/qrcode?p=35270311222333000181550010000012341123456787|2|1|1|ABC']));
    expect(nota).toMatchObject({ chave: '35270311222333000181550010000012341123456787', emissao: '2027-03-12', valorTotal: 299.9, loja: 'LOJA EXEMPLO COMERCIO LTDA' });
    expect(nota.produtos).toMatchObject([{ marca: 'Mondial', valor: 199.9 }, { nome: 'Jogo DE Facas Tramontina', marca: 'Tramontina', quantidade: 2, valor: 100 }]);
  });

  it('aguenta o que a foto do cupom lê errado: código, descrição em duas linhas e chave quebrada', () => {
    const nota = lerNotaFiscal(folha(`
001 789000PPAANAOA1 LIQUIDIFICADOR MONDIAL
L99 WB 127V
1 UN X 199,90  199, 90
002 JOGO FACAS TRAMONTINA
2 UN X 50,00  100,00
CHAVE DE ACESSO
3527 0311 2223 3300 0181 5500 1000 0012
3411 2345 6787
NFC-e n 1234 Serie 1 12/03/2027 14:33:10
`));
    expect(nota).toMatchObject({ chave: '35270311222333000181550010000012341123456787', emissao: '2027-03-12' });
    expect(nota.produtos.map((p) => [p.descricao, p.quantidade, p.valor])).toEqual([['LIQUIDIFICADOR MONDIAL L99 WB 127V', 1, 199.9], ['JOGO FACAS TRAMONTINA', 2, 100]]);
  });

  it('data de outro mês que não o da chave fica em branco', () => {
    const nota = lerNotaFiscal(folha('Emissão: 12/08/2027', ['35270311222333000181550010000012341123456787']));
    expect(nota.emissao).toBeNull();
  });

  it('papel sem nada de nota não conta como leitura', () => {
    expect(notaTemDados(lerNotaFiscal(folha('Lista de compras\npão e leite')))).toBe(false);
  });
});

describe('lerDescricaoDoProduto', () => {
  it('medida e tensão não viram modelo', () => {
    expect(lerDescricaoDoProduto('Ventilador de parede 60cm 220V')).toMatchObject({ marca: null, modelo: null });
  });
});
