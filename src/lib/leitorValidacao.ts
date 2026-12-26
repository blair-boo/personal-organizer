/**
 * Conferências do leitor de documentos: dígitos verificadores, datas, valores e a faixa de leitura
 * mecânica (MRZ). A regra é sempre a mesma: o que não confere vira null, para o campo ficar em branco
 * em vez de errado.
 */

/** Sem acento, em maiúsculas. */
export function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

export function soDigitos(texto: string): string {
  return texto.replace(/\D/g, '');
}

/** Troca letras que o leitor de foto confunde com números. Só usar onde se espera número. */
export function comoNumero(texto: string): string {
  return texto.replace(/[OoQD]/g, '0').replace(/[Il|!]/g, '1').replace(/[Ss]/g, '5').replace(/B/g, '8').replace(/[Zz]/g, '2');
}

function somaComPesos(digitos: string, peso: (indice: number) => number): number {
  // charCode - 48 vale também para o CNPJ com letras (Receita, a partir de julho de 2026).
  return [...digitos].reduce((soma, d, i) => soma + (d.charCodeAt(0) - 48) * peso(i), 0);
}

const todosIguais = (texto: string) => /^(.)\1*$/.test(texto);
/** Resto por 11 em que 0 e 1 viram dígito 0. */
const modulo11 = (soma: number) => (soma % 11 < 2 ? 0 : 11 - (soma % 11));
/** Pesos 2 a 9 a partir da direita. */
const pesoDaDireita = (tamanho: number) => (i: number) => ((tamanho - 1 - i) % 8) + 2;

// --- Dígitos verificadores -----------------------------------------------------------------

export function cpfValido(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || todosIguais(cpf)) return false;
  const dv = (base: string) => modulo11(somaComPesos(base, (i) => base.length + 1 - i));
  return dv(cpf.slice(0, 9)) === Number(cpf[9]) && dv(cpf.slice(0, 10)) === Number(cpf[10]);
}

export function cnpjValido(cnpj: string): boolean {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj) || todosIguais(cnpj)) return false;
  const dv = (base: string) => modulo11(somaComPesos(base, pesoDaDireita(base.length)));
  return dv(cnpj.slice(0, 12)) === Number(cnpj[12]) && dv(cnpj.slice(0, 13)) === Number(cnpj[13]);
}

/** Chave de acesso da nota fiscal: 44 posições, com mês, CNPJ de quem emitiu e dígito conferidos. */
export function chaveDeAcessoValida(chave: string): boolean {
  if (!/^\d{6}[0-9A-Z]{12}\d{26}$/.test(chave)) return false;
  const mes = Number(chave.slice(4, 6));
  if (mes < 1 || mes > 12) return false;
  // Produtor rural emite com CPF, com zeros à esquerda.
  if (!cnpjValido(chave.slice(6, 20)) && !cpfValido(chave.slice(9, 20))) return false;
  return modulo11(somaComPesos(chave.slice(0, 43), pesoDaDireita(43))) === Number(chave[43]);
}

/** Número de registro da CNH. */
export function cnhValida(registro: string): boolean {
  if (!/^\d{11}$/.test(registro) || todosIguais(registro)) return false;
  const base = registro.slice(0, 9);
  const resto1 = somaComPesos(base, (i) => 9 - i) % 11;
  const dv1 = resto1 >= 10 ? 0 : resto1;
  const resto2 = somaComPesos(base, (i) => i + 1) % 11;
  let dv2 = resto2 >= 10 ? 0 : resto2 - (resto1 >= 10 ? 2 : 0);
  if (dv2 < 0) dv2 += 11;
  return dv1 === Number(registro[9]) && (dv2 >= 10 ? 0 : dv2) === Number(registro[10]);
}

/** Inscrição do título de eleitor (12 dígitos; o estado é o par antes dos verificadores). */
export function tituloValido(inscricao: string): boolean {
  if (!/^\d{12}$/.test(inscricao)) return false;
  const uf = inscricao.slice(8, 10);
  if (Number(uf) < 1 || Number(uf) > 28) return false;
  const spOuMg = uf === '01' || uf === '02';
  const dv = (soma: number) => {
    const resto = soma % 11;
    if (resto === 10) return 0;
    return resto === 0 && spOuMg ? 1 : resto;
  };
  const dv1 = dv(somaComPesos(inscricao.slice(0, 8), (i) => i + 2));
  const dv2 = dv(Number(uf[0]) * 7 + Number(uf[1]) * 8 + dv1 * 9);
  return dv1 === Number(inscricao[10]) && dv2 === Number(inscricao[11]);
}

export function pisValido(pis: string): boolean {
  if (!/^\d{11}$/.test(pis) || todosIguais(pis)) return false;
  return modulo11(somaComPesos(pis.slice(0, 10), pesoDaDireita(10))) === Number(pis[10]);
}

/** Cartão Nacional de Saúde. */
export function susValido(numero: string): boolean {
  return /^[12789]\d{14}$/.test(numero) && somaComPesos(numero, (i) => 15 - i) % 11 === 0;
}

/** Matrícula das certidões de registro civil (32 dígitos). */
export function matriculaValida(matricula: string): boolean {
  if (!/^\d{32}$/.test(matricula) || todosIguais(matricula)) return false;
  const dv = (base: string) => {
    const resto = somaComPesos(base, (i) => (32 - base.length + i) % 11) % 11;
    return resto > 9 ? 1 : resto;
  };
  return dv(matricula.slice(0, 30)) === Number(matricula[30]) && dv(matricula.slice(0, 31)) === Number(matricula[31]);
}

function modulo10(digitos: string): number {
  const soma = [...digitos].reverse().reduce((total, d, i) => {
    const produto = Number(d) * (i % 2 === 0 ? 2 : 1);
    return total + (produto > 9 ? produto - 9 : produto);
  }, 0);
  return (10 - (soma % 10)) % 10;
}

export interface LinhaDigitavel {
  /** Só os dígitos (47 no boleto de banco, 48 na guia de tributo). */
  digitos: string;
  valor: number | null;
  /** Só o boleto de banco traz o vencimento no código. */
  vencimento: string | null;
}

/** Confere os dígitos da linha digitável e tira dela o valor e, no boleto de banco, o vencimento. */
export function lerLinhaDigitavel(texto: string, hoje: string): LinhaDigitavel | null {
  const digitos = soDigitos(texto);
  if (digitos.length === 48 && digitos[0] === '8') {
    const dv = '67'.includes(digitos[2]) ? modulo10 : (base: string) => modulo11(somaComPesos(base, pesoDaDireita(base.length)));
    const blocos = [0, 12, 24, 36].map((i) => digitos.slice(i, i + 12));
    if (blocos.some((b) => dv(b.slice(0, 11)) !== Number(b[11]))) return null;
    const codigo = blocos.map((b) => b.slice(0, 11)).join('');
    if (dv(codigo.slice(0, 3) + codigo.slice(4)) !== Number(codigo[3])) return null;
    // 6 e 8 trazem o valor em reais; 7 e 9 trazem quantidade de moeda.
    const valor = '68'.includes(digitos[2]) ? Number(codigo.slice(4, 15)) / 100 : 0;
    return { digitos, valor: valor || null, vencimento: null };
  }
  if (digitos.length === 47) {
    const blocos: [string, string][] = [[digitos.slice(0, 9), digitos[9]], [digitos.slice(10, 20), digitos[20]], [digitos.slice(21, 31), digitos[31]]];
    if (blocos.some(([base, dv]) => modulo10(base) !== Number(dv))) return null;
    return { digitos, valor: Number(digitos.slice(37)) / 100 || null, vencimento: vencimentoDoFator(Number(digitos.slice(33, 37)), hoje) };
  }
  return null;
}

/** Dias desde 07/10/1997. O contador recomeçou em 1000 no dia 22/02/2025. Vale a data mais perto de hoje. */
function vencimentoDoFator(fator: number, hoje: string): string | null {
  if (fator < 1000) return null;
  const dia = 24 * 60 * 60 * 1000;
  const agora = Date.parse(hoje);
  const datas = [Date.UTC(1997, 9, 7) + fator * dia, Date.UTC(2025, 1, 22) + (fator - 1000) * dia];
  datas.sort((a, b) => Math.abs(a - agora) - Math.abs(b - agora));
  return new Date(datas[0]).toISOString().slice(0, 10);
}

/** Linha digitável com os espaços de cada bloco, como vem impressa. */
export function formatarLinhaDigitavel(digitos: string): string {
  if (digitos.length === 48) return [0, 12, 24, 36].map((i) => `${digitos.slice(i, i + 11)}-${digitos[i + 11]}`).join(' ');
  if (digitos.length !== 47) return digitos;
  const p = (de: number, ate: number) => digitos.slice(de, ate);
  return `${p(0, 5)}.${p(5, 10)} ${p(10, 15)}.${p(15, 21)} ${p(21, 26)}.${p(26, 32)} ${p(32, 33)} ${p(33, 47)}`;
}

export function formatarCpf(cpf: string): string {
  return cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
}

export function formatarCnpj(cnpj: string): string {
  return cnpj.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
}

/** CPFs válidos que aparecem no texto, sem repetir. */
export function cpfsNoTexto(texto: string): string[] {
  const achados = texto.match(/(?<!\d)\d{3}[. ]?\d{3}[. ]?\d{3}[-./ ]?\d{2}(?!\d)/g) ?? [];
  return [...new Set(achados.map(soDigitos).filter(cpfValido))];
}

export function cnpjsNoTexto(texto: string): string[] {
  const achados = texto.toUpperCase().match(/(?<![0-9A-Z])[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\/?[0-9A-Z]{4}-?\d{2}(?!\d)/g) ?? [];
  return [...new Set(achados.map((c) => c.replace(/[^0-9A-Z]/g, '')).filter((c) => /\d{4}/.test(c) && cnpjValido(c)))];
}

// --- Datas e valores -----------------------------------------------------------------------

const MESES: Record<string, number> = {
  JANEIRO: 1, FEVEREIRO: 2, MARCO: 3, ABRIL: 4, MAIO: 5, JUNHO: 6, JULHO: 7, AGOSTO: 8, SETEMBRO: 9, OUTUBRO: 10, NOVEMBRO: 11, DEZEMBRO: 12,
  JAN: 1, FEV: 2, FEB: 2, MAR: 3, ABR: 4, APR: 4, MAI: 5, MAY: 5, JUN: 6, JUL: 7, AGO: 8, AUG: 8, SET: 9, SEP: 9, OUT: 10, OCT: 10, NOV: 11, DEZ: 12, DEC: 12,
};

/** AAAA-MM-DD se a data existe e faz sentido num documento; senão null. */
export function dataIso(ano: number, mes: number, dia: number): string | null {
  if (ano < 1900 || ano > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > new Date(ano, mes, 0).getDate()) return null;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

const NUMEROS_POR_EXTENSO: Record<string, number> = {
  PRIMEIRO: 1, UM: 1, UMA: 1, DOIS: 2, DUAS: 2, TRES: 3, QUATRO: 4, CINCO: 5, SEIS: 6, SETE: 7, OITO: 8, NOVE: 9, DEZ: 10, ONZE: 11, DOZE: 12, TREZE: 13, QUATORZE: 14, CATORZE: 14,
  QUINZE: 15, DEZESSEIS: 16, DEZESSETE: 17, DEZOITO: 18, DEZENOVE: 19, VINTE: 20, TRINTA: 30, QUARENTA: 40, CINQUENTA: 50, SESSENTA: 60, SETENTA: 70, OITENTA: 80, NOVENTA: 90,
  CEM: 100, CENTO: 100, DUZENTOS: 200, TREZENTOS: 300, QUATROCENTOS: 400, QUINHENTOS: 500, SEISCENTOS: 600, SETECENTOS: 700, OITOCENTOS: 800, NOVECENTOS: 900,
};

/** "mil novecentos e noventa e seis" = 1996. Null se houver palavra que não é número. */
function numeroPorExtenso(texto: string): number | null {
  let total = 0;
  let achou = false;
  for (const palavra of texto.split(/[\s,]+/).filter((p) => p && p !== 'E')) {
    if (palavra === 'MIL') total = (total || 1) * 1000;
    else if (palavra in NUMEROS_POR_EXTENSO) total += NUMEROS_POR_EXTENSO[palavra];
    else return null;
    achou = true;
  }
  return achou ? total : null;
}

const NOMES_DOS_MESES = 'JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO';

/** Todas as datas do texto, na ordem em que aparecem: 02/03/2026, 02.03.2026, 2 de março de 2026, por extenso, 02MAR2026 e 02 MAR/MAR 2026. */
export function datasNoTexto(texto: string): string[] {
  const t = semAcento(texto);
  const achadas: { posicao: number; data: string }[] = [];
  const procurar = (padrao: RegExp, ler: (m: RegExpMatchArray) => string | null) => {
    for (const m of t.matchAll(padrao)) {
      const data = ler(m);
      if (data) achadas.push({ posicao: m.index, data });
    }
  };
  procurar(/(?<!\d)(\d{1,2}) ?[/.-] ?(\d{1,2}) ?[/.-] ?(\d{4})(?!\d)/g, (m) => dataIso(Number(m[3]), Number(m[2]), Number(m[1])));
  procurar(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g, (m) => dataIso(Number(m[1]), Number(m[2]), Number(m[3])));
  procurar(new RegExp(`(?<!\\d)(\\d{1,2})[ºO°]? +(?:DE +)?(${NOMES_DOS_MESES}) +(?:DE +)?(\\d{4})(?!\\d)`, 'g'), (m) => dataIso(Number(m[3]), MESES[m[2]], Number(m[1])));
  procurar(/(?<!\d)(\d{1,2}) ?([A-Z]{3})(?:[A-Z]? ?\/ ?[A-Z]{3,4})? ?(\d{4})(?!\d)/g, (m) => (m[2] in MESES ? dataIso(Number(m[3]), MESES[m[2]], Number(m[1])) : null));
  procurar(new RegExp(`((?:[A-Z]+ +){1,4}?)(?:DIAS? +)?(?:DO MES +)?DE +(${NOMES_DOS_MESES}) +(?:DO ANO +)?DE +((?:DOIS +)?MIL(?:,? +(?:E +)?[A-Z]+)*)`, 'g'), (m) => {
    const palavras = m[1].trim().split(/ +/);
    // O dia são as últimas palavras antes de "de março": corta o que vier antes dele ("aos", "nascida em").
    while (palavras.length > 0 && (palavras[0] === 'E' || numeroPorExtenso(palavras.join(' ')) === null)) palavras.shift();
    const ano = m[3].split(/ +/);
    while (ano.length > 0 && numeroPorExtenso(ano.join(' ')) === null) ano.pop();
    const dia = numeroPorExtenso(palavras.join(' '));
    const numeroDoAno = numeroPorExtenso(ano.join(' '));
    return dia && numeroDoAno ? dataIso(numeroDoAno, MESES[m[2]], dia) : null;
  });
  return achadas.sort((a, b) => a.posicao - b.posicao).map((a) => a.data);
}

export function dataNoTexto(texto: string): string | null {
  return datasNoTexto(texto)[0] ?? null;
}

/** Valores em reais do texto (com centavos), na ordem. */
export function valoresNoTexto(texto: string): number[] {
  return [...texto.matchAll(/(?<![\d.,])(\d{1,3}(?:\. ?\d{3})+|\d+), ?(\d{2})(?!\d)/g)].map((m) => Number(`${soDigitos(m[1])}.${m[2]}`));
}

/** O que foi lido só entra onde ainda não há nada: campo preenchido nunca é trocado. */
export function completarVazios<T extends object>(atual: T, lido: Partial<T>): { valores: T; preenchidos: (keyof T)[] } {
  const preenchidos = (Object.keys(lido) as (keyof T)[]).filter((c) => lido[c] !== undefined && lido[c] !== null && lido[c] !== '' && (atual[c] === undefined || atual[c] === null || atual[c] === ''));
  return { valores: { ...atual, ...Object.fromEntries(preenchidos.map((c) => [c, lido[c]])) }, preenchidos };
}

const nomeComparavel = (nome: string) => semAcento(nome).trim();

/** O mesmo para campos livres: completa a linha vazia de mesmo nome e acrescenta as que não existem. */
export function completarLinhas<L extends { nome: string; conteudo: string; lido?: boolean }>(linhas: L[], lidas: { nome: string; conteudo: string }[], criar: (nome: string, conteudo: string) => L): { linhas: L[]; preenchidos: number } {
  const resultado = [...linhas];
  let preenchidos = 0;
  for (const { nome, conteudo } of lidas) {
    if (!conteudo) continue;
    const posicao = resultado.findIndex((l) => nomeComparavel(l.nome) === nomeComparavel(nome));
    if (posicao >= 0 && resultado[posicao].conteudo.trim()) continue;
    if (posicao >= 0) resultado[posicao] = { ...resultado[posicao], conteudo, lido: true };
    else resultado.push({ ...criar(nome, conteudo), lido: true });
    preenchidos++;
  }
  return { linhas: resultado, preenchidos };
}

// --- MRZ -----------------------------------------------------------------------------------

export interface Mrz {
  tipo: 'identidade' | 'passaporte' | 'visto';
  pais: string;
  /** Vazio quando não foi possível conferir. */
  numero: string;
  nome: string;
  nascimento: string | null;
  sexo: 'M' | 'F' | null;
  validade: string | null;
  /** Identidade: dados opcionais (na CIN, o CPF). */
  opcional: string;
}

function dvMrz(texto: string): number {
  const valor = (c: string) => (c === '<' ? 0 : /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 55);
  return [...texto].reduce((soma, c, i) => soma + valor(c) * [7, 3, 1][i % 3], 0) % 10;
}

const confereMrz = (texto: string, dv: string) => (dv === '<' ? 0 : Number(dv)) === dvMrz(texto);

/** AAMMDD da MRZ. Nascimento é sempre passado; validade fica até 20 anos atrás ou no futuro. */
function dataDaMrz(texto: string, hoje: string, nascimento: boolean): string | null {
  if (!/^\d{6}$/.test(texto)) return null;
  const anoAtual = Number(hoje.slice(0, 4));
  const seculo = Math.floor(anoAtual / 100) * 100;
  let ano = seculo + Number(texto.slice(0, 2));
  if (nascimento && ano > anoAtual) ano -= 100;
  if (!nascimento && ano < anoAtual - 50) ano += 100;
  return dataIso(ano, Number(texto.slice(2, 4)), Number(texto.slice(4, 6)));
}

function nomeDaMrz(texto: string): string {
  const [sobrenome, nomes = ''] = texto.replace(/<+$/, '').split('<<');
  return `${nomes} ${sobrenome}`.replace(/</g, ' ').replace(/ +/g, ' ').trim();
}

/** Conserta trocas comuns entre letra e número num trecho em que só cabem números. */
const numerica = (texto: string) => texto.replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/B/g, '8').replace(/G/g, '6');

/** Acha e confere a faixa de leitura mecânica (passaporte, visto e verso da CIN). Só devolve se os dígitos baterem. */
export function lerMrz(linhas: string[], hoje: string): Mrz | null {
  const limpas = linhas.map((l) => l.toUpperCase().replace(/[«‹]/g, '<').replace(/[^A-Z0-9<]/g, '')).filter((l) => l.length >= 26);
  for (let i = 0; i < limpas.length; i++) {
    const mrz = lerTd1(limpas, i, hoje) ?? lerDuasLinhas(limpas, i, hoje);
    if (mrz) return mrz;
  }
  return lerPelasDatas(limpas, hoje);
}

/**
 * Na foto, zeros seguidos do número do passaporte às vezes se juntam e a segunda linha perde as colunas. As datas ainda
 * podem ser conferidas (cada uma tem o seu dígito, com o sexo no meio); o número fica em branco.
 */
function lerPelasDatas(linhas: string[], hoje: string): Mrz | null {
  const primeira = linhas.map((l) => /^([PV])[A-Z<]([A-Z]{3})([A-Z]+(?:<[A-Z]+)*<<[A-Z].*)$/.exec(l)).find((m) => m);
  if (!primeira) return null;
  for (const linha of linhas) {
    const datas = /(\d{6})(\d)([MF])(\d{6})(\d).?<{3}/.exec(linha);
    if (!datas || !confereMrz(datas[1], datas[2]) || !confereMrz(datas[4], datas[5])) continue;
    const nascimento = dataDaMrz(datas[1], hoje, true);
    const validade = dataDaMrz(datas[4], hoje, false);
    if (!nascimento || !validade) continue;
    return { tipo: primeira[1] === 'P' ? 'passaporte' : 'visto', pais: primeira[2], numero: '', nome: nomeDaMrz(primeira[3]), nascimento, sexo: datas[3] === 'F' ? 'F' : 'M', validade, opcional: '' };
  }
  return null;
}

/** Passaporte e visto: duas linhas de 44. Os números e as datas estão todos na segunda. */
function lerDuasLinhas(linhas: string[], i: number, hoje: string): Mrz | null {
  const segunda = linhas[i];
  const primeira = /^([PV])[A-Z<]([A-Z<]{3})(.+)$/.exec(linhas[i - 1] ?? '');
  if (segunda.length < 28) return null;
  const nascimento = numerica(segunda.slice(13, 20));
  const validade = numerica(segunda.slice(21, 28));
  const numero = segunda.slice(0, 9);
  if (!confereMrz(numero, numerica(segunda[9])) || !confereMrz(nascimento.slice(0, 6), nascimento[6]) || !confereMrz(validade.slice(0, 6), validade[6])) return null;
  // Primeira linha ilegível na foto: ainda dá para saber que é passaporte pelo último dígito, que confere a linha toda.
  const ehPassaporte = segunda.length === 44 && confereMrz(segunda.slice(0, 10) + nascimento + validade + segunda.slice(28, 43), numerica(segunda[43]));
  if (!primeira && !ehPassaporte) return null;
  return {
    tipo: primeira ? (primeira[1] === 'P' ? 'passaporte' : 'visto') : 'passaporte',
    pais: (primeira ? primeira[2] : segunda.slice(10, 13)).replace(/</g, ''),
    numero: numero.replace(/</g, ''),
    nome: primeira ? nomeDaMrz(primeira[3]) : '',
    nascimento: dataDaMrz(nascimento.slice(0, 6), hoje, true),
    sexo: segunda[20] === 'M' || segunda[20] === 'F' ? segunda[20] : null,
    validade: dataDaMrz(validade.slice(0, 6), hoje, false),
    opcional: segunda.slice(28).replace(/</g, ''),
  };
}

function lerTd1(linhas: string[], i: number, hoje: string): Mrz | null {
  const [primeira, segunda, terceira] = [linhas[i], linhas[i + 1], linhas[i + 2]];
  if (!/^[IAC][A-Z<]/.test(primeira) || !segunda || !terceira || primeira.length > 34) return null;
  const nascimento = numerica(segunda.slice(0, 7));
  const validade = numerica(segunda.slice(8, 15));
  if (!confereMrz(nascimento.slice(0, 6), nascimento[6]) || !confereMrz(validade.slice(0, 6), validade[6])) return null;
  return {
    tipo: 'identidade',
    pais: primeira.slice(2, 5).replace(/</g, ''),
    numero: confereMrz(primeira.slice(5, 14), numerica(primeira[14] ?? '')) ? primeira.slice(5, 14).replace(/</g, '') : '',
    nome: nomeDaMrz(terceira),
    nascimento: dataDaMrz(nascimento.slice(0, 6), hoje, true),
    sexo: segunda[7] === 'M' || segunda[7] === 'F' ? segunda[7] : null,
    validade: dataDaMrz(validade.slice(0, 6), hoje, false),
    opcional: `${primeira.slice(15)} ${segunda.slice(18, 29)}`.replace(/</g, ' ').trim(),
  };
}
