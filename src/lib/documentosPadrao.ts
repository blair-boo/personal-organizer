import type { Documento, DocumentoCampo, PapelFamilia } from '../types';

/**
 * Documentos padrão da família: quais existem, os campos de cada um e para quem já vêm marcados.
 * Número, espelho e emissão ficam nas colunas de `documentos`; os outros campos viram linhas de
 * `documentos_campos` com o mesmo nome (datas guardadas em AAAA-MM-DD e mostradas em DD/MM/AAAA).
 * Mudar o nome de um campo aqui não renomeia os já salvos: eles passam a aparecer como campos livres.
 */

type ColunaDocumento = 'numero' | 'numero_espelho' | 'emissao';

/** Informação que se repete entre documentos da mesma pessoa e pode vir preenchida. */
type DadoRepetido = 'nome' | 'cpf' | 'nascimento' | 'filiacao' | 'naturalidade' | 'sexo' | 'cnh';

export interface CampoPadrao {
  nome: string;
  tipo: 'texto' | 'texto_longo' | 'data' | 'opcao';
  coluna?: ColunaDocumento;
  opcoes?: string[];
  dado?: DadoRepetido;
  /** Só aparece com estes valores do campo "Tipo" (documento militar). */
  quandoTipo?: string[];
}

export interface ModeloDocumento {
  chave: string;
  titulo: string;
  /** É de duas ou mais pessoas (certidão de casamento, pactos). */
  emComum?: boolean;
  /** Tem validade: mostra vencimento, aviso e renovação. Com lista, só quando o campo "Tipo" é um desses. */
  vence: boolean | string[];
  campos: CampoPadrao[];
}

const texto = (nome: string, extra: Partial<CampoPadrao> = {}): CampoPadrao => ({ nome, tipo: 'texto', ...extra });
const longo = (nome: string): CampoPadrao => ({ nome, tipo: 'texto_longo' });
const data = (nome: string, extra: Partial<CampoPadrao> = {}): CampoPadrao => ({ nome, tipo: 'data', ...extra });
const numero = (nome = 'Número', extra: Partial<CampoPadrao> = {}): CampoPadrao => texto(nome, { coluna: 'numero', ...extra });
const emissao = (nome = 'Emissão'): CampoPadrao => data(nome, { coluna: 'emissao' });

const NOME = texto('Nome', { dado: 'nome' });
const NASCIMENTO = data('Data de nascimento', { dado: 'nascimento' });
const FILIACAO = texto('Filiação', { dado: 'filiacao' });
const NATURALIDADE = texto('Naturalidade', { dado: 'naturalidade' });
const SEXO = texto('Sexo', { dado: 'sexo' });
const CPF = texto('CPF', { dado: 'cpf' });

const ALISTAMENTO = 'Alistamento';
const RESERVISTA = 'Reservista';
const DISPENSA = 'Dispensa de incorporação';

export const DOCUMENTOS_PADRAO: ModeloDocumento[] = [
  {
    chave: 'certidao_nascimento',
    titulo: 'Certidão de Nascimento',
    vence: false,
    campos: [
      numero('Matrícula'), CPF, NASCIMENTO, texto('Hora de nascimento'), NATURALIDADE, texto('Local de nascimento'), texto('Município de registro'), SEXO, FILIACAO,
      texto('Avós'), texto('Gêmeos'), data('Data do registro'), texto('Número da DNV'), longo('Averbações'), texto('Cartório'), emissao('Data de emissão da certidão'), texto('Código validador'),
    ],
  },
  {
    chave: 'cin',
    titulo: 'Carteira de Identidade Nacional (CIN)',
    vence: true,
    campos: [NOME, texto('Nome social'), numero('Número (CPF)', { dado: 'cpf' }), SEXO, NASCIMENTO, texto('Nacionalidade'), NATURALIDADE, FILIACAO, texto('Órgão expedidor'), texto('Local de emissão'), emissao()],
  },
  { chave: 'cpf', titulo: 'CPF (Cadastro de Pessoas Físicas)', vence: false, campos: [numero('Número', { dado: 'cpf' }), emissao()] },
  { chave: 'sus', titulo: 'Cartão do SUS', vence: false, campos: [numero('Número do cartão'), NOME, NASCIMENTO, SEXO] },
  { chave: 'vacinacao', titulo: 'Carteira de Vacinação', vence: false, campos: [] },
  {
    chave: 'passaporte',
    titulo: 'Passaporte',
    vence: true,
    campos: [numero(), texto('Tipo'), texto('País emissor'), NATURALIDADE, FILIACAO, emissao('Expedição'), texto('Autoridade emissora')],
  },
  {
    chave: 'cnh',
    titulo: 'CNH (Carteira Nacional de Habilitação)',
    vence: true,
    campos: [numero('Número de registro', { dado: 'cnh' }), texto('Número do espelho', { coluna: 'numero_espelho' }), texto('Categoria'), data('1ª habilitação'), emissao(), texto('Local'), longo('Observações')],
  },
  {
    chave: 'pid',
    titulo: 'PID (Permissão Internacional para Dirigir)',
    vence: true,
    campos: [numero(), texto('Emitida por'), texto('Cidade e UF'), emissao(), texto('Número da CNH', { dado: 'cnh' }), texto('Categorias'), longo('Restrições')],
  },
  {
    chave: 'titulo_eleitor',
    titulo: 'Título de Eleitor',
    vence: false,
    campos: [numero('Inscrição'), texto('Zona'), texto('Seção'), texto('Município e UF'), emissao(), FILIACAO, texto('Código de validação (e-Título)')],
  },
  { chave: 'ctps', titulo: 'Carteira de Trabalho (CTPS)', vence: false, campos: [numero(), texto('Série'), texto('UF'), emissao()] },
  { chave: 'pis', titulo: 'Cartão PIS/PASEP', vence: false, campos: [numero()] },
  {
    chave: 'militar',
    titulo: 'Documento militar',
    vence: [ALISTAMENTO],
    campos: [
      { nome: 'Tipo', tipo: 'opcao', opcoes: [ALISTAMENTO, RESERVISTA, DISPENSA] }, numero('RA'), CPF, FILIACAO, texto('Local de nascimento'), NASCIMENTO, emissao('Expedição'),
      texto('Situação', { quandoTipo: [ALISTAMENTO] }),
      texto('Categoria', { quandoTipo: [RESERVISTA] }), data('Incorporação', { quandoTipo: [RESERVISTA] }), data('Licenciamento', { quandoTipo: [RESERVISTA] }), texto('Tempo de serviço', { quandoTipo: [RESERVISTA] }),
      texto('CSM', { quandoTipo: [DISPENSA] }), { ...NATURALIDADE, quandoTipo: [DISPENSA] }, data('Data da dispensa', { quandoTipo: [DISPENSA] }), texto('Motivo da dispensa', { quandoTipo: [DISPENSA] }),
    ],
  },
  {
    chave: 'certidao_casamento',
    titulo: 'Certidão de Casamento',
    emComum: true,
    vence: false,
    campos: [
      numero('Matrícula'), texto('CPF dos dois'), data('Data do casamento'), data('Data do registro'), texto('Regime de bens'), texto('Nome que cada um passou a usar'), longo('Averbações'), texto('Cartório'), emissao('Data de emissão da certidão'),
    ],
  },
  { chave: 'pacto_escritura', titulo: 'Escritura Pública de Pacto Antenupcial', emComum: true, vence: false, campos: [texto('Cartório'), texto('Livro'), texto('Folha'), emissao('Data')] },
  { chave: 'pacto_registro', titulo: 'Certidão de Registro do Pacto Antenupcial', emComum: true, vence: false, campos: [texto('Cartório'), numero('Número do registro'), emissao('Data')] },
];

/** Documento criado livre: número, emissão, validade e os campos que a pessoa quiser. */
const MODELO_LIVRE: ModeloDocumento = { chave: '', titulo: '', vence: true, campos: [numero(), emissao()] };

const SUGERIDOS_FILHO = ['certidao_nascimento', 'cin', 'cpf', 'sus', 'vacinacao'];
const SUGERIDOS_ADULTO = ['certidao_nascimento', 'cin', 'cpf', 'passaporte', 'cnh', 'titulo_eleitor', 'ctps'];

/** Documentos que já vêm marcados ao adicionar uma pessoa com este papel. */
export function sugeridosParaPapel(papel: PapelFamilia | null): string[] {
  return papel === 'filho' ? SUGERIDOS_FILHO : SUGERIDOS_ADULTO;
}

export function modeloPorChave(chave: string | null | undefined): ModeloDocumento {
  return DOCUMENTOS_PADRAO.find((m) => m.chave === chave) ?? MODELO_LIVRE;
}

/** Padrão que a pessoa ainda não tem, contando os em comum de que ela participa. */
export function padraoQueFalta(documentos: Pick<Documento, 'modelo'>[]): ModeloDocumento[] {
  const tem = new Set(documentos.map((d) => d.modelo));
  return DOCUMENTOS_PADRAO.filter((m) => !tem.has(m.chave));
}

const ROTULO_COLUNA: Record<ColunaDocumento, CampoPadrao> = {
  numero: numero(),
  numero_espelho: texto('Número do espelho', { coluna: 'numero_espelho' }),
  emissao: emissao(),
};

/** Valor de cada campo, pelo nome. */
export type ValoresCampos = Record<string, string>;

/**
 * Campos do formulário. Os que dependem do "Tipo" aparecem com o tipo certo ou se já têm conteúdo; coluna
 * preenchida que o modelo não prevê também aparece, para nada salvo ficar escondido.
 */
export function camposDoFormulario(chaveModelo: string | null, valores: ValoresCampos, documento?: Pick<Documento, ColunaDocumento>): CampoPadrao[] {
  const { campos } = modeloPorChave(chaveModelo);
  const visiveis = campos.filter((c) => !c.quandoTipo || c.quandoTipo.includes(valores.Tipo ?? '') || !!valores[c.nome]);
  const previstas = new Set(campos.map((c) => c.coluna));
  const extras = (Object.keys(ROTULO_COLUNA) as ColunaDocumento[]).filter((coluna) => documento?.[coluna] && !previstas.has(coluna)).map((coluna) => ROTULO_COLUNA[coluna]);
  return [...visiveis, ...extras];
}

export function temValidade(chaveModelo: string | null, valores: ValoresCampos): boolean {
  const { vence } = modeloPorChave(chaveModelo);
  return Array.isArray(vence) ? vence.includes(valores.Tipo ?? '') : vence;
}

type ColunasDoDocumento = Pick<Documento, ColunaDocumento | 'modelo'>;
type LinhaDeCampo = Pick<DocumentoCampo, 'nome' | 'conteudo'>;

/** Separa o que está salvo em valores dos campos do modelo e campos livres. */
export function valoresSalvos<T extends LinhaDeCampo>(documento: ColunasDoDocumento, campos: T[]): { valores: ValoresCampos; livres: T[] } {
  const doModelo = new Map(modeloPorChave(documento.modelo).campos.map((c) => [c.nome, c]));
  const valores: ValoresCampos = {};
  const livres: T[] = [];
  for (const campo of campos) {
    const padrao = doModelo.get(campo.nome);
    if (padrao && !padrao.coluna && !(campo.nome in valores)) valores[campo.nome] = campo.conteudo ?? '';
    else livres.push(campo);
  }
  for (const campo of camposDoFormulario(documento.modelo, valores, documento)) {
    if (campo.coluna) valores[campo.nome] = documento[campo.coluna] ?? '';
  }
  return { valores, livres };
}

const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Como o conteúdo aparece (e é copiado): data em DD/MM/AAAA, o resto como está. */
export function textoDoCampo(campo: Pick<CampoPadrao, 'tipo'>, valor: string): string {
  return campo.tipo === 'data' ? valor.replace(DATA_ISO, '$3/$2/$1') : valor;
}

/** Separa os valores do formulário entre as colunas de `documentos` e as linhas de `documentos_campos`. */
export function separarParaGravar(
  chaveModelo: string | null,
  valores: ValoresCampos,
  documento?: Pick<Documento, ColunaDocumento>
): { colunas: Pick<Documento, ColunaDocumento>; linhas: { nome: string; conteudo: string }[] } {
  const colunas: Pick<Documento, ColunaDocumento> = { numero: null, numero_espelho: null, emissao: null };
  const linhas: { nome: string; conteudo: string }[] = [];
  for (const campo of camposDoFormulario(chaveModelo, valores, documento)) {
    const valor = (valores[campo.nome] ?? '').trim();
    if (campo.coluna) colunas[campo.coluna] = valor || null;
    else if (valor) linhas.push({ nome: campo.nome, conteudo: valor });
  }
  return { colunas, linhas };
}

/** O que já se sabe da pessoa pelos outros documentos dela, para não digitar de novo. */
export function dadosConhecidos(documentos: (ColunasDoDocumento & { id: string })[], campos: Pick<DocumentoCampo, 'documento_id' | 'nome' | 'conteudo'>[]): Partial<Record<DadoRepetido, string>> {
  const dados: Partial<Record<DadoRepetido, string>> = {};
  for (const documento of documentos) {
    const { valores } = valoresSalvos(documento, campos.filter((c) => c.documento_id === documento.id));
    for (const campo of modeloPorChave(documento.modelo).campos) {
      if (campo.dado && valores[campo.nome] && !dados[campo.dado]) dados[campo.dado] = valores[campo.nome];
    }
  }
  return dados;
}

/** Valores iniciais de um documento ainda vazio, com o que já se sabe da pessoa. */
export function valoresSugeridos(chaveModelo: string | null, dados: Partial<Record<DadoRepetido, string>>): ValoresCampos {
  const valores: ValoresCampos = {};
  for (const campo of modeloPorChave(chaveModelo).campos) {
    const valor = campo.dado && dados[campo.dado];
    if (valor && !campo.quandoTipo) valores[campo.nome] = valor;
  }
  return valores;
}
