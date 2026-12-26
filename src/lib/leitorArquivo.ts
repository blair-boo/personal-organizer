import type { Worker } from 'tesseract.js';
import { ERRO_LEITOR_NAO_BAIXADO, montarLinhas, type ArquivoLido, type Trecho } from './leitorTexto';
import { lerMrz, semAcento } from './leitorValidacao';
import { carregarPdfjs } from './pdfTexto';

/**
 * Abre o arquivo no próprio aparelho e devolve o texto com posição. PDF digital: texto do próprio PDF. Foto, ou PDF
 * que é só imagem: reconhecimento de texto (Tesseract) e leitura de QR Code e código de barras (zxing).
 * Nada sai do aparelho. Os arquivos do Tesseract vêm junto do app e só são baixados na primeira foto lida.
 */

const MAXIMO_PAGINAS_TEXTO = 12;
const MAXIMO_PAGINAS_IMAGEM = 4;
/** Lado maior da imagem lida: letra pequena precisa de pontos, e imagem grande demais trava o celular. */
const LADO_IDEAL = 2400;
const AUMENTO_MAXIMO = 2.5;
const CONFIANCA_MINIMA = 25;
/** Palavra que só a segunda leitura achou precisa de mais certeza para entrar. */
const CONFIANCA_DO_COMPLEMENTO = 60;
/** Inclinação (cerca de meio grau) a partir da qual vale ler a foto de novo, já reta. */
const QUEDA_PARA_ENDIREITAR = 0.01;

type Avisar = (etapa: string) => void;

const enderecoDoLeitor = () => new URL(import.meta.env.BASE_URL + __PASTA_DO_LEITOR__, window.location.href).href;

/** Desenha a imagem em tons de cinza no tamanho ideal para a leitura. */
function prepararImagem(fonte: CanvasImageSource, largura: number, altura: number): HTMLCanvasElement {
  const escala = Math.min(AUMENTO_MAXIMO, LADO_IDEAL / Math.max(largura, altura));
  const tela = document.createElement('canvas');
  tela.width = Math.round(largura * escala);
  tela.height = Math.round(altura * escala);
  const pincel = tela.getContext('2d', { willReadFrequently: true });
  if (!pincel) throw new Error('Não foi possível abrir a imagem neste aparelho.');
  pincel.fillStyle = '#fff';
  pincel.fillRect(0, 0, tela.width, tela.height);
  pincel.imageSmoothingQuality = 'high';
  pincel.drawImage(fonte, 0, 0, tela.width, tela.height);
  const imagem = pincel.getImageData(0, 0, tela.width, tela.height);
  const { data } = imagem;
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
  pincel.putImageData(imagem, 0, 0);
  return tela;
}

/** Os arquivos do Tesseract não vieram (primeira leitura sem internet). O Tesseract sozinho ficaria esperando sem avisar. */
async function garantirArquivosDoLeitor(pasta: string): Promise<void> {
  try {
    const respostas = await Promise.all(['worker.min.js', 'nucleo.wasm.js', 'por.traineddata.gz'].map((nome) => fetch(pasta + nome)));
    if (respostas.some((r) => !r.ok)) throw new Error('arquivo do leitor não encontrado');
    await Promise.all(respostas.map((r) => r.arrayBuffer()));
  } catch (causa) {
    const erro = new Error('Os arquivos do leitor não puderam ser baixados.', { cause: causa });
    erro.name = ERRO_LEITOR_NAO_BAIXADO;
    throw erro;
  }
}

async function abrirReconhecedor(): Promise<Worker> {
  const pasta = enderecoDoLeitor();
  await garantirArquivosDoLeitor(pasta);
  const { createWorker, OEM, PSM } = await import('tesseract.js');
  const reconhecedor = await createWorker('por', OEM.LSTM_ONLY, {
    workerPath: `${pasta}worker.min.js`,
    corePath: `${pasta}nucleo.wasm.js`,
    langPath: pasta.replace(/\/$/, ''),
    workerBlobURL: false,
    // Quem guarda para usar sem internet é o service worker, não o Tesseract.
    cacheMethod: 'none',
  });
  await reconhecedor.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, preserve_interword_spaces: '1' });
  return reconhecedor;
}

/** Quanto as linhas da foto descem a cada ponto para a direita. Vale a do meio, pesando mais as linhas compridas. */
function inclinacao(bases: { x0: number; y0: number; x1: number; y1: number }[]): number {
  const medidas = bases
    .map(({ x0, y0, x1, y1 }) => ({ queda: (y1 - y0) / Math.max(1, x1 - x0), peso: x1 - x0 }))
    .filter((m) => m.peso > 40 && Math.abs(m.queda) < 0.35)
    .sort((a, b) => a.queda - b.queda);
  const metade = medidas.reduce((soma, m) => soma + m.peso, 0) / 2;
  let soma = 0;
  return medidas.find((m) => (soma += m.peso) >= metade)?.queda ?? 0;
}

/** Gira a imagem para as linhas ficarem retas. */
function endireitar(tela: HTMLCanvasElement, queda: number): HTMLCanvasElement {
  const reta = document.createElement('canvas');
  reta.width = tela.width;
  reta.height = tela.height;
  const pincel = reta.getContext('2d');
  if (!pincel) return tela;
  pincel.fillStyle = '#fff';
  pincel.fillRect(0, 0, reta.width, reta.height);
  pincel.translate(reta.width / 2, reta.height / 2);
  pincel.rotate(-Math.atan(queda));
  pincel.drawImage(tela, -tela.width / 2, -tela.height / 2);
  return reta;
}

type LinhaReconhecida = Awaited<ReturnType<typeof reconhecerLinhas>>[number];

function trechosDasLinhas(linhas: LinhaReconhecida[], queda: number, pagina: number, confianca: number): Trecho[] {
  return linhas.flatMap((linha) => {
    // Foto torta: tudo é medido pela linha de base, já endireitada, senão campos lado a lado viram linhas diferentes.
    const base = linha.baseline.y0 - queda * linha.baseline.x0;
    const altura = Math.max(1, linha.bbox.y1 - linha.bbox.y0 - Math.abs(queda) * (linha.bbox.x1 - linha.bbox.x0));
    return linha.words
      .filter((palavra) => palavra.confidence >= confianca && palavra.text.trim())
      .map(({ text, bbox }) => ({ texto: text, x: bbox.x0, y: base - altura, largura: bbox.x1 - bbox.x0, altura, pagina }));
  });
}

const seCruzam = (a: Trecho, b: Trecho) => a.x < b.x + b.largura && b.x < a.x + a.largura && a.y < b.y + b.altura && b.y < a.y + a.altura;

/**
 * Segunda leitura, no modo de página inteira: acha campos curtos dentro de caixinhas (zona, seção, categoria) que o
 * modo de texto espalhado pula. Só entra onde a primeira não leu nada.
 */
async function completarLeitura(reconhecedor: Worker, tela: HTMLCanvasElement, trechos: Trecho[], queda: number, pagina: number): Promise<Trecho[]> {
  const { PSM } = await import('tesseract.js');
  await reconhecedor.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
  const outros = trechosDasLinhas(await reconhecerLinhas(reconhecedor, tela), queda, pagina, CONFIANCA_DO_COMPLEMENTO);
  await reconhecedor.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
  return [...trechos, ...outros.filter((o) => /[\p{L}\d]/u.test(o.texto) && !trechos.some((t) => seCruzam(o, t)))];
}

/** Lê de novo só a faixa de letras e "<" do pé do documento, quando a leitura geral não acertou os dígitos dela. */
async function relerFaixa(reconhecedor: Worker, tela: HTMLCanvasElement, trechos: Trecho[], pagina: number): Promise<Trecho[]> {
  const hoje = new Date().toISOString().slice(0, 10);
  const faixaDe = (partes: Trecho[]) => lerMrz(montarLinhas(partes).map((l) => l.texto), hoje);
  const texto = semAcento(trechos.map((t) => t.texto).join(' '));
  if (!/PASSAPORTE|PASSPORT|VISA\b|<</.test(texto) || faixaDe(trechos)?.numero) return trechos;
  const comSetas = trechos.filter((t) => t.texto.includes('<<'));
  const altura = Math.max(0, ...comSetas.map((t) => t.altura));
  const topo = Math.max(0, Math.floor(comSetas.length > 0 ? Math.min(...comSetas.map((t) => t.y)) - altura * 1.5 : tela.height * 0.65));
  const fundo = Math.min(tela.height, Math.ceil(comSetas.length > 0 ? Math.max(...comSetas.map((t) => t.y)) + altura * 5 : tela.height));
  // Recorte em outra tela: com o recorte do próprio Tesseract as linhas compridas saem ilegíveis.
  const faixaDaTela = document.createElement('canvas');
  faixaDaTela.width = tela.width;
  faixaDaTela.height = fundo - topo;
  faixaDaTela.getContext('2d')?.drawImage(tela, 0, -topo);
  const { PSM } = await import('tesseract.js');
  const ler = async (caracteres: string) => {
    await reconhecedor.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, tessedit_char_whitelist: caracteres });
    const linhas = await reconhecerLinhas(reconhecedor, faixaDaTela);
    return trechosDasLinhas(linhas, 0, pagina, 0)
      .filter((t) => t.texto.includes('<'))
      .map((t) => ({ ...t, y: t.y + topo }));
  };
  try {
    const faixa = await ler('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<');
    const semAntiga = trechos.filter((t) => !faixa.some((s) => seCruzam(s, t)));
    if (faixaDe(faixa)?.numero) return [...semAntiga, ...faixa];
    // Só com algarismos, letra parecida (S, O, I) não atrapalha as datas. Vai para depois do fim da página.
    const datas = (await ler('0123456789MF<')).map((t) => ({ ...t, y: t.y + tela.height * 2 }));
    return faixaDe([...faixa, ...datas]) ? [...semAntiga, ...faixa, ...datas] : trechos;
  } finally {
    await reconhecedor.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: '' });
  }
}

async function reconhecerLinhas(reconhecedor: Worker, tela: HTMLCanvasElement) {
  const { data } = await reconhecedor.recognize(tela, {}, { blocks: true, text: false });
  return (data.blocks ?? []).flatMap((bloco) => bloco.paragraphs.flatMap((paragrafo) => paragrafo.lines));
}

async function lerImagem(reconhecedor: Worker, tela: HTMLCanvasElement, pagina: number): Promise<ArquivoLido> {
  const { lerCodigosDoDocumento } = await import('./rmqr');
  const pincel = tela.getContext('2d', { willReadFrequently: true });
  // Código ilegível não impede a leitura do texto.
  const codigos = pincel ? await lerCodigosDoDocumento(pincel.getImageData(0, 0, tela.width, tela.height)).catch(() => []) : [];
  let linhas = await reconhecerLinhas(reconhecedor, tela);
  let queda = inclinacao(linhas.map((l) => l.baseline));
  let folha = tela;
  if (Math.abs(queda) > QUEDA_PARA_ENDIREITAR) {
    // Linhas compridas e juntas (o código do pé do passaporte) se misturam na foto torta: endireita e lê de novo.
    folha = endireitar(tela, queda);
    linhas = await reconhecerLinhas(reconhecedor, folha);
    queda = inclinacao(linhas.map((l) => l.baseline));
  }
  const completos = await completarLeitura(reconhecedor, folha, trechosDasLinhas(linhas, queda, pagina, CONFIANCA_MINIMA), queda, pagina);
  const trechos = await relerFaixa(reconhecedor, folha, completos, pagina);
  return { trechos, codigos };
}

async function lerFoto(arquivo: Blob, avisar: Avisar): Promise<ArquivoLido> {
  const foto = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  const tela = prepararImagem(foto, foto.width, foto.height);
  foto.close();
  avisar('Preparando o leitor (na primeira vez demora mais)…');
  const reconhecedor = await abrirReconhecedor();
  try {
    avisar('Lendo a imagem…');
    return await lerImagem(reconhecedor, tela, 1);
  } finally {
    await reconhecedor.terminate();
  }
}

async function abrirPdf(arquivo: Blob) {
  const pdfjs = await carregarPdfjs();
  const tarefa = pdfjs.getDocument({ data: await arquivo.arrayBuffer(), wasmUrl: enderecoDoLeitor() });
  return { pdfjs, pdf: await tarefa.promise, fechar: () => tarefa.destroy() };
}

type PdfAberto = Awaited<ReturnType<typeof abrirPdf>>;

async function textoDoPdf({ pdfjs, pdf }: PdfAberto): Promise<ArquivoLido> {
  const trechos: Trecho[] = [];
  for (let pagina = 1; pagina <= Math.min(pdf.numPages, MAXIMO_PAGINAS_TEXTO); pagina++) {
    const folha = await pdf.getPage(pagina);
    const { transform } = folha.getViewport({ scale: 1 });
    for (const item of (await folha.getTextContent()).items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const [a, b, , , x, base] = pdfjs.Util.transform(transform, item.transform);
      // Texto de lado (margem da nota) só atrapalha a montagem das linhas.
      if (Math.abs(b) > Math.abs(a)) continue;
      const altura = item.height || Math.abs(a);
      trechos.push({ texto: item.str, x, y: base - altura, largura: item.width, altura, pagina });
    }
  }
  return { trechos, codigos: [] };
}

async function imagensDoPdf({ pdf }: PdfAberto, avisar: Avisar): Promise<ArquivoLido> {
  const lido: ArquivoLido = { trechos: [], codigos: [] };
  avisar('Preparando o leitor (na primeira vez demora mais)…');
  const reconhecedor = await abrirReconhecedor();
  try {
    const paginas = Math.min(pdf.numPages, MAXIMO_PAGINAS_IMAGEM);
    for (let pagina = 1; pagina <= paginas; pagina++) {
      avisar(paginas > 1 ? `Lendo a página ${pagina} de ${paginas}…` : 'Lendo a imagem…');
      const folha = await pdf.getPage(pagina);
      const normal = folha.getViewport({ scale: 1 });
      const viewport = folha.getViewport({ scale: LADO_IDEAL / Math.max(normal.width, normal.height) });
      const tela = document.createElement('canvas');
      tela.width = Math.round(viewport.width);
      tela.height = Math.round(viewport.height);
      await folha.render({ canvas: tela, viewport }).promise;
      const parte = await lerImagem(reconhecedor, prepararImagem(tela, tela.width, tela.height), pagina);
      lido.trechos.push(...parte.trechos);
      lido.codigos.push(...parte.codigos);
    }
  } finally {
    await reconhecedor.terminate();
  }
  return lido;
}

async function ehPdf(arquivo: Blob): Promise<boolean> {
  return arquivo.type === 'application/pdf' || (await arquivo.slice(0, 5).text()) === '%PDF-';
}

/**
 * Lê o arquivo e interpreta. Devolve null quando nada útil foi encontrado. No PDF, o texto digital vem primeiro;
 * se ele não tiver os dados (documento salvo como imagem dentro do PDF), as páginas são lidas como foto.
 */
export async function lerArquivoCom<T>(arquivo: Blob, interpretar: (lido: ArquivoLido) => T, temDados: (resultado: T) => boolean, avisar: Avisar = () => {}): Promise<T | null> {
  const aproveitar = (lido: ArquivoLido) => {
    const resultado = interpretar(lido);
    return temDados(resultado) ? resultado : null;
  };
  avisar('Abrindo o arquivo…');
  if (!(await ehPdf(arquivo))) return aproveitar(await lerFoto(arquivo, avisar));
  const aberto = await abrirPdf(arquivo);
  try {
    return aproveitar(await textoDoPdf(aberto)) ?? aproveitar(await imagensDoPdf(aberto, avisar));
  } finally {
    await aberto.fechar();
  }
}
