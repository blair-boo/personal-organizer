import { somarDias } from './datas';
import { acharRotulos, candidatos, montarLinhas, textoCorrido, textoLivre, valorDe, type ArquivoLido, type Rotulos } from './leitorTexto';
import { cnpjsNoTexto, dataNoTexto, datasNoTexto, formatarCnpj, lerLinhaDigitavel, semAcento, valoresNoTexto, type LinhaDigitavel } from './leitorValidacao';

/** Lê cobrança (carnê, boleto, 2ª via, notificação) e certidão de débitos do IPTU, e sugere campos em outros documentos. */

export interface ParcelaLida {
  numero: number;
  vencimento: string;
  valor: number | null;
  linha_digitavel: string | null;
}

export interface CobrancaIptuLida {
  inscricao: string | null;
  ano: string | null;
  valorTotal: number | null;
  quantidade: number | null;
  parcelas: ParcelaLida[];
}

export interface CertidaoIptuLida {
  numero: string | null;
  inscricao: string | null;
  expedicao: string | null;
  validade: string | null;
  situacao: string | null;
}

const ROTULOS: Rotulos = {
  inscricao: ['Inscrição imobiliária', 'Inscrição do imóvel', 'Inscrição municipal do imóvel', 'Inscrição cadastral', 'Número do IPTU', 'Nº do IPTU', 'Cadastro do imóvel (Nº do IPTU)', 'Cadastro do imóvel', 'Número do contribuinte', 'Nº do contribuinte', 'Contribuinte', 'SQL',
    'Cód. cartográfico', 'Código cartográfico', 'Referência cadastral', 'Índice cadastral', 'Inscrição', 'Indicação fiscal'],
  ano: ['Exercício', 'Ano', 'Ano do exercício', 'Ano exercício'],
  total: ['Total a pagar (R$)', 'Total a pagar', 'Valor total do IPTU', 'Valor total do imposto', 'Total do IPTU', 'Imposto a pagar', 'Total do carnê', 'Total anual', 'Valor total', 'Total R$', 'Valor do lançamento', 'Total lançado'],
  quantidade: ['Total de parcelas', 'Quantidade de parcelas', 'Qtd. de parcelas', 'Número de parcelas', 'Nº de parcelas'],
  parcela: ['Parcela', 'Nº da parcela', 'Número da parcela', 'Parcela nº', 'Cota'],
  vencimento: ['Data de vencimento', 'Data do vencimento', 'Data vencimento', 'Vencimento', 'Vence em', '1º vencimento', 'Primeiro vencimento'],
  ultimo: ['Último vencimento'],
  valor: ['Valor (R$)', 'Valor do documento', 'Valor da parcela', 'Valor', 'Valor a pagar', 'Valor cobrado'],
  numero: ['Nº da certidão', 'Número da certidão', 'Certidão nº', 'Certidão número', 'Certidão de número'],
  expedicao: ['Data de expedição', 'Data da expedição', 'Expedida em', 'Expedição', 'Emitida em', 'Data de emissão', 'Data da emissão', 'Emissão', 'Emitida às'],
  validade: ['Válida até', 'Válido até', 'Validade', 'Data de validade', 'Validade até'],
  outros: ['Endereço', 'Endereço do imóvel', 'Bairro', 'CEP', 'Proprietário', 'Local do imóvel', 'Data base', 'NL', 'Loteamento', 'Inscrição anterior', 'Multa / Juros', 'Multa', 'Juros', 'Total pago', 'Nº do documento', 'Nosso número', 'CPF/CNPJ', 'CNPJ', 'Nome do contribuinte', 'Unidade', 'Cadastro anterior', 'Código de autenticação', 'Uso'],
};

/** Número de cadastro: tem pelo menos 6 dígitos e só dígitos, pontos, traços e barras (até duas letras). Nunca CPF ou CNPJ. */
function inscricaoNoTexto(texto: string): string | null {
  for (const m of texto.matchAll(/(?<![\w.])[\dA-Z][\dA-Z./-]{4,28}[\dA-Z](?![\w])/g)) {
    const digitos = m[0].replace(/\D/g, '');
    if (digitos.length < 6 || digitos.length > 25 || (m[0].match(/[A-Z]/g) ?? []).length > 2) continue;
    if (datasNoTexto(m[0]).length > 0 || /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(m[0]) || cnpjsNoTexto(m[0]).length > 0) continue;
    return m[0];
  }
  return null;
}

function anoNoTexto(texto: string): string | null {
  return /(?<!\d)(20[2-9]\d)(?!\d)/.exec(texto)?.[1] ?? null;
}

/** Linhas digitáveis da folha, na ordem, conferidas pelos dígitos. */
export function linhasDigitaveis(texto: string, hoje: string): LinhaDigitavel[] {
  const achadas = new Map<string, LinhaDigitavel>();
  for (const m of texto.matchAll(/(?<!\d)\d(?:[ .-]{0,3}\d){46,47}(?!\d)/g)) {
    const lida = lerLinhaDigitavel(m[0], hoje);
    if (lida) achadas.set(lida.digitos, lida);
  }
  return [...achadas.values()];
}

/** Parcelas de tabela: "1ª 09/02/2027 184,00", "Parcela 01 vencimento 09/02/2027 R$ 184,00" ou "01/10 09/02/2027". */
function parcelasDaTabela(linhas: string[]): ParcelaLida[] {
  const parcelas = new Map<number, ParcelaLida>();
  for (const linha of linhas) {
    const m = /(?:^|PARCELA ?:? ?|\s)(\d{1,2})(?: ?[ªAº°)]+| ?\/ ?\d{1,2}(?!\d| ?\/))?[ :.-]+(?:VENC[A-Z]*\.?:? ?)?(\d{1,2}[/.]\d{1,2}[/.]\d{4})(.*)$/.exec(semAcento(linha));
    if (!m) continue;
    const numero = Number(m[1]);
    const vencimento = dataNoTexto(m[2]);
    if (!vencimento || numero < 1 || numero > 12 || parcelas.has(numero)) continue;
    parcelas.set(numero, { numero, vencimento, valor: valoresNoTexto(m[3])[0] ?? null, linha_digitavel: null });
  }
  const lista = [...parcelas.values()].sort((a, b) => a.numero - b.numero);
  // Só vale se for mesmo uma sequência: parcela 1, 2, 3... com vencimentos crescentes.
  const emOrdem = lista.length >= 2 && lista.every((p, i) => p.numero === lista[0].numero + i && (i === 0 || p.vencimento > lista[i - 1].vencimento));
  return emOrdem ? lista : [];
}

export function ehCertidaoDeDebitos(texto: string): boolean {
  const t = semAcento(texto);
  return /CERTIDAO/.test(t) && /DEBITO|TRIBUTO/.test(t) && !/LINHA DIGITAVEL|PARCELA UNICA|TOTAL DE PARCELAS/.test(t);
}

export function lerCobrancaIptu({ trechos }: ArquivoLido, hoje: string): CobrancaIptuLida {
  const linhas = montarLinhas(trechos);
  const texto = textoCorrido(linhas);
  const rotulado = acharRotulos(linhas, ROTULOS);
  const boletos = linhasDigitaveis(texto, hoje);
  const quantidadeEscrita = valorDe(rotulado, 'quantidade', (t) => Number(/^\D{0,4}(\d{1,2})(?!\d)/.exec(t)?.[1]) || null);
  const deQuantas = [...semAcento(texto).matchAll(/(?:PARCELA|COTA) ?:? ?(\d{1,2}) ?(?:\/|DE) ?(\d{1,2})(?![\d/])/g)].map((m) => ({ numero: Number(m[1]), total: Number(m[2]) })).filter((p) => p.numero <= p.total && p.total <= 12);

  let parcelas = parcelasDaTabela(linhas.map((l) => l.texto));
  if (parcelas.length === 0) {
    // Folha de boletos: a cada linha digitável corresponde um "Parcela: 3/10" e um vencimento.
    const numeros = [...new Set(deQuantas.map((p) => p.numero))];
    const vencimentos = [...new Set(candidatos(rotulado, 'vencimento').flatMap((c) => datasNoTexto(c).slice(0, 1)))];
    const valores = candidatos(rotulado, 'valor').map((c) => valoresNoTexto(c)[0]).filter((v) => v > 0);
    const total = Math.max(boletos.length, vencimentos.length);
    if (numeros.length > 0 && vencimentos.length === numeros.length && total === numeros.length) {
      parcelas = numeros.map((numero, i) => ({ numero, vencimento: vencimentos[i], valor: boletos[i]?.valor ?? (numeros.length === 1 ? (valores[0] ?? null) : null), linha_digitavel: null }));
    }
  }
  if (boletos.length === parcelas.length) parcelas = parcelas.map((p, i) => ({ ...p, valor: p.valor ?? boletos[i].valor, linha_digitavel: boletos[i].digitos }));

  const ano = valorDe(rotulado, 'ano', anoNoTexto) ?? /IPTU\s*(?:DE\s*|\/\s*)?(20[2-9]\d)/i.exec(texto)?.[1] ?? null;
  return {
    inscricao: valorDe(rotulado, 'inscricao', inscricaoNoTexto),
    ano,
    valorTotal: valorDe(rotulado, 'total', (t) => valoresNoTexto(t).at(-1) || null),
    quantidade: quantidadeEscrita ?? deQuantas[0]?.total ?? (parcelas.length > 1 ? parcelas.length : null),
    parcelas,
  };
}

const DIAS_POR_EXTENSO = /VALID[AO] POR (\d{1,3}) ?(?:\([^)]*\))? ?(DIAS|MESES)|VALIDADE(?: DE|:)? ?(\d{1,3}) ?(?:\([^)]*\))? ?(DIAS|MESES)/;

export function lerCertidaoIptu({ trechos }: ArquivoLido): CertidaoIptuLida {
  const linhas = montarLinhas(trechos);
  const texto = textoCorrido(linhas);
  const corrido = semAcento(texto).replace(/\s+/g, ' ');
  const rotulado = acharRotulos(linhas, ROTULOS);
  const expedicao = valorDe(rotulado, 'expedicao', dataNoTexto);
  const prazo = DIAS_POR_EXTENSO.exec(corrido);
  const dias = prazo ? Number(prazo[1] ?? prazo[3]) * ((prazo[2] ?? prazo[4]) === 'MESES' ? 30 : 1) : 0;
  const situacao = /NAO CONSTAM? (?:DEBITO|PENDENCIA)|CERTIDAO NEGATIVA|INEXIST[A-Z]+ (?:DE )?DEBITO/.test(corrido) && !/POSITIVA COM EFEITO/.test(corrido)
    ? 'Não constam débitos'
    : /POSITIVA COM EFEITO/.test(corrido)
      ? 'Positiva com efeito de negativa'
      : /CONSTAM? (?:OS SEGUINTES )?DEBITO|CERTIDAO POSITIVA/.test(corrido)
        ? 'Constam débitos'
        : null;
  return {
    numero: valorDe(rotulado, 'numero', (t) => /^([\dA-Z][\dA-Z./-]*\d[\dA-Z./-]*)/i.exec(t)?.[1] ?? null),
    inscricao: valorDe(rotulado, 'inscricao', inscricaoNoTexto),
    expedicao,
    validade: valorDe(rotulado, 'validade', dataNoTexto) ?? (expedicao && dias ? somarDias(expedicao, dias) : null),
    situacao,
  };
}

export interface CampoSugerido {
  nome: string;
  conteudo: string;
}

/** Documentos do Apartamento, Arquivo e Outros: o que dá para reconhecer em qualquer papel. Quem usa escolhe o que fica. */
export function sugerirCampos({ trechos }: ArquivoLido, hoje: string): CampoSugerido[] {
  const linhas = montarLinhas(trechos);
  const texto = textoCorrido(linhas);
  const rotulado = acharRotulos(linhas, {
    emissao: ['Data de emissão', 'Data da emissão', 'Emissão', 'Emitido em', 'Emitida em', 'Data de expedição'],
    vencimento: ['Data de vencimento', 'Vencimento', 'Vence em'],
    validade: ['Válido até', 'Válida até', 'Data de validade', 'Validade'],
    total: ['Valor total', 'Total a pagar', 'Valor a pagar', 'Valor do documento', 'Valor do contrato', 'Total R$', 'Valor'],
    numero: ['Número do contrato', 'Nº do contrato', 'Contrato nº', 'Número do documento', 'Nº do documento', 'Apólice', 'Protocolo', 'Número da matrícula', 'Matrícula nº'],
    empresa: ['Razão social'],
    outros: ['CPF', 'CNPJ', 'Endereço', 'Nome', 'Telefone', 'CEP', 'Bairro'],
  });
  const br = (data: string | null) => data?.split('-').reverse().join('/') ?? null;
  const valor = valorDe(rotulado, 'total', (t) => valoresNoTexto(t).at(-1) || null);
  const sugestoes: [string, string | null][] = [
    ['Empresa', valorDe(rotulado, 'empresa', (t) => (/\p{L}{3}/u.test(t) ? textoLivre(t) : null))],
    ...cnpjsNoTexto(texto).slice(0, 2).map((c, i): [string, string] => [i === 0 ? 'CNPJ' : 'Outro CNPJ', formatarCnpj(c)]),
    ['Número', valorDe(rotulado, 'numero', (t) => /^(?:n[º°.o]\.? *)?([A-Z0-9][A-Z0-9./-]*\d[A-Z0-9./-]*)/i.exec(t)?.[1] ?? null)],
    ['Data de emissão', br(valorDe(rotulado, 'emissao', dataNoTexto))],
    ['Vencimento', br(valorDe(rotulado, 'vencimento', dataNoTexto))],
    ['Validade', br(valorDe(rotulado, 'validade', dataNoTexto))],
    ['Valor', valor === null ? null : `R$ ${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
    ['Linha digitável', linhasDigitaveis(texto, hoje)[0]?.digitos ?? null],
  ];
  if (!sugestoes.some(([nome, conteudo]) => conteudo && /Data|Vencimento|Validade/.test(nome))) {
    const datas = [...new Set(datasNoTexto(texto))];
    if (datas.length === 1) sugestoes.push(['Data', br(datas[0])]);
  }
  return sugestoes.flatMap(([nome, conteudo]) => (conteudo ? [{ nome, conteudo }] : []));
}
