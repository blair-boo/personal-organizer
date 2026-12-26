import { describe, expect, it } from 'vitest';
import { folha } from './leitorFolhaDeTeste';
import { ehCertidaoDeDebitos, lerCertidaoIptu, lerCobrancaIptu, sugerirCampos } from './leitorIptu';

const HOJE = '2027-01-20';

describe('lerCobrancaIptu', () => {
  it('lê notificação com a tabela de vencimentos', () => {
    const c = lerCobrancaIptu(folha(`
IPTU 2027   Notificação de Lançamento
CADASTRO DO IMÓVEL (Nº DO IPTU)          DATA BASE        EXERCÍCIO
000.123.0045-6                           01/01/2027       2027
VENCIMENTO
1ª) 09/02/2027      184,00
2ª) 09/03/2027      184,00
3ª) 09/04/2027      184,00
TOTAL A PAGAR (R$)
552,00
`), HOJE);
    expect(c).toMatchObject({ inscricao: '000.123.0045-6', ano: '2027', valorTotal: 552, quantidade: 3 });
    expect(c.parcelas).toEqual([
      { numero: 1, vencimento: '2027-02-09', valor: 184, linha_digitavel: null },
      { numero: 2, vencimento: '2027-03-09', valor: 184, linha_digitavel: null },
      { numero: 3, vencimento: '2027-04-09', valor: 184, linha_digitavel: null },
    ]);
  });

  it('lê boleto de uma parcela, com a linha digitável', () => {
    const c = lerCobrancaIptu(folha(`
PREFEITURA MUNICIPAL DE EXEMPLO
Parcela: 1/10        DATA DE VENCIMENTO        NÚMERO DO IPTU
                     09/02/2027                000.123.0045-6
81610000001-6 84001234000-5 00000000000-0 00000000001-8
`), HOJE);
    expect(c.quantidade).toBe(10);
    expect(c.parcelas).toEqual([{ numero: 1, vencimento: '2027-02-09', valor: 184, linha_digitavel: '816100000016840012340005000000000000000000000018' }]);
  });

  it('sem as datas de cada parcela, devolve só a quantidade', () => {
    const c = lerCobrancaIptu(folha('TOTAL DE PARCELAS      1º VENCIMENTO      ÚLTIMO VENCIMENTO\n10                     09/02/2027         09/11/2027'), HOJE);
    expect(c).toMatchObject({ quantidade: 10, parcelas: [] });
  });
});

describe('lerCertidaoIptu', () => {
  const TEXTO = `
CERTIDÃO CONJUNTA DE DÉBITOS
TRIBUTOS IMOBILIÁRIOS
Nº da Certidão: 12345678/2027                     Data de expedição: 23/01/2027 14:35:22
IMÓVEL CONTRIBUINTE 000.123.0045-6
Inscrição imobiliária: 000.123.0045-6
Proprietário: PESSOA INVENTADA
NÃO CONSTAM DÉBITOS de IPTU e demais tributos
Válida por 90 (noventa) dias a contar da data de emissão.
`;
  it('lê e calcula a validade', () => {
    expect(lerCertidaoIptu(folha(TEXTO))).toEqual({ numero: '12345678/2027', inscricao: '000.123.0045-6', expedicao: '2027-01-23', validade: '2027-04-23', situacao: 'Não constam débitos' });
  });
  it('sabe que é certidão, não cobrança', () => {
    expect(ehCertidaoDeDebitos(TEXTO)).toBe(true);
    expect(ehCertidaoDeDebitos('IPTU 2027 Total de parcelas 10')).toBe(false);
  });
});

describe('sugerirCampos', () => {
  it('sugere CNPJ, datas e valor', () => {
    expect(sugerirCampos(folha('Contrato nº 2027-88\nEmpresa Exemplo CNPJ 11.222.333/0001-81\nVencimento: 10/05/2027\nValor total: R$ 1.250,00'), HOJE)).toEqual([
      { nome: 'CNPJ', conteudo: '11.222.333/0001-81' },
      { nome: 'Número', conteudo: '2027-88' },
      { nome: 'Vencimento', conteudo: '10/05/2027' },
      { nome: 'Valor', conteudo: 'R$ 1.250,00' },
    ]);
  });
});
