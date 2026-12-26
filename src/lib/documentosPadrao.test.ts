import { describe, expect, it } from 'vitest';
import { camposDoFormulario, dadosConhecidos, DOCUMENTOS_PADRAO, modeloPorChave, padraoQueFalta, separarParaGravar, sugeridosParaPapel, temValidade, textoDoCampo, valoresSalvos, valoresSugeridos } from './documentosPadrao';

const colunas = { numero: null, numero_espelho: null, emissao: null };
const nomes = (lista: { nome: string }[]) => lista.map((c) => c.nome);

describe('modelos', () => {
  it('chaves e nomes de campo não se repetem, e as sugestões existem', () => {
    const chaves = DOCUMENTOS_PADRAO.map((m) => m.chave);
    expect(new Set(chaves).size).toBe(chaves.length);
    for (const m of DOCUMENTOS_PADRAO) expect(new Set(nomes(m.campos)).size).toBe(m.campos.length);
    for (const papel of ['filho', 'parceiro', null] as const) for (const chave of sugeridosParaPapel(papel)) expect(chaves).toContain(chave);
  });

  it('filho não vem com CNH nem CTPS marcadas', () => {
    expect(sugeridosParaPapel('filho')).toEqual(['certidao_nascimento', 'cin', 'cpf', 'sus', 'vacinacao']);
  });

  it('modelo desconhecido ou vazio usa número, emissão e validade', () => {
    expect(nomes(modeloPorChave(null).campos)).toEqual(['Número', 'Emissão']);
    expect(temValidade('nao-existe', {})).toBe(true);
  });

  it('oferece só o padrão que falta', () => {
    const falta = padraoQueFalta([{ modelo: 'cin' }, { modelo: null }, { modelo: 'certidao_casamento' }]).map((m) => m.chave);
    expect(falta).not.toContain('cin');
    expect(falta).not.toContain('certidao_casamento');
    expect(falta).toContain('passaporte');
  });
});

describe('documento militar', () => {
  it('os campos seguem o tipo, e o que já tem conteúdo nunca some', () => {
    expect(nomes(camposDoFormulario('militar', { Tipo: 'Reservista' }))).toContain('Incorporação');
    expect(nomes(camposDoFormulario('militar', { Tipo: 'Alistamento' }))).not.toContain('Incorporação');
    expect(nomes(camposDoFormulario('militar', { Tipo: 'Alistamento', Incorporação: '2020-01-01' }))).toContain('Incorporação');
  });

  it('só o alistamento vence', () => {
    expect(temValidade('militar', { Tipo: 'Alistamento' })).toBe(true);
    expect(temValidade('militar', { Tipo: 'Reservista' })).toBe(false);
  });
});

describe('salvar e abrir', () => {
  it('ida e volta: colunas, campos do modelo e campos livres', () => {
    const valores = { 'Número de registro': ' 123 ', 'Número do espelho': '9', Categoria: 'AB', '1ª habilitação': '2010-05-06', Emissão: '2024-01-02', Local: '' };
    const { colunas: c, linhas } = separarParaGravar('cnh', valores);
    expect(c).toEqual({ numero: '123', numero_espelho: '9', emissao: '2024-01-02' });
    expect(linhas).toEqual([{ nome: 'Categoria', conteudo: 'AB' }, { nome: '1ª habilitação', conteudo: '2010-05-06' }]);
    const aberto = valoresSalvos({ ...c, modelo: 'cnh' }, [...linhas, { nome: 'Apelido', conteudo: 'x' }]);
    expect(aberto.valores).toMatchObject({ 'Número de registro': '123', Categoria: 'AB', Emissão: '2024-01-02' });
    expect(aberto.livres).toEqual([{ nome: 'Apelido', conteudo: 'x' }]);
  });

  it('coluna preenchida que o modelo não prevê aparece e não se perde ao salvar', () => {
    const doc = { ...colunas, numero: '5', emissao: '2020-01-01', modelo: 'pis' };
    const { valores } = valoresSalvos(doc, []);
    expect(valores).toEqual({ Número: '5', Emissão: '2020-01-01' });
    expect(separarParaGravar('pis', valores, doc).colunas.emissao).toBe('2020-01-01');
  });

  it('data aparece em DD/MM/AAAA', () => {
    expect(textoDoCampo({ tipo: 'data' }, '2024-01-02')).toBe('02/01/2024');
    expect(textoDoCampo({ tipo: 'texto' }, '2024-01-02')).toBe('2024-01-02');
  });
});

describe('dados que se repetem', () => {
  it('o CPF e a filiação de um documento sugerem os do outro', () => {
    const dados = dadosConhecidos(
      [{ id: 'a', ...colunas, numero: '000', modelo: 'cpf' }, { id: 'b', ...colunas, modelo: 'titulo_eleitor' }],
      [{ documento_id: 'b', nome: 'Filiação', conteudo: 'Fulana' }]
    );
    expect(valoresSugeridos('cin', dados)).toEqual({ 'Número (CPF)': '000', Filiação: 'Fulana' });
    expect(valoresSugeridos('pis', dados)).toEqual({});
  });
});
