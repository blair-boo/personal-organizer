import { describe, expect, it } from 'vitest';
import { folha } from './leitorFolhaDeTeste';
import { documentoTemDados, lerDocumentoPessoal, lerVisto, vistoTemDados } from './leitorPessoais';

// Pessoas, números e lugares inventados. Os números têm dígito verificador certo só para o teste passar por ele.
const HOJE = '2027-04-01';
const ler = (modelo: string, texto: string, codigos?: string[]) => lerDocumentoPessoal(modelo, folha(texto, codigos), HOJE);

describe('CIN', () => {
  const FRENTE = `
Nome / Name
ANA BEATRIZ EXEMPLO DA SILVA
Nome Social / Social Name

Registro Geral - CPF / Personal Number      Sexo / Sex
529.982.247-25                              F
Data de Nascimento / Date of Birth          Nacionalidade / Nationality
15 / 01 / 1990                              BRASILEIRA
Naturalidade / Place of Birth               Data de Validade / Date of Expiry
CAMPINAS / SP                               20 / 05 / 2036
`;
  const VERSO = `
Filiação / Filiation
MARIA EXEMPLO DA SILVA
JOAO EXEMPLO DA SILVA
Órgão Expedidor / Card Issuer
SECRETARIA DE SEGURANCA PUBLICA
Local / Place of Issue              Data de Emissão / Issue Date
CAMPINAS / SP                       20 / 05 / 2026
IDBRA1234567897<<<<<<<<<<<<<<<
9001158F3605200BRA<<<<<<<<<<<2
SILVA<<ANA<BEATRIZ<EXEMPLO<DA<
`;
  it('lê frente e verso', () => {
    expect(ler('cin', FRENTE + VERSO)).toEqual({
      valores: {
        Nome: 'Ana Beatriz Exemplo da Silva', 'Número (CPF)': '529.982.247-25', Sexo: 'Feminino', 'Data de nascimento': '1990-01-15', Nacionalidade: 'Brasileira', Naturalidade: 'Campinas / SP',
        Filiação: 'Maria Exemplo da Silva e Joao Exemplo da Silva', 'Órgão expedidor': 'SECRETARIA DE SEGURANCA PUBLICA', 'Local de emissão': 'Campinas / SP', Emissão: '2026-05-20',
      },
      validade: '2036-05-20',
      livres: [],
    });
  });
  it('CPF com dígito errado fica em branco', () => {
    expect(ler('cin', FRENTE.replace('247-25', '247-26')).valores['Número (CPF)']).toBeUndefined();
  });
});

describe('CNH', () => {
  it('não usa a 1ª habilitação como emissão', () => {
    const lida = ler('cnh', `
2 e 1 NOME E SOBRENOME                              1ª HABILITAÇÃO
ANA BEATRIZ EXEMPLO DA SILVA                        10/02/2009
3 DATA, LOCAL E UF DE NASCIMENTO
15/01/1990, CAMPINAS, SP
4a DATA EMISSÃO          4b VALIDADE           ACC
12/03/2026               10/03/2036
4c DOC. IDENTIDADE / ÓRG. EMISSOR / UF
1234567 SSP SP
4d CPF                   5 Nº REGISTRO         9 CAT. HAB.
529.982.247-25           62472927637           AB
NACIONALIDADE
BRASILEIRO
FILIAÇÃO
MARIA EXEMPLO DA SILVA
OBSERVAÇÕES
A EAR
LOCAL
CAMPINAS, SP
`);
    expect(lida).toEqual({
      valores: { 'Número de registro': '62472927637', Categoria: 'AB', '1ª habilitação': '2009-02-10', Emissão: '2026-03-12', Local: 'Campinas / SP', Observações: 'A EAR' },
      validade: '2036-03-10',
      livres: [],
    });
  });
});

describe('PID', () => {
  it('lê só a página dos dados', () => {
    const lida = ler('pid', `
CIRCULAÇÃO INTERNACIONAL DE AUTOMOTORES
PERMISSÃO INTERNACIONAL PARA DIRIGIR
Número/Nº  123456789
Validade/Valid until  10/03/2029
Emitida por/Issued by  DETRAN
Cidade/UF/At  CAMPINAS/SP          Data/Date  12/03/2026
Número da CNH/Number of            62472927637
domestic driving permit
`);
    expect(lida).toMatchObject({ valores: { Número: '123456789', 'Emitida por': 'DETRAN', 'Cidade e UF': 'Campinas / SP', Emissão: '2026-03-12', 'Número da CNH': '62472927637' }, validade: '2029-03-10' });
    expect(documentoTemDados(ler('pid', 'Restrições de utilização'))).toBe(false);
  });
});

describe('Passaporte', () => {
  it('número e validade vêm da faixa de leitura mecânica', () => {
    const lida = ler('passaporte', `
TIPO/TYPE     PAÍS EMISSOR/ISSUING COUNTRY     PASSAPORTE Nº/PASSPORT No
P             BRA                              FX123450
NATURALIDADE/PLACE OF BIRTH
CAMPINAS/SP
FILIAÇÃO/FILIATION
MARIA EXEMPLO DA SILVA
JOAO EXEMPLO DA SILVA
DATA DE EXPEDIÇÃO/DATE OF ISSUE                AUTORIDADE/AUTHORITY
20 NOV/NOV 2024                                DPF
VÁLIDO ATÉ/DATE OF EXPIRY
19 NOV/NOV 2034
P<BRASILVA<<ANA<BEATRIZ<<<<<<<<<<<<<<<<<<<<<
FX123456<5BRA9001158F3411193<<<<<<<<<<<<<<02
`);
    expect(lida).toMatchObject({
      valores: { Número: 'FX123456', Tipo: 'P', 'País emissor': 'Brasil', Naturalidade: 'Campinas / SP', Filiação: 'Maria Exemplo da Silva e Joao Exemplo da Silva', Expedição: '2024-11-20', 'Autoridade emissora': 'DPF' },
      validade: '2034-11-19',
    });
  });
  it('sem a faixa conferida, o número fica em branco', () => {
    expect(ler('passaporte', 'PASSAPORTE Nº\nFX123456').valores).toEqual({});
  });
});

describe('Título de eleitor', () => {
  it('lê o e-Título', () => {
    expect(ler('titulo_eleitor', `
NOME DO ELEITOR                                            FILIAÇÃO
ANA BEATRIZ EXEMPLO DA SILVA                               MARIA EXEMPLO DA SILVA
DATA DE NASCIMENTO     INSCRIÇÃO          ZONA    SEÇÃO    JOAO EXEMPLO DA SILVA
15/01/1990             102385010671       033     0123     CÓDIGO DE VALIDAÇÃO
MUNICÍPIO / UF                            DATA DE EMISSÃO  AB12.CD34.EF56.GH78
CAMPINAS / SP                             10/05/2018
`).valores).toMatchObject({ Inscrição: '102385010671', Zona: '033', Seção: '0123', 'Município e UF': 'Campinas / SP', Emissão: '2018-05-10', 'Código de validação (e-Título)': 'AB12.CD34.EF56.GH78' });
  });
});

describe('Certidões', () => {
  it('nascimento: a emissão é a data da assinatura', () => {
    const lida = ler('certidao_nascimento', `
NOME: ANA BEATRIZ EXEMPLO DA SILVA
MATRÍCULA: 104539 01 55 2013 1 00012 021 0000123 21
DATA DE NASCIMENTO POR EXTENSO                                DIA       MÊS      ANO
Quinze de janeiro de dois mil e treze                         15        01       2013
HORA        MUNICÍPIO DE NASCIMENTO E UNIDADE DA FEDERAÇÃO
08:35       CAMPINAS - SP
MUNICÍPIO DE REGISTRO E UNIDADE DA FEDERAÇÃO        LOCAL DE NASCIMENTO        SEXO
CAMPINAS - SP                                       HOSPITAL EXEMPLO           FEMININO
FILIAÇÃO
MARIA EXEMPLO DA SILVA
JOAO EXEMPLO DA SILVA
AVÓS
JOSE EXEMPLO e RITA EXEMPLO
DATA DO REGISTRO POR EXTENSO                        NÚMERO DA DECLARAÇÃO DE NASCIDO VIVO
Vinte de janeiro de dois mil e treze                30-12345678-9
OBSERVAÇÕES/AVERBAÇÕES
Nada consta.
NOME DO OFÍCIO                                      O conteúdo da certidão é verdadeiro. Dou fé
1º Oficial de Registro Civil de Exemplo             Data e local:
                                                    Campinas, 5 de março de 2026
`);
    expect(lida.valores).toMatchObject({
      Matrícula: '104539 01 55 2013 1 00012 021 0000123 21', 'Data de nascimento': '2013-01-15', 'Hora de nascimento': '08:35', Naturalidade: 'Campinas / SP', 'Município de registro': 'Campinas / SP', 'Local de nascimento': 'Hospital Exemplo',
      Sexo: 'Feminino', Filiação: 'Maria Exemplo da Silva e Joao Exemplo da Silva', 'Data do registro': '2013-01-20', 'Número da DNV': '30-12345678-9', Averbações: 'Nada consta.', 'Data de emissão da certidão': '2026-03-05',
    });
  });
  it('sem data perto da assinatura, a emissão fica em branco', () => {
    expect(ler('certidao_nascimento', 'DATA DE NASCIMENTO\n15/01/2013\nData e local:\n').valores).toEqual({ 'Data de nascimento': '2013-01-15' });
  });
  it('casamento', () => {
    expect(ler('certidao_casamento', `
NOMES                                             CPF
ANA BEATRIZ EXEMPLO DA SILVA                      529.982.247-25
CARLOS EXEMPLO DE SOUZA                           111.444.777-35
MATRÍCULA
104539 01 55 2013 1 00012 021 0000123 21
DATA DO REGISTRO DO CASAMENTO (POR EXTENSO)
Dez de maio de dois mil e treze
REGIME DE BENS DO CASAMENTO
COMUNHÃO PARCIAL DE BENS
Data e Local: 5 de março de 2026, Campinas
`).valores).toMatchObject({ 'CPF dos dois': '529.982.247-25 e 111.444.777-35', 'Data do registro': '2013-05-10', 'Regime de bens': 'Comunhão Parcial de Bens', 'Data de emissão da certidão': '2026-03-05' });
  });
});

describe('Outros', () => {
  it('SUS pelo código de barras', () => {
    expect(ler('sus', 'ANA BEATRIZ EXEMPLO DA SILVA\nData Nasc.: 15/01/1990   Sexo: F', ['898001160660761']).valores).toEqual({ 'Número do cartão': '898 0011 6066 0761', Nome: 'Ana Beatriz Exemplo da Silva', 'Data de nascimento': '1990-01-15', Sexo: 'Feminino' });
  });
  it('certificado de reservista', () => {
    const lida = ler('militar', `
Tipo de Documento                RA                  CPF
Certificado de Reservista        12.345.678901-2     529.982.247-25
Nome
CARLOS EXEMPLO DE SOUZA
Filiação
MARIA EXEMPLO DE SOUZA
JOSE EXEMPLO DE SOUZA
Local e Data de Nascimento       Amparo legal
CAMPINAS, SP                     Reservista de 2ª categoria
24/01/1990
Expedido(a) em:       Incorporado/matriculado       Licenciado/desligado/demitido
30/11/2010            01/03/2010                    30/11/2010
Tempo de Serviço
00 ano, 08 meses e 29 dias
`);
    expect(lida).toMatchObject({
      valores: { Tipo: 'Reservista', RA: '12.345.678901-2', CPF: '529.982.247-25', Filiação: 'Maria Exemplo de Souza e Jose Exemplo de Souza', 'Local de nascimento': 'Campinas / SP', 'Data de nascimento': '1990-01-24', Expedição: '2010-11-30', Categoria: '2ª categoria', Incorporação: '2010-03-01', Licenciamento: '2010-11-30', 'Tempo de serviço': '00 ano, 08 meses e 29 dias' },
      validade: null,
    });
  });
  it('PIS, CPF e CTPS', () => {
    expect(ler('pis', 'PIS/PASEP 120.56412.84-7').valores).toEqual({ Número: '120.56412.84-7' });
    expect(ler('cpf', 'Número do CPF 529.982.247-25').valores).toEqual({ Número: '529.982.247-25' });
    expect(ler('ctps', 'Número: 0012345   Série: 00123   UF: SP').valores).toEqual({ Número: '0012345', Série: '00123', UF: 'SP' });
  });
  it('vacinas impressas viram campos', () => {
    expect(ler('vacinacao', 'Vacina            Dose        Data\nFEBRE AMARELA     Dose única  12/03/2020\nCOVID-19          2ª dose     10/08/2021').livres).toEqual([
      { nome: 'Febre amarela, dose única', conteudo: '12/03/2020' },
      { nome: 'Covid-19, 2ª dose', conteudo: '10/08/2021' },
    ]);
  });
  it('pacto antenupcial em texto corrido', () => {
    expect(ler('pacto_escritura', 'Livro nº 1234, folhas 045/047. Aos dez dias do mês de maio do ano de dois mil e treze, no 14º Tabelião de Notas de Exemplo, compareceram').valores).toEqual({
      Cartório: '14º Tabelião de Notas de Exemplo', Livro: '1234', Folha: '045/047', Data: '2013-05-10',
    });
  });
});

describe('Visto', () => {
  it('lê o visto americano', () => {
    expect(lerVisto(folha(`
Issuing Post Name                    Control Number
SAO PAULO                            20262190840001
Surname
SILVA
Given Name                           Visa Type /Class
ANA BEATRIZ                          R B1/B2
Passport Number        Sex     Birth Date      Nationality
FX123456               F       15JAN1990       BRAZ
Entries      Issue Date        Expiration Date
M            07AUG2021         05AUG2031
Annotation
VNUSASILVA<<ANA<BEATRIZ<<<<<<<<<<<<<<<<<<<<<
N1234567<7BRA9001158F3108055B1<<<<<<<<<<<<<<
`), HOJE)).toEqual({
      pais: 'Estados Unidos', tipo: 'B1/B2', numero: 'N1234567', numero_controle: '20262190840001', posto_emissor: 'Sao Paulo', entradas: 'multiplas', passaporte_numero: 'FX123456', emissao: '2021-08-07', validade: '2031-08-05', anotacoes: null,
    });
  });
  it('outra coisa não conta', () => {
    expect(vistoTemDados(lerVisto(folha('uma foto qualquer'), HOJE))).toBe(false);
  });
});

describe('Colunas vizinhas e campos sem dado', () => {
  it('título impresso: o texto da coluna da esquerda não vira filiação nem zona', () => {
    const { valores } = ler('titulo_eleitor', `
                                                  FILIAÇÃO
REPÚBLICA DE EXEMPLO                              MARIA EXEMPLO DA SILVA
                                                  JOAO EXEMPLO DA SILVA
                                                  ZONA         SEÇÃO
15/01/1990                                        55           0123
`);
    expect(valores).toMatchObject({ Filiação: 'Maria Exemplo da Silva e Joao Exemplo da Silva', Seção: '0123' });
    expect(valores.Zona).toBeUndefined();
  });

  it('"Não informado" e "Não consta" não são nomes', () => {
    expect(ler('cin', 'Nome Social / Social Name\nNÃO INFORMADO').valores['Nome social']).toBeUndefined();
    expect(ler('certidao_nascimento', 'GÊMEO          NOME E MATRÍCULA DO(S) GÊMEO(S)\nNÃO            NÃO CONSTA').valores.Gêmeos).toBe('Não');
  });

  it('visto: o número do passaporte na faixa do pé não vira número do visto', () => {
    const visto = lerVisto(folha(`
Passport Number          Expiration Date
FX123456                 09FEB2030
A00000012
VNUSASILVA<<ANA<BEATRIZ<<<<<<<<<<<<<<<<<<<<<
FX123456<5BRA9001158F3002094<<<<<<<<<<<<<<<<
`), HOJE);
    expect(visto).toMatchObject({ numero: 'A00000012', passaporte_numero: 'FX123456' });
  });
});
