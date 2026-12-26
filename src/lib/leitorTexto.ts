import { semAcento } from './leitorValidacao';

/**
 * Texto com posição, igual para PDF digital e para foto: monta as linhas, acha os rótulos do documento
 * ("Data de emissão") e pega o valor ao lado ou embaixo de cada um, dentro da coluna do rótulo.
 */

/** `name` do erro de quando o leitor de fotos não está no aparelho e não deu para baixar. */
export const ERRO_LEITOR_NAO_BAIXADO = 'LeitorNaoBaixado';

/** Um pedaço de texto com a posição na página (origem no canto de cima, à esquerda). */
export interface Trecho {
  texto: string;
  x: number;
  y: number;
  largura: number;
  altura: number;
  pagina: number;
}

/** O que saiu de um arquivo: o texto com posição e o conteúdo dos QR Codes e códigos de barras. */
export interface ArquivoLido {
  trechos: Trecho[];
  codigos: string[];
}

export interface Palavra {
  texto: string;
  /** Sem acento nem pontuação nas pontas, em maiúsculas, para comparar com os rótulos. */
  chave: string;
  x: number;
  fim: number;
}

export interface Linha {
  palavras: Palavra[];
  texto: string;
  y: number;
  altura: number;
  pagina: number;
}

const chaveDaPalavra = (texto: string) => semAcento(texto).replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, '');

function palavrasDoTrecho(t: Trecho): Palavra[] {
  const porLetra = t.largura / Math.max(1, t.texto.length);
  return [...t.texto.matchAll(/\S+/g)].map((m) => ({
    texto: m[0],
    chave: chaveDaPalavra(m[0]),
    x: t.x + m.index * porLetra,
    fim: t.x + (m.index + m[0].length) * porLetra,
  }));
}

/** Junta os trechos em linhas, de cima para baixo e da esquerda para a direita. */
export function montarLinhas(trechos: Trecho[]): Linha[] {
  const grupos: { itens: Trecho[]; centro: number; altura: number; pagina: number }[] = [];
  const uteis = trechos.filter((t) => t.texto.trim());
  for (const t of [...uteis].sort((a, b) => a.pagina - b.pagina || a.y + a.altura / 2 - (b.y + b.altura / 2))) {
    const centro = t.y + t.altura / 2;
    const linha = grupos.slice(-4).find((g) => g.pagina === t.pagina && Math.abs(centro - g.centro) < Math.min(g.altura, t.altura) * 0.5);
    if (linha) {
      linha.itens.push(t);
      linha.centro += (centro - linha.centro) / linha.itens.length;
      linha.altura = Math.max(linha.altura, t.altura);
    } else grupos.push({ itens: [t], centro, altura: t.altura, pagina: t.pagina });
  }
  return grupos.map((g) => {
    const palavras = g.itens.flatMap(palavrasDoTrecho).sort((a, b) => a.x - b.x);
    return { palavras, texto: palavras.map((p) => p.texto).join(' '), y: g.centro - g.altura / 2, altura: g.altura, pagina: g.pagina };
  });
}

/** Quantas letras trocadas, faltando ou sobrando separam duas palavras. */
function distancia(a: string, b: string): number {
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    anterior = atual;
  }
  return anterior[b.length];
}

/** Iguais, com tolerância para o que a leitura de foto erra em palavras compridas. */
export function palavraParecida(lida: string, esperada: string): boolean {
  if (lida === esperada) return true;
  const tolerancia = esperada.length >= 9 ? 2 : esperada.length >= 5 ? 1 : 0;
  return tolerancia > 0 && Math.abs(lida.length - esperada.length) <= tolerancia && distancia(lida, esperada) <= tolerancia;
}

/** Rótulos conhecidos de um documento: chave do campo e as formas como ele aparece escrito. */
export type Rotulos = Record<string, string[]>;

export interface RotuloAchado {
  chave: string;
  linha: number;
  /** Índice da primeira palavra e da que vem depois da última. */
  de: number;
  ate: number;
  x: number;
  fim: number;
}

export interface TextoRotulado {
  linhas: Linha[];
  achados: RotuloAchado[];
}

const partesDoRotulo = (texto: string) => texto.split(/[\s/]+/).map(chaveDaPalavra).filter(Boolean);

/**
 * Quantas palavras da linha, a partir de `inicio`, formam o rótulo (0 = não é ele). Barras e traços soltos são
 * pulados, e "Validade/Valid until" vale o mesmo que "Validade / Valid until".
 */
function comprimentoDoRotulo(palavras: Palavra[], inicio: number, partes: string[]): number {
  let i = inicio;
  let feitas = 0;
  while (feitas < partes.length) {
    if (i >= palavras.length) return 0;
    const { chave } = palavras[i];
    if (chave === '') {
      if (i === inicio) return 0;
      i++;
      continue;
    }
    for (const pedaco of partesDoRotulo(chave)) {
      if (feitas === partes.length) break;
      if (!palavraParecida(pedaco, partes[feitas])) return 0;
      feitas++;
    }
    i++;
  }
  return i - inicio;
}

/** "Nacionalidade / Navonabty": tradução mal lida depois da barra ainda é rótulo, não valor. */
function fimDaTraducao({ palavras, altura }: Linha, fim: number): number {
  if (!palavras[fim - 1].texto.endsWith('/') && !palavras[fim]?.texto.startsWith('/')) return fim;
  let i = fim;
  while (i < palavras.length && palavras[i].x - palavras[i - 1].fim < altura * 1.2 && !/\d{2}/.test(palavras[i].texto)) i++;
  return i;
}

/** Marca onde está cada rótulo. Em cada posição vale o mais comprido ("Nome social" ganha de "Nome"). */
export function acharRotulos(linhas: Linha[], rotulos: Rotulos): TextoRotulado {
  const formas = Object.entries(rotulos)
    .flatMap(([chave, textos]) => textos.map((t) => ({ chave, partes: partesDoRotulo(t) })))
    .sort((a, b) => b.partes.length - a.partes.length);
  const achados: RotuloAchado[] = [];
  linhas.forEach((linha, numero) => {
    let i = 0;
    while (i < linha.palavras.length) {
      const anterior = linha.palavras[i - 1];
      const palavra = linha.palavras[i];
      const comecaTrecho = !anterior || palavra.x - anterior.fim > linha.altura * 0.7 || achados.some((a) => a.linha === numero && a.ate === i);
      const achado = formas
        .map((f) => ({ ...f, tamanho: comprimentoDoRotulo(linha.palavras, i, f.partes) }))
        .find((f) => f.tamanho > 0 && (comecaTrecho || f.partes.length > 1 || linha.palavras[i + f.tamanho - 1].texto.endsWith(':')));
      if (!achado) {
        i++;
        continue;
      }
      const ate = fimDaTraducao(linha, i + achado.tamanho);
      achados.push({ chave: achado.chave, linha: numero, de: i, ate, x: palavra.x, fim: linha.palavras[ate - 1].fim });
      i = ate;
    }
  });
  return { linhas, achados };
}

const limpar = (texto: string) => texto.replace(/^[\s:;.,|/_\-–—=*]+|[\s:;|/_\-–—=*]+$/g, '').replace(/\s+/g, ' ');
const juntar = (palavras: Palavra[]) => limpar(palavras.map((p) => p.texto).join(' '));

/** Texto à direita do rótulo, até o próximo rótulo da mesma linha. */
function textoADireita({ linhas, achados }: TextoRotulado, r: RotuloAchado): string {
  const proximo = achados.filter((a) => a.linha === r.linha && a.de >= r.ate).sort((a, b) => a.de - b.de)[0];
  return juntar(linhas[r.linha].palavras.slice(r.ate, proximo?.de));
}

/** Tira o texto de outra coluna: o que termina bem antes do rótulo, separado do valor por um espaço grande. */
function semVizinhoDaEsquerda(palavras: Palavra[], x: number, espaco: number): Palavra[] {
  const corte = palavras.findLastIndex((p, i) => p.fim < x && (palavras[i + 1]?.x ?? x) - p.fim > espaco);
  return palavras.slice(corte + 1);
}

/** Linhas embaixo do rótulo, só com o que está na coluna dele (do rótulo até o próximo à direita). */
function textosAbaixo({ linhas, achados }: TextoRotulado, r: RotuloAchado, quantas: number): string[] {
  const base = linhas[r.linha];
  const vizinhos = achados.filter((a) => a.linha === r.linha);
  const limite = vizinhos.filter((a) => a.de >= r.ate).sort((a, b) => a.x - b.x)[0]?.x ?? Infinity;
  const primeiro = r.de === 0;
  // Um pouco de folga à esquerda: valor centralizado ou alinhado à moldura começa antes do rótulo.
  const inicio = primeiro ? -Infinity : r.x - base.altura * 1.2;
  const textos: string[] = [];
  let y = base.y + base.altura;
  for (let i = r.linha + 1; i < linhas.length && textos.length < quantas; i++) {
    const linha = linhas[i];
    if (linha.pagina !== base.pagina || linha.y - y > base.altura * (textos.length === 0 ? 4.5 : 2.5)) break;
    // Outro rótulo na mesma coluna encerra o valor; o que vier antes dele na linha ainda é do campo.
    const rotulo = achados.filter((a) => a.linha === i && a.x < limite && a.fim > (primeiro ? r.x - base.altura * 2 : inicio)).sort((a, b) => a.x - b.x)[0];
    const ate = Math.min(limite - base.altura * 0.3, rotulo ? rotulo.x - 0.01 : Infinity);
    const naColuna = semVizinhoDaEsquerda(linha.palavras.filter((p) => (p.x + p.fim) / 2 > inicio && p.x < ate), r.x, base.altura * 3);
    if (naColuna.length === 0) {
      if (rotulo) break;
      continue;
    }
    textos.push(juntar(naColuna));
    y = linha.y + linha.altura;
  }
  return textos.filter(Boolean);
}

/** Os lugares onde o valor de um campo pode estar: ao lado do rótulo, na linha de baixo e nas duas juntas. */
export function candidatos(texto: TextoRotulado, chave: string, linhasAbaixo = 1): string[] {
  return texto.achados
    .filter((a) => a.chave === chave)
    .flatMap((r) => {
      const direita = textoADireita(texto, r);
      const abaixo = textosAbaixo(texto, r, linhasAbaixo);
      return [direita, abaixo.join(' '), ...(abaixo.length > 1 ? abaixo : [])];
    })
    .filter(Boolean);
}

/** Primeiro candidato que `ler` aceita. */
export function valorDe<T>(texto: TextoRotulado, chave: string, ler: (candidato: string) => T | null, linhasAbaixo = 1): T | null {
  for (const candidato of candidatos(texto, chave, linhasAbaixo)) {
    const valor = ler(candidato);
    if (valor !== null) return valor;
  }
  return null;
}

/** Linhas embaixo de um rótulo, uma a uma (filiação, avós). Se houver texto ao lado, ele é a primeira. */
export function linhasDe(texto: TextoRotulado, chave: string, quantas: number): string[] {
  for (const r of texto.achados.filter((a) => a.chave === chave)) {
    const linhas = [textoADireita(texto, r), ...textosAbaixo(texto, r, quantas)].filter(Boolean).slice(0, quantas);
    if (linhas.length > 0) return linhas;
  }
  return [];
}

/** Texto corrido inteiro, uma linha por linha do arquivo. */
export function textoCorrido(linhas: Linha[]): string {
  return linhas.map((l) => l.texto).join('\n');
}

const PARTICULAS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

/** "MARIA DA SILVA" vira "Maria da Silva". Texto que já tem minúsculas fica como está. */
export function nomeProprio(texto: string): string {
  if (/[a-zà-ú]/.test(texto)) return texto;
  return texto
    .toLowerCase()
    .split(' ')
    .map((p, i) => (i > 0 && PARTICULAS.has(p) ? p : p.replace(/^(\W*)(\p{L})/u, (_, antes: string, letra: string) => antes + letra.toUpperCase())))
    .join(' ');
}

// PO é a UF fictícia dos documentos de teste do projeto.
const UFS = 'AC|AL|AM|AP|BA|CE|DF|ES|GO|MA|MG|MS|MT|PA|PB|PE|PI|PO|PR|RJ|RN|RO|RR|RS|SC|SE|SP|TO';

/** "SAO PAULO - SP", "São Paulo/SP" e "SAO PAULO, SP" viram "São Paulo / SP" (sem inventar acento). */
export function municipioComUf(texto: string): string | null {
  const m = new RegExp(`^(\\p{L}[\\p{L}'. -]*?)[\\s,/()-]+(${UFS})\\b`, 'u').exec(limpar(texto));
  return m ? `${nomeProprio(m[1].trim())} / ${m[2]}` : null;
}

/** Texto que parece nome de gente ou de lugar: só letras, com pelo menos `minimo` palavras. */
export function nomeDePessoa(texto: string, minimo = 2): string | null {
  const limpo = limpar(texto);
  const palavras = limpo.split(' ');
  if (palavras.length < minimo || !/^[\p{L}'. -]+$/u.test(limpo) || limpo.replace(/[^\p{L}]/gu, '').length < 5) return null;
  return nomeProprio(limpo);
}

export function textoLivre(texto: string, minimo = 2): string | null {
  const limpo = limpar(texto);
  return limpo.replace(/[^\p{L}\d]/gu, '').length >= minimo ? limpo : null;
}
