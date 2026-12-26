import { modeloPorChave, type ValoresCampos } from './documentosPadrao';
import {
  acharRotulos,
  linhasDe,
  montarLinhas,
  municipioComUf,
  nomeDePessoa,
  nomeProprio,
  textoCorrido,
  textoLivre,
  valorDe,
  type ArquivoLido,
  type Linha,
  type Rotulos,
  type TextoRotulado,
} from './leitorTexto';
import {
  cnhValida,
  comoNumero,
  cpfsNoTexto,
  dataNoTexto,
  datasNoTexto,
  formatarCpf,
  lerMrz,
  matriculaValida,
  pisValido,
  semAcento,
  soDigitos,
  susValido,
  tituloValido,
  type Mrz,
} from './leitorValidacao';
import type { EntradasVisto } from '../types';

/**
 * Lê os documentos pessoais. Cada leitor devolve os campos com os nomes do modelo (src/lib/documentosPadrao.ts).
 * Número com dígito verificador só entra se conferir; data só entra se fizer sentido com as outras.
 */

export interface DocumentoLido {
  valores: ValoresCampos;
  validade: string | null;
  /** Campos que o modelo não tem (ex.: cada vacina da carteira impressa). */
  livres: { nome: string; conteudo: string }[];
}

interface Folha {
  linhas: Linha[];
  texto: string;
  codigos: string[];
  hoje: string;
  mrz: Mrz | null;
  rotular: (rotulos: Rotulos) => TextoRotulado;
}

type Valores = Record<string, string | null | undefined>;
interface Leitura {
  valores: Valores;
  validade?: string | null;
  livres?: DocumentoLido['livres'];
}

const PAISES: Record<string, string> = {
  BRA: 'Brasil', USA: 'Estados Unidos', CAN: 'Canadá', GBR: 'Reino Unido', AUS: 'Austrália', NZL: 'Nova Zelândia', JPN: 'Japão', CHN: 'China', IND: 'Índia', MEX: 'México', ARG: 'Argentina', PRT: 'Portugal', ESP: 'Espanha', FRA: 'França', ITA: 'Itália', D: 'Alemanha', DEU: 'Alemanha',
  NLD: 'Países Baixos', CHE: 'Suíça', IRL: 'Irlanda', BEL: 'Bélgica', AUT: 'Áustria', SWE: 'Suécia', NOR: 'Noruega', DNK: 'Dinamarca', FIN: 'Finlândia', GRC: 'Grécia', KOR: 'Coreia do Sul', THA: 'Tailândia', ZAF: 'África do Sul', RUS: 'Rússia', TUR: 'Turquia', EGY: 'Egito', CHL: 'Chile', URY: 'Uruguai',
};

const primeiro = (valores: (string | null)[]) => valores.find((v) => v) ?? null;
const sexoNoTexto = (texto: string): string | null => {
  const t = semAcento(texto).trim();
  return /^(F\b|FEM)/.test(t) ? 'Feminino' : /^(M\b|MASC)/.test(t) ? 'Masculino' : null;
};
const sexoDaMrz = (mrz: Mrz | null) => (mrz?.sexo ? (mrz.sexo === 'F' ? 'Feminino' : 'Masculino') : null);
const cpfDe = (texto: string) => cpfsNoTexto(comoNumero(texto)).map(formatarCpf)[0] ?? cpfsNoTexto(texto).map(formatarCpf)[0] ?? null;
const passada = (hoje: string) => (texto: string) => {
  const data = dataNoTexto(texto);
  return data && data <= hoje ? data : null;
};
/** Campo impresso sem dado: "Não informado", "Não consta". */
const naoTem = (texto: string) => /^NAO (INFORMAD|CONSTA|POSSUI|HA\b|SE APLICA)/.test(semAcento(texto).trim());
const lugar = (texto: string) => municipioComUf(texto) ?? nomeDePessoa(texto, 1);

/** Nomes dos pais: cada linha é um nome; nome comprido pode quebrar em duas linhas. */
function filiacao(folha: TextoRotulado, chave = 'filiacao', quantas = 4): string | null {
  const nomes: string[] = [];
  for (const linha of linhasDe(folha, chave, quantas)) {
    const inteira = nomeDePessoa(linha.replace(/\d+/g, ''), 1);
    if (!inteira) break;
    // Uma palavra só na linha é o resto do nome de cima.
    if (inteira.includes(' ') && !/^(da|de|do|das|dos|e) /i.test(inteira)) nomes.push(inteira);
    else if (nomes.length > 0) nomes[nomes.length - 1] += ` ${inteira}`;
  }
  return nomes.length > 0 ? nomes.slice(0, 2).join(' e ') : null;
}

function digitosConferidos(texto: string, tamanho: number, valido: (d: string) => boolean): string | null {
  for (const fonte of [texto, comoNumero(texto)]) {
    for (const m of fonte.matchAll(new RegExp(`(?<!\\d)\\d(?:[ .\\-/]?\\d){${tamanho - 1}}(?!\\d)`, 'g'))) {
      const digitos = soDigitos(m[0]);
      if (valido(digitos)) return digitos;
    }
  }
  return null;
}

// --- Leitores ------------------------------------------------------------------------------

function lerCin(f: Folha): Leitura {
  const r = f.rotular({
    nome: ['Nome / Name', 'Nome'],
    social: ['Nome Social / Social Name', 'Nome Social'],
    cpf: ['Registro Geral - CPF / Personal Number', 'Registro Geral CPF', 'Registro Geral'],
    sexo: ['Sexo / Sex', 'Sexo'],
    nascimento: ['Data de Nascimento / Date of Birth', 'Data de Nascimento'],
    nacionalidade: ['Nacionalidade / Nationality', 'Nacionalidade'],
    naturalidade: ['Naturalidade / Place of Birth', 'Naturalidade'],
    validade: ['Data de Validade / Date of Expiry', 'Data de Validade', 'Validade'],
    filiacao: ['Filiação / Filiation', 'Filiação'],
    orgao: ['Órgão Expedidor / Card Issuer', 'Órgão Expedidor'],
    local: ['Local / Place of Issue', 'Local de Emissão', 'Local'],
    emissao: ['Data de Emissão / Issue Date', 'Data de Emissão', 'Issue Date'],
    outros: ['Assinatura do Titular', 'Assinatura do Expedidor', 'Signature'],
  });
  const emissao = valorDe(r, 'emissao', passada(f.hoje));
  const validade = valorDe(r, 'validade', dataNoTexto);
  return {
    valores: {
      Nome: valorDe(r, 'nome', nomeDePessoa, 2) ?? (f.mrz && nomeProprio(f.mrz.nome)),
      'Nome social': valorDe(r, 'social', (t) => (naoTem(t) ? null : nomeDePessoa(t)), 2),
      'Número (CPF)': cpfDe(f.texto) ?? cpfDe(f.mrz?.opcional ?? ''),
      Sexo: sexoDaMrz(f.mrz) ?? valorDe(r, 'sexo', sexoNoTexto),
      'Data de nascimento': f.mrz?.nascimento ?? valorDe(r, 'nascimento', passada(f.hoje)),
      Nacionalidade: valorDe(r, 'nacionalidade', (t) => nomeDePessoa(t, 1)),
      Naturalidade: valorDe(r, 'naturalidade', lugar),
      Filiação: filiacao(r),
      'Órgão expedidor': valorDe(r, 'orgao', (t) => (/\p{L}{3}/u.test(t) ? textoLivre(t) : null), 2),
      'Local de emissão': valorDe(r, 'local', lugar),
      Emissão: emissao && (!validade || emissao < validade) ? emissao : null,
    },
    validade: validade && (!emissao || validade > emissao) ? validade : null,
  };
}

function lerCnh(f: Folha): Leitura {
  const r = f.rotular({
    nome: ['Nome e sobrenome', 'Nome'],
    primeira: ['1ª Habilitação', '1a Habilitação', '1 Habilitação', 'Data da 1ª habilitação', 'Primeira habilitação'],
    nascimento: ['Data, local e UF de nascimento', 'Data nascimento', 'Data de nascimento'],
    emissao: ['Data emissão', 'Data de emissão', '4a Data emissão'],
    validade: ['4b Validade', 'Validade'],
    acc: ['ACC'],
    identidade: ['Doc. identidade / órg. emissor / UF', 'Doc identidade org emissor UF', 'Doc. identidade'],
    cpf: ['4d CPF', 'CPF'],
    registro: ['Nº registro', 'N registro', '5 Nº registro', 'No registro', 'Registro'],
    categoria: ['Cat.hab.', 'Cat. hab.', 'Cat hab', '9 Cat hab', 'Categoria'],
    outros: ['Nacionalidade', 'Permissão', 'Assinatura do portador', 'Assinatura do emissor'],
    filiacao: ['Filiação'],
    observacoes: ['Observações', '12 Observações'],
    local: ['Local'],
  });
  const primeira = valorDe(r, 'primeira', passada(f.hoje));
  const emissao = valorDe(r, 'emissao', passada(f.hoje));
  const validade = valorDe(r, 'validade', dataNoTexto);
  const registro = valorDe(r, 'registro', (t) => digitosConferidos(t, 11, cnhValida)) ?? digitosConferidos(f.texto.replace(/\d{3}\.\d{3}\.\d{3}-\d{2}/g, ' '), 11, (d) => cnhValida(d) && !cpfsNoTexto(d).length);
  const espelhos = new Set([...f.texto.matchAll(/(?<![\d./-])\d{10}(?![\d./-])/g)].map((m) => m[0]));
  return {
    valores: {
      'Número de registro': registro,
      'Número do espelho': espelhos.size === 1 ? [...espelhos][0] : null,
      Categoria: valorDe(r, 'categoria', (t) => /^(ACC|A[B-E]?|[B-E])$/.exec(semAcento(t).split(' ')[0])?.[1] ?? null),
      '1ª habilitação': primeira,
      // A emissão nunca pode ser a data da 1ª habilitação lida no lugar errado.
      Emissão: emissao && (!primeira || emissao >= primeira) && (!validade || emissao < validade) ? emissao : null,
      Local: valorDe(r, 'local', municipioComUf),
      Observações: valorDe(r, 'observacoes', (t) => (/[A-Z]|\p{L}{4}/u.test(t) ? textoLivre(t, 1) : null), 3),
    },
    validade: validade && (!emissao || validade > emissao) ? validade : null,
  };
}

function lerPid(f: Folha): Leitura {
  const t = semAcento(f.texto);
  // Só a página com os dados: as outras páginas da PID têm textos parecidos em vários idiomas.
  if (!/CIRCULACAO INTERNACIONAL|INTERNATIONAL MOTOR TRAFFIC|PERMISSAO INTERNACIONAL/.test(t)) return { valores: {} };
  const r = f.rotular({
    cnh: ['Número da CNH / Number of domestic driving permit', 'Número da CNH / Number of', 'Número da CNH', 'Número da Habilitação Nacional para Dirigir', 'Número da Habilitação'],
    numero: ['Número / Nº', 'Número / N', 'Permissão Internacional para Conduzir Veículo nº', 'Permissão Internacional para Conduzir Veículo n'],
    validade: ['Validade / Valid until', 'Válida até', 'Validade'],
    emitida: ['Emitida por / Issued by', 'Emitida por', 'Expedida por'],
    cidade: ['Cidade/UF / At', 'Cidade / UF / At', 'Cidade/UF/At', 'Local'],
    uf: ['UF'],
    data: ['Data / Date', 'Data de Emissão', 'Data/Date'],
    restricoes: ['Restrições de utilização'],
    outros: ['Conditions restrictives d’utilisation', "Conditions restrictives d'utilisation"],
  });
  const emissao = valorDe(r, 'data', passada(f.hoje));
  const validade = valorDe(r, 'validade', dataNoTexto);
  const cidade = valorDe(r, 'cidade', (x) => municipioComUf(x) ?? nomeDePessoa(x, 1));
  const uf = valorDe(r, 'uf', (x) => /^([A-Z]{2})$/.exec(x)?.[1] ?? null);
  return {
    valores: {
      Número: valorDe(r, 'numero', (x) => /^(\d{7,12})(?!\d)/.exec(x.replace(/[ .]/g, ''))?.[1] ?? null),
      'Emitida por': valorDe(r, 'emitida', (x) => (/\p{L}{3}/u.test(x) ? textoLivre(x.replace(/ [A-E]$/, '')) : null)),
      'Cidade e UF': cidade && uf && !cidade.includes('/') ? `${cidade} / ${uf}` : cidade,
      Emissão: emissao && (!validade || emissao < validade) ? emissao : null,
      'Número da CNH': valorDe(r, 'cnh', (x) => digitosConferidos(x, 11, cnhValida), 2),
      Restrições: valorDe(r, 'restricoes', (x) => /^([A-Z](?:[ ,;/]+[A-Z])*)$/.exec(x)?.[1] ?? null),
    },
    validade: validade && (!emissao || validade > emissao) ? validade : null,
  };
}

function lerPassaporte(f: Folha): Leitura {
  const mrz = f.mrz?.tipo === 'passaporte' ? f.mrz : null;
  const r = f.rotular({
    tipo: ['Tipo / Type', 'Tipo'],
    pais: ['País emissor / Issuing country', 'País emissor', 'Código do país'],
    numero: ['Passaporte Nº / Passport No', 'Passaporte Nº', 'Passport No'],
    naturalidade: ['Naturalidade / Place of birth', 'Naturalidade', 'Place of birth'],
    filiacao: ['Filiação / Filiation', 'Filiação', 'Filiation'],
    expedicao: ['Data de expedição / Date of issue', 'Data de expedição', 'Date of issue', 'Data de emissão'],
    validade: ['Válido até / Date of expiry', 'Válido até', 'Date of expiry', 'Validade'],
    autoridade: ['Autoridade / Authority', 'Autoridade', 'Authority'],
    outros: ['Sobrenome / Surname', 'Sobrenome', 'Surname', 'Nome / Given names', 'Nome', 'Given names', 'Nacionalidade / Nationality', 'Nacionalidade', 'Data de nascimento / Date of birth', 'Data de nascimento', 'Date of birth', 'Sexo / Sex', 'Sexo', 'Assinatura do titular', 'Identidade / Personal No', 'Personal No'],
  });
  const expedicao = valorDe(r, 'expedicao', passada(f.hoje));
  const validade = mrz?.validade ?? null;
  return {
    valores: {
      // Número e validade só da faixa de leitura mecânica, que tem dígitos para conferir.
      Número: mrz?.numero || null,
      Tipo: mrz ? 'P' : null,
      'País emissor': mrz ? (PAISES[mrz.pais] ?? mrz.pais) : null,
      Naturalidade: valorDe(r, 'naturalidade', lugar),
      Filiação: filiacao(r),
      Expedição: expedicao && (!validade || expedicao < validade) && expedicao !== mrz?.nascimento ? expedicao : null,
      'Autoridade emissora': valorDe(r, 'autoridade', (t) => (/[A-Z]{2}/.test(t) ? textoLivre(t) : null)),
    },
    validade,
  };
}

function lerTitulo(f: Folha): Leitura {
  const r = f.rotular({
    nome: ['Nome do eleitor', 'Nome da eleitora ou do eleitor', 'Nome'],
    nascimento: ['Data de nascimento'],
    inscricao: ['Nº inscrição', 'N inscrição', 'Inscrição', 'Número de inscrição'],
    zona: ['Zona'],
    secao: ['Seção'],
    municipio: ['Município / UF', 'Município/UF', 'Município'],
    emissao: ['Data de emissão', 'Emissão'],
    filiacao: ['Filiação'],
    codigo: ['Código de validação'],
    outros: ['Juiz eleitoral', 'D.V.', 'Polegar direito', 'Assinatura'],
  });
  // Zona sai sempre com 3 algarismos e seção com 4: menos que isso é leitura errada.
  const curto = (tamanho: number) => (t: string) => new RegExp(`^(\\d{${tamanho}})(?![\\d/.-])`).exec(comoNumero(t.split(' ')[0]))?.[1] ?? null;
  const nascimento = valorDe(r, 'nascimento', passada(f.hoje));
  const emissao = valorDe(r, 'emissao', passada(f.hoje));
  return {
    valores: {
      Inscrição: valorDe(r, 'inscricao', (t) => digitosConferidos(t, 12, tituloValido)) ?? digitosConferidos(f.texto, 12, tituloValido),
      Zona: valorDe(r, 'zona', curto(3)),
      Seção: valorDe(r, 'secao', curto(4)),
      'Município e UF': valorDe(r, 'municipio', municipioComUf),
      Emissão: emissao && (!nascimento || emissao > nascimento) ? emissao : null,
      Filiação: filiacao(r),
      'Código de validação (e-Título)': valorDe(r, 'codigo', (t) => /([A-Z0-9+/]{4}(?:\.[A-Z0-9+/]{4}){3})/.exec(t.replace(/ /g, ''))?.[1] ?? null),
    },
  };
}

/** Data impressa em caixinhas separadas (dia, mês e ano), como nas certidões. */
function dataEmCaixas(r: TextoRotulado, linhaDoRotulo: string): string | null {
  const alvo = r.achados.find((a) => a.chave === linhaDoRotulo);
  if (!alvo) return null;
  const parte = (chave: string) => {
    const perto = r.achados.filter((a) => a.chave === chave && Math.abs(a.linha - alvo.linha) <= 1);
    return valorDe({ ...r, achados: [...perto, ...r.achados.filter((a) => a.chave !== chave)] }, chave, (t) => (perto.length ? (/^(\d{1,4})$/.exec(comoNumero(t))?.[1] ?? null) : null));
  };
  const [dia, mes, ano] = [parte('dia'), parte('mes'), parte('ano')];
  return dia && mes && ano ? dataNoTexto(`${dia}/${mes}/${ano}`) : null;
}

function matriculaNoTexto(texto: string): string | null {
  const digitos = digitosConferidos(texto, 32, matriculaValida);
  return digitos && digitos.replace(/^(\d{6})(\d{2})(\d{2})(\d{4})(\d)(\d{5})(\d{3})(\d{7})(\d{2})$/, '$1 $2 $3 $4 $5 $6 $7 $8 $9');
}

/** Emissão da certidão é a data perto da assinatura, nunca a do nascimento, do casamento ou do registro. */
function emissaoDaCertidao(r: TextoRotulado, f: Folha, outras: (string | null)[]): string | null {
  return valorDe(r, 'assinatura', (t) => {
    const data = passada(f.hoje)(t);
    return data && outras.every((o) => !o || data >= o) && !outras.slice(0, 1).includes(data) ? data : null;
  }, 3);
}

const ASSINATURA = ['Data e local', 'Local e data', 'Data e local de emissão', 'O conteúdo da certidão é verdadeiro. Dou fé', 'O referido é verdade e dou fé'];
const CARTORIO = ['Nome do ofício', 'Nome do cartório', 'Ofício', 'Cartório', 'Denominação do ofício'];
const RODAPE_CERTIDAO = ['Oficial registrador', 'Município/UF', 'Município/DF', 'Endereço', 'Telefone', 'E-mail', 'Assinatura do oficial', 'Anotações de cadastro', 'CNS', 'Código nacional da serventia'];

function lerCertidaoNascimento(f: Folha): Leitura {
  const r = f.rotular({
    nome: ['Nome'],
    cpf: ['CPF', 'Número do CPF'],
    matricula: ['Matrícula'],
    nascimento: ['Data de nascimento por extenso', 'Data de nascimento (por extenso)', 'Data de nascimento'],
    dia: ['Dia'],
    mes: ['Mês'],
    ano: ['Ano'],
    hora: ['Hora de nascimento', 'Horário de nascimento', 'Hora'],
    municipio: ['Município de nascimento e unidade da federação', 'Município de nascimento e UF', 'Município de nascimento', 'Naturalidade'],
    registroEm: ['Município de registro e unidade da federação', 'Município de registro e UF', 'Município de registro'],
    local: ['Local de nascimento', 'Local de nascimento, município de nascimento e UF'],
    sexo: ['Sexo'],
    filiacao: ['Filiação'],
    avos: ['Avós', 'Avós maternos e paternos'],
    gemeo: ['Gêmeo', 'Gêmeos'],
    nomeGemeo: ['Nome e matrícula do(s) gêmeo(s)', 'Nome e matrícula dos gêmeos'],
    registro: ['Data do registro por extenso', 'Data do registro (por extenso)', 'Data do registro', 'Data de registro'],
    dnv: ['Número da declaração de nascido vivo', 'Número da DNV', 'DNV', 'Nº da DNV'],
    averbacoes: ['Observações/averbações', 'Observações / averbações', 'Observações averbações', 'Averbações/anotações à acrescer', 'Averbações/anotações a acrescer', 'Averbações'],
    cartorio: CARTORIO,
    assinatura: ASSINATURA,
    validador: ['Código validador', 'Código de validação', 'Selo digital', 'Código HASH'],
    rodape: RODAPE_CERTIDAO,
  });
  const nascimento = valorDe(r, 'nascimento', passada(f.hoje), 2) ?? dataEmCaixas(r, 'nascimento');
  const registro = valorDe(r, 'registro', passada(f.hoje), 2);
  const gemeos = valorDe(r, 'nomeGemeo', (t) => (naoTem(t) ? null : nomeDePessoa(t.replace(/[\d.]+/g, ''))), 2);
  return {
    valores: {
      Matrícula: matriculaNoTexto(f.texto),
      CPF: valorDe(r, 'cpf', cpfDe),
      'Data de nascimento': nascimento,
      'Hora de nascimento': valorDe(r, 'hora', (t) => /^(\d{1,2}) ?(?::|H|h) ?(\d{2})/.exec(t)?.slice(1, 3).join(':') ?? null),
      Naturalidade: valorDe(r, 'municipio', municipioComUf),
      'Local de nascimento': valorDe(r, 'local', (t) => (/\p{L}{3}/u.test(t) ? textoLivre(nomeProprio(t.replace(/ (?:FEMININO|MASCULINO)$/, ''))) : null)),
      'Município de registro': valorDe(r, 'registroEm', municipioComUf),
      Sexo: valorDe(r, 'sexo', sexoNoTexto),
      Filiação: filiacao(r),
      Avós: linhasDe(r, 'avos', 4).map((l) => nomeDePessoa(l.replace(/;/g, ' e ').replace(/\bAv[óô]s? (?:matern|patern)[oa]s?:?/gi, ''))).filter(Boolean).join('; ') || null,
      Gêmeos: gemeos ?? valorDe(r, 'gemeo', (t) => (/^N[AÃ]O/i.test(t) ? 'Não' : null)),
      'Data do registro': registro && (!nascimento || registro >= nascimento) ? registro : null,
      'Número da DNV': valorDe(r, 'dnv', (t) => /^(\d[\d.-]{6,16}\d)/.exec(t.replace(/ /g, ''))?.[1] ?? null),
      Averbações: linhasDe(r, 'averbacoes', 8).join(' ') || null,
      Cartório: valorDe(r, 'cartorio', (t) => (/\p{L}{3}/u.test(t) && !/CONTEUDO DA CERTIDAO/.test(semAcento(t)) ? textoLivre(t) : null)),
      'Data de emissão da certidão': emissaoDaCertidao(r, f, [nascimento, registro]),
      'Código validador': valorDe(r, 'validador', (t) => /^([A-Z0-9][A-Z0-9.-]{7,50})/i.exec(t)?.[1] ?? null),
    },
  };
}

function lerCertidaoCasamento(f: Folha): Leitura {
  const r = f.rotular({
    nomes: ['Nomes', 'Nome'],
    cpf: ['CPF'],
    matricula: ['Matrícula'],
    solteiros: ['Nomes completos de solteiro, datas de nascimento, naturalidade, nacionalidade e filiação dos cônjuges', 'Nomes completos de solteiro, datas de nascimento'],
    casamento: ['Data de celebração do casamento', 'Data da celebração do casamento', 'Data do casamento'],
    registro: ['Data do registro do casamento (por extenso)', 'Data de registro do casamento (por extenso)', 'Data do registro do casamento', 'Data de registro do casamento', 'Data do registro'],
    dia: ['Dia'],
    mes: ['Mês'],
    ano: ['Ano'],
    regime: ['Regime de bens do casamento', 'Regime de bens'],
    usar: ['Nome que cada um dos cônjuges passou a utilizar (quando houver alteração)', 'Nome que cada um dos cônjuges passou a utilizar', 'Nome que cada um dos cônjuges passou a usar'],
    averbacoes: ['Averbações/anotações à acrescer', 'Averbações/anotações a acrescer', 'Observações/averbações', 'Observações averbações', 'Averbações'],
    cartorio: CARTORIO,
    assinatura: ASSINATURA,
    rodape: RODAPE_CERTIDAO,
  });
  const registro = valorDe(r, 'registro', passada(f.hoje), 2) ?? dataEmCaixas(r, 'registro');
  const casamento = valorDe(r, 'casamento', passada(f.hoje), 2) ?? dataEmCaixas(r, 'casamento');
  const cpfs = cpfsNoTexto(f.texto);
  return {
    valores: {
      Matrícula: matriculaNoTexto(f.texto),
      'CPF dos dois': cpfs.length === 2 ? cpfs.map(formatarCpf).join(' e ') : null,
      'Data do casamento': casamento && (!registro || casamento <= registro) ? casamento : null,
      'Data do registro': registro,
      'Regime de bens': valorDe(r, 'regime', (t) => (/COMUNHAO|SEPARACAO|PARTICIPACAO|DOTAL|MISTO/.test(semAcento(t)) ? textoLivre(nomeProprio(t)) : null)),
      'Nome que cada um passou a usar': linhasDe(r, 'usar', 3).map((l) => (/\p{L}{3}/u.test(l) ? nomeProprio(l) : '')).filter(Boolean).join('; ') || null,
      Averbações: linhasDe(r, 'averbacoes', 8).join(' ') || null,
      Cartório: valorDe(r, 'cartorio', (t) => (/\p{L}{3}/u.test(t) && !/CONTEUDO DA CERTIDAO/.test(semAcento(t)) ? textoLivre(t) : null)),
      'Data de emissão da certidão': emissaoDaCertidao(r, f, [casamento, registro]),
    },
  };
}

function lerSus(f: Folha): Leitura {
  const r = f.rotular({
    nome: ['Nome'],
    nascimento: ['Data Nasc.', 'Data de nascimento', 'Nascimento', 'Dt. Nasc.'],
    sexo: ['Sexo'],
    outros: ['CNS', 'Cartão Nacional de Saúde', 'Número do cartão', 'Município', 'UF'],
  });
  const linhaNascimento = r.achados.find((a) => a.chave === 'nascimento')?.linha ?? -1;
  const numero = primeiro([...f.codigos, f.texto].map((t) => digitosConferidos(t, 15, susValido)));
  return {
    valores: {
      'Número do cartão': numero && numero.replace(/^(\d{3})(\d{4})(\d{4})(\d{4})$/, '$1 $2 $3 $4'),
      // No cartão o nome vem sem rótulo, na linha acima do nascimento.
      Nome: valorDe(r, 'nome', nomeDePessoa) ?? (linhaNascimento > 0 ? nomeDePessoa(f.linhas[linhaNascimento - 1].texto) : null),
      'Data de nascimento': valorDe(r, 'nascimento', passada(f.hoje)),
      Sexo: valorDe(r, 'sexo', sexoNoTexto),
    },
  };
}

function lerMilitar(f: Folha): Leitura {
  const r = f.rotular({
    tipo: ['Tipo de documento'],
    ra: ['RA', 'Registro de alistamento'],
    cpf: ['CPF'],
    nome: ['Nome'],
    filiacao: ['Filiação'],
    nascimento: ['Local e data de nascimento', 'Data de nascimento'],
    naturalidade: ['Naturalidade'],
    amparo: ['Amparo legal'],
    expedicao: ['Expedido(a) em', 'Expedido em', 'Expedida em', 'Local e data da expedição do documento'],
    incorporacao: ['Incorporado/matriculado', 'Incorporado / matriculado', 'Incorporação'],
    licenciamento: ['Licenciado/desligado/demitido', 'Licenciado / desligado / demitido', 'Licenciamento'],
    tempo: ['Tempo de serviço'],
    situacao: ['Situação'],
    validade: ['Válido até'],
    csm: ['CSM'],
    dispensa: ['Data da dispensa', 'Dispensado em', 'Dispensado do serviço militar inicial em'],
    motivo: ['Motivo da dispensa', 'Motivo', 'Por ter sido incluído no', 'Por'],
    outros: ['Tempo de serviço por OM(s)', 'Informações', 'Código hash'],
  });
  const t = semAcento(f.texto);
  const tipo = /ALISTAMENTO MILITAR/.test(t) ? 'Alistamento' : /DISPENSA DE INCORPORACAO/.test(t) ? 'Dispensa de incorporação' : /RESERVISTA/.test(t) ? 'Reservista' : null;
  const expedicao = valorDe(r, 'expedicao', passada(f.hoje));
  const localNascimento = linhasDe(r, 'nascimento', 2);
  const validade = valorDe(r, 'validade', dataNoTexto);
  const doTipo = (alvo: string, valor: string | null) => (tipo === alvo ? valor : null);
  return {
    valores: {
      Tipo: tipo,
      RA: valorDe(r, 'ra', (x) => /^(\d{2}\.\d{3}\.\d{6}[-.]\d)/.exec(comoNumero(x).replace(/ /g, ''))?.[1] ?? null),
      CPF: valorDe(r, 'cpf', cpfDe),
      Filiação: filiacao(r),
      'Local de nascimento': primeiro(localNascimento.map((l) => lugar(l.replace(/\d{2}\/\d{2}\/\d{4}/, '')))),
      'Data de nascimento': valorDe(r, 'nascimento', passada(f.hoje), 2),
      Expedição: expedicao,
      Situação: doTipo('Alistamento', valorDe(r, 'situacao', (x) => (/http|consulte/i.test(x) ? null : textoLivre(x)), 2)),
      Categoria: doTipo('Reservista', /RESERVISTA DE (\d)[ªA°º]? ?CATEGORIA/.exec(t)?.[1].concat('ª categoria') ?? null),
      Incorporação: doTipo('Reservista', valorDe(r, 'incorporacao', passada(f.hoje))),
      Licenciamento: doTipo('Reservista', valorDe(r, 'licenciamento', passada(f.hoje))),
      'Tempo de serviço': doTipo('Reservista', valorDe(r, 'tempo', (x) => (/\d+ ?(ano|mes|dia)/i.test(semAcento(x)) ? textoLivre(x) : null))),
      CSM: doTipo('Dispensa de incorporação', valorDe(r, 'csm', (x) => /^(\d{1,2}[ªa°º]?(?: ?CSM)?)/.exec(x)?.[1] ?? null)),
      Naturalidade: doTipo('Dispensa de incorporação', valorDe(r, 'naturalidade', lugar)),
      'Data da dispensa': doTipo('Dispensa de incorporação', valorDe(r, 'dispensa', passada(f.hoje))),
      'Motivo da dispensa': doTipo('Dispensa de incorporação', valorDe(r, 'motivo', (x) => (/\p{L}{4}/u.test(x) ? textoLivre(x) : null), 2)),
    },
    validade: tipo === 'Alistamento' && validade && (!expedicao || validade > expedicao) ? validade : null,
  };
}

function lerCpf(f: Folha): Leitura {
  const r = f.rotular({ emissao: ['Data da emissão', 'Data de emissão', 'Emissão', 'Emitido em', 'Comprovante emitido às'], outros: ['Nascimento', 'Data de nascimento', 'Nome', 'Data da inscrição'] });
  const cpfs = cpfsNoTexto(f.texto);
  return { valores: { Número: cpfs.length === 1 ? formatarCpf(cpfs[0]) : null, Emissão: valorDe(r, 'emissao', passada(f.hoje)) } };
}

function lerCtps(f: Folha): Leitura {
  const r = f.rotular({
    numero: ['Número da CTPS', 'Número', 'CTPS nº', 'CTPS', 'Nº'],
    serie: ['Série'],
    uf: ['UF'],
    emissao: ['Data de emissão', 'Data da emissão', 'Emissão', 'Data de expedição'],
    outros: ['CPF', 'Nome', 'Data de nascimento', 'PIS/PASEP'],
  });
  const combinado = /(?:CTPS|CARTEIRA DE TRABALHO)[^\d\n]{0,20}(\d{5,8})[ /-]+(?:SERIE )?:? ?(\d{3,5})(?:[ /-]+([A-Z]{2})\b)?/.exec(semAcento(f.texto));
  return {
    valores: {
      Número: valorDe(r, 'numero', (t) => /^(\d[\d.]{4,9}\d)(?![\d.-])/.exec(t)?.[1] ?? null) ?? combinado?.[1],
      Série: valorDe(r, 'serie', (t) => /^(\d{3,5}(?:-\d)?)(?!\d)/.exec(t)?.[1] ?? null) ?? combinado?.[2],
      UF: valorDe(r, 'uf', (t) => /^([A-Z]{2})\b/.exec(t)?.[1] ?? null) ?? combinado?.[3],
      Emissão: valorDe(r, 'emissao', passada(f.hoje)),
    },
  };
}

function lerPis(f: Folha): Leitura {
  const r = f.rotular({ pis: ['PIS/PASEP', 'PIS', 'PASEP', 'NIS', 'NIT', 'PIS/PASEP/NIT', 'Número do PIS', 'Inscrição'], outros: ['CPF', 'Nome'] });
  const numero = valorDe(r, 'pis', (t) => digitosConferidos(t, 11, pisValido)) ?? digitosConferidos(f.texto.replace(/\d{3}\.\d{3}\.\d{3}-\d{2}/g, ' '), 11, pisValido);
  return { valores: { Número: numero && numero.replace(/^(\d{3})(\d{5})(\d{2})(\d)$/, '$1.$2.$3-$4') } };
}

const VACINAS: [RegExp, string][] = [
  [/COVID|CORONAVIRUS/, 'Covid-19'], [/FEBRE AMARELA/, 'Febre amarela'], [/INFLUENZA|GRIPE/, 'Influenza'], [/HEPATITE A/, 'Hepatite A'], [/HEPATITE B/, 'Hepatite B'], [/TRIPLICE VIRAL|\bSCR\b/, 'Tríplice viral'], [/TETRA ?VIRAL/, 'Tetraviral'],
  [/PENTAVALENTE/, 'Pentavalente'], [/HEXAVALENTE/, 'Hexavalente'], [/\bDTPA?\b|TRIPLICE BACTERIANA/, 'DTP'], [/DUPLA ADULTO|\bDT\b/, 'Dupla adulto (dT)'], [/\bBCG\b/, 'BCG'], [/\bHPV\b/, 'HPV'], [/PNEUMO/, 'Pneumocócica'], [/MENINGO/, 'Meningocócica'],
  [/VARICELA/, 'Varicela'], [/POLIO|\bVIP\b|\bVOP\b/, 'Poliomielite'], [/ROTAVIRUS/, 'Rotavírus'], [/RAIVA|ANTIRRABICA/, 'Raiva'], [/DENGUE/, 'Dengue'], [/HERPES/, 'Herpes-zóster'],
];

/** Carteira impressa ou certificado digital: uma linha por vacina, com a data. Escrita à mão não dá para ler. */
function lerVacinacao(f: Folha): Leitura {
  const livres: DocumentoLido['livres'] = [];
  for (const linha of f.linhas) {
    const texto = semAcento(linha.texto);
    const vacina = VACINAS.find(([padrao]) => padrao.test(texto))?.[1];
    const data = datasNoTexto(linha.texto).find((d) => d <= f.hoje);
    if (!vacina || !data) continue;
    const dose = /(\d)[ªA] ?DOSE|DOSE ?(\d|UNICA)|(REFORCO)/.exec(texto);
    const detalhe = dose ? (dose[3] ? ', reforço' : dose[2] === 'UNICA' ? ', dose única' : `, ${dose[1] ?? dose[2]}ª dose`) : '';
    livres.push({ nome: `${vacina}${detalhe}`, conteudo: data.split('-').reverse().join('/') });
  }
  return { valores: {}, livres };
}

/** Cartório em texto corrido: "14º Tabelião de Notas da Capital", "2º Oficial de Registro de Imóveis de Exemplo". */
function cartorioNoTexto(texto: string): string | null {
  const m = /((?:\d{1,2}[ºo°.]{0,2}|Primeiro|Segundo|Terceiro|Quarto|Quinto|Sexto|Sétimo|Oitavo|Nono|Décimo)?\s*(?:Tabeli[ãa]o|Tabelionato|Cart[óo]rio|Of[íi]cio|Oficial|Registro)\s+(?:de\s+)?(?:Notas|Registro|Im[óo]veis|Civil)[^,.;\n]{0,70})/i.exec(texto.replace(/\n/g, ' '));
  return m ? textoLivre(nomeProprio(m[1])) : null;
}

function lerPacto(f: Folha, registro: boolean): Leitura {
  const corrido = f.texto.replace(/\s+/g, ' ');
  const datas = datasNoTexto(corrido).filter((d) => d <= f.hoje);
  if (registro) {
    const numero = /(?:registrad[oa]|registro|matr[íi]cula|sob)[^.;]{0,40}?n[º°o.]*\s*([\d.]{1,10}\d|\d)/i.exec(corrido)?.[1] ?? null;
    return { valores: { Cartório: cartorioNoTexto(f.texto), 'Número do registro': numero, Data: datas.at(-1) } };
  }
  return {
    valores: {
      Cartório: cartorioNoTexto(f.texto),
      Livro: /livro\s*(?:n[º°o.]*)?\s*:?\s*([\dA-Z][\d.A-Z-]*)/i.exec(corrido)?.[1],
      Folha: /(?:folhas?|fls?\.?)\s*(?:n[º°o.]*)?\s*:?\s*(\d+(?:[./]\d+)*(?:\s*(?:a|e|\/)\s*\d+)?)/i.exec(corrido)?.[1],
      // A escritura abre com a data ("Aos vinte dias do mês de..."); as outras datas são de nascimento.
      Data: datas[0],
    },
  };
}

const LEITORES: Record<string, (f: Folha) => Leitura> = {
  cin: lerCin,
  cnh: lerCnh,
  pid: lerPid,
  passaporte: lerPassaporte,
  titulo_eleitor: lerTitulo,
  certidao_nascimento: lerCertidaoNascimento,
  certidao_casamento: lerCertidaoCasamento,
  sus: lerSus,
  militar: lerMilitar,
  cpf: lerCpf,
  ctps: lerCtps,
  pis: lerPis,
  vacinacao: lerVacinacao,
  pacto_escritura: (f) => lerPacto(f, false),
  pacto_registro: (f) => lerPacto(f, true),
};

function abrirFolha({ trechos, codigos }: ArquivoLido, hoje: string): Folha {
  const linhas = montarLinhas(trechos);
  return { linhas, texto: textoCorrido(linhas), codigos, hoje, mrz: lerMrz(linhas.map((l) => l.texto), hoje), rotular: (rotulos) => acharRotulos(linhas, rotulos) };
}

export function temLeitor(modelo: string | null): boolean {
  return !!modelo && modelo in LEITORES;
}

export function lerDocumentoPessoal(modelo: string, lido: ArquivoLido, hoje: string): DocumentoLido {
  const leitura = LEITORES[modelo]?.(abrirFolha(lido, hoje)) ?? { valores: {} };
  const nomes = new Set(modeloPorChave(modelo).campos.map((c) => c.nome));
  const valores = Object.fromEntries(Object.entries(leitura.valores).filter((e): e is [string, string] => !!e[1] && nomes.has(e[0])));
  return { valores, validade: leitura.validade ?? null, livres: leitura.livres ?? [] };
}

export function documentoTemDados({ valores, validade, livres }: DocumentoLido): boolean {
  return !!validade || livres.length > 0 || Object.keys(valores).some((nome) => nome !== 'Tipo');
}

export interface VistoLido {
  pais: string | null;
  tipo: string | null;
  numero: string | null;
  numero_controle: string | null;
  posto_emissor: string | null;
  entradas: EntradasVisto | null;
  passaporte_numero: string | null;
  emissao: string | null;
  validade: string | null;
  anotacoes: string | null;
}

export function lerVisto(lido: ArquivoLido, hoje: string): VistoLido {
  const f = abrirFolha(lido, hoje);
  const mrz = f.mrz?.tipo === 'visto' ? f.mrz : null;
  const r = f.rotular({
    posto: ['Issuing post name', 'Issued at', 'Place of issue', 'Issued in', 'Posto emissor'],
    controle: ['Control number', 'Control no'],
    tipo: ['Visa type / class', 'Visa type /class', 'Type of visa', 'Visa type', 'Visa class', 'Category', 'Categoria', 'Tipo de visto'],
    passaporte: ['Passport number', 'Passport no', 'Number of passport', 'Travel document no', 'Número do passaporte'],
    entradas: ['Number of entries', 'No of entries', 'Entries', 'Entradas'],
    emissao: ['Issue date', 'Date of issue', 'Issued on', 'Valid from', 'From', 'Data de emissão'],
    validade: ['Expiration date', 'Expiry date', 'Date of expiry', 'Valid until', 'Until', 'Válido até'],
    anotacao: ['Annotation', 'Remarks', 'Annotations', 'Observações'],
    numero: ['Visa number', 'Visa no', 'Número do visto'],
    outros: ['Surname', 'Given name', 'Given names', 'Sex', 'Birth date', 'Date of birth', 'Nationality', 'Duration of stay', 'Surname, name'],
  });
  const validade = mrz?.validade ?? valorDe(r, 'validade', dataNoTexto);
  const emissao = valorDe(r, 'emissao', passada(hoje));
  const semEspaco = (padrao: RegExp) => (t: string) => padrao.exec(t.replace(/ /g, ''))?.[1] ?? null;
  // No visto americano a faixa do pé traz o número do passaporte; o do visto vem sozinho, impresso em vermelho.
  const passaporte = valorDe(r, 'passaporte', (t) => /^([A-Z]{2} ?\d{6}|[A-Z] ?\d{7,8}|\d{8,9})(?!\d)/.exec(t)?.[1].replace(' ', '') ?? null) ?? (mrz?.pais === 'USA' ? mrz.numero || null : null);
  const soltos = new Set(f.linhas.map((l) => l.texto.replace(/ /g, '')).filter((t) => /^[A-Z]?\d{8}$/.test(t) && t !== passaporte));
  const numeroSolto = soltos.size === 1 ? [...soltos][0] : null;
  return {
    pais: mrz ? (PAISES[mrz.pais] ?? mrz.pais) : /UNITED STATES OF AMERICA/.test(semAcento(f.texto)) ? 'Estados Unidos' : null,
    tipo: valorDe(r, 'tipo', (t) => {
      const partes = t.toUpperCase().match(/[A-Z]{1,2}-?\d?(?:\/[A-Z]{1,2}-?\d)?/g);
      // No visto americano, o "R" (regular) vem antes da classe.
      return partes ? (partes.length > 1 && partes[0] === 'R' ? partes[1] : partes[0]) : null;
    }),
    numero: valorDe(r, 'numero', semEspaco(/^([A-Z]{0,2}\d{6,10})/)) ?? numeroSolto ?? (mrz && mrz.numero !== passaporte ? mrz.numero || null : null),
    numero_controle: valorDe(r, 'controle', semEspaco(/^(\d{8,16})/)),
    posto_emissor: valorDe(r, 'posto', (t) => nomeDePessoa(t, 1)),
    entradas: valorDe(r, 'entradas', (t): EntradasVisto | null => {
      const entradas = semAcento(t).trim();
      return /^M/.test(entradas) ? 'multiplas' : /^(S|1|01|ONE|UNI|SINGLE)\b/.test(entradas) ? 'unica' : /^(2|02|TWO|DOUBLE|DUAS)\b/.test(entradas) ? 'duas' : null;
    }),
    passaporte_numero: passaporte,
    emissao: emissao && (!validade || emissao < validade) && emissao !== mrz?.nascimento ? emissao : null,
    validade: validade && (!emissao || validade > emissao) ? validade : null,
    anotacoes: valorDe(r, 'anotacao', (t) => (/\p{L}{4}/u.test(t) && !t.includes('<<') ? textoLivre(t) : null)),
  };
}

export function vistoTemDados(v: VistoLido): boolean {
  return !!v.numero || !!v.validade || !!v.numero_controle;
}
