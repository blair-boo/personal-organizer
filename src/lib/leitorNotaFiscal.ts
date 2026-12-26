import { formatarMoeda } from './datas';
import { acharRotulos, montarLinhas, nomeProprio, textoCorrido, valorDe, type ArquivoLido, type Linha, type Rotulos } from './leitorTexto';
import { chaveDeAcessoValida, cnpjsNoTexto, cnpjValido, dataNoTexto, datasNoTexto, formatarCnpj, semAcento, valoresNoTexto } from './leitorValidacao';

/**
 * Lê nota fiscal: DANFE (nota de loja), cupom (NFC-e) e, no básico, nota de serviço. Nunca devolve dados de
 * quem comprou (nome, CPF, endereço, telefone).
 */

export interface ProdutoDaNota {
  /** Como está na nota. */
  descricao: string;
  nome: string;
  marca: string | null;
  modelo: string | null;
  quantidade: number | null;
  valor: number | null;
}

export interface NotaFiscalLida {
  chave: string | null;
  emissao: string | null;
  valorTotal: number | null;
  frete: number | null;
  loja: string | null;
  cnpjLoja: string | null;
  produtos: ProdutoDaNota[];
}

const ROTULOS: Rotulos = {
  emissao: ['Data da emissão', 'Data de emissão', 'Data emissão', 'Dt. emissão', 'Emissão', 'Emitida em', 'Data e hora da emissão', 'Data e hora de emissão', 'Data/hora emissão'],
  total: ['Valor total da nota', 'Valor total da NF', 'Valor total da NF-e', 'V. total da nota', 'Vl. total da nota', 'Valor a pagar', 'Valor total do serviço', 'Valor total dos serviços', 'Valor líquido da nota', 'Valor total R$', 'Total R$', 'Valor líquido da NFS-e', 'Total da nota'],
  frete: ['Valor do frete', 'Vl. frete', 'V. frete', 'Frete R$', 'Valor frete'],
  prestador: ['Prestador de serviços', 'Prestador do serviço', 'Emitente da NFS-e'],
  // Só para marcar onde acaba a coluna do campo ao lado.
  saida: ['Data de saída/entrada', 'Data da saída/entrada', 'Data de saída', 'Data da saída', 'Data saída/entrada', 'Hora de saída', 'Hora da saída'],
  outros: ['Valor do seguro', 'Desconto', 'Valor do desconto', 'Outras despesas', 'Outras despesas acessórias', 'Valor do IPI', 'Valor total do IPI', 'Valor do ICMS', 'Valor do ICMS ST', 'Valor do ICMS subst.', 'Base cálculo ICMS', 'Base de cálculo do ICMS',
    'Base cálculo ICMS ST', 'Valor total produtos', 'Valor total dos produtos', 'V. total produtos', 'Frete por conta', 'CNPJ / CPF', 'CNPJ/CPF', 'CEP', 'UF', 'Inscrição estadual', 'Protocolo de autorização', 'Valor do PIS', 'Valor da COFINS', 'V. ICMS UF dest.', 'V. tot. trib.'],
};

const MARCAS = [
  'Acer', 'Amvox', 'Apple', 'Arno', 'Asus', 'Atlas', 'Bertazzoni', 'Black+Decker', 'Black & Decker', 'Bosch', 'Brastemp', 'Brinox', 'Britânia', 'Cadence', 'Canon', 'Carrier', 'Consul', 'Continental', 'Cuisinart', 'Daikin', 'Dako', 'Deca', 'Dell',
  'DeWalt', 'Docol', 'Dolce Gusto', 'Dyson', 'Elettromec', 'Electrolux', 'Elgin', 'Epson', 'Esmaltec', 'Fischer', 'Franke', 'Fujitsu', 'Gree', 'Hisense', 'Hitachi', 'HP', 'Intelbras', 'iRobot', 'JBL', 'Karcher', 'Kärcher', 'KitchenAid', 'Komeco', 'Lenovo', 'LG', 'Logitech',
  'Lorenzetti', 'Makita', 'Midea', 'Mondial', 'Motorola', 'Mueller', 'Multilaser', 'Nespresso', 'Nintendo', 'Oster', 'Oxford', 'Panasonic', 'Philco', 'Philips', 'Positivo', 'Rheem', 'Rinnai', 'Roca', 'Samsung', 'Sony', 'Springer', 'Stanley', 'Suggar', 'Taschibra', 'TCL', 'Tigre',
  'Tok&Stok', 'TP-Link', 'Tramontina', 'Vonder', 'Walita', 'WAP', 'Whirlpool', 'Xiaomi',
];
const CHAVES_DAS_MARCAS = MARCAS.map((marca) => ({ marca, padrao: new RegExp(`(^|[^A-Z0-9])${semAcento(marca).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[^A-Z0-9]|$)`) }));

/** Medida, tensão ou capacidade: tem letra e número, mas não é modelo. */
const MEDIDA = /^\d+([.,]\d+)?(V|W|KW|HZ|BTU|BTUS|BTU\/H|KG|G|L|LT|LTS|ML|M|CM|MM|M2|M3|POL|P|GB|TB|MB|K|HP|CV|A|AMP|AMB|UN|PC|PCS|PÇS|X|EM1|EM|BAR|PSI|DB|MP)$|^\d+X\d+|^\d+([/X-]\d+)+(V|CM|MM|M)?$|^(R|A)\d{2,3}[A-Z]?$/;


function modeloDaDescricao(descricao: string): string | null {
  const candidatos = descricao
    .split(/[\s,;()]+/)
    .map((p) => p.replace(/^[-–.:]+|[-–.:]+$/g, ''))
    .filter((p) => p.length >= 4 && /[A-Z]/i.test(p) && /\d/.test(p) && /^[A-Z0-9./-]+$/i.test(p) && !MEDIDA.test(semAcento(p)));
  // Cor, tensão e medida vêm depois; o modelo costuma ser o código mais comprido.
  return candidatos.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** "REFRIG CONSUL CRM44 220V" fica "Refrig Consul CRM44 220V": siglas e códigos continuam em maiúsculas. */
function nomeDoProduto(descricao: string): string {
  const [parte] = descricao.split(/ [-–] /);
  const base = parte.trim().length >= 4 ? parte.trim() : descricao;
  if (/[a-zà-ú]/.test(base)) return base;
  return base
    .split(' ')
    .map((p) => (p.length >= 4 && /^\p{L}+$/u.test(p) && /[AEIOUÁÉÍÓÚÂÊÔÃÕ]/.test(p) ? nomeProprio(p) : p))
    .join(' ');
}

export function lerDescricaoDoProduto(descricao: string): Pick<ProdutoDaNota, 'descricao' | 'nome' | 'marca' | 'modelo'> {
  const limpa = descricao.replace(/\s+/g, ' ').replace(/(\s+[-–])+\s*$/, '').trim();
  const comparar = semAcento(limpa);
  const marca = CHAVES_DAS_MARCAS.find((m) => m.padrao.test(comparar))?.marca ?? null;
  return { descricao: limpa, nome: nomeDoProduto(limpa), marca, modelo: modeloDaDescricao(limpa) };
}

const numeroBr = (texto: string) => Number(texto.replace(/\./g, '').replace(',', '.'));
const NUMERO = /^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/;

/** Quantidade, valor unitário e total de uma linha: só vale se a conta fechar. */
function contaDaLinha(palavras: string[]): { quantidade: number; valor: number } | null {
  const numeros = palavras.map((p) => p.replace(/^R\$/, '')).filter((p) => NUMERO.test(p)).map((p) => ({ valor: numeroBr(p), centavos: /,\d{2,}$/.test(p) }));
  for (let i = 0; i + 2 < numeros.length; i++) {
    const [q, unitario, total] = numeros.slice(i, i + 3);
    if (q.valor > 0 && unitario.centavos && total.centavos && total.valor > 0 && Math.abs(q.valor * unitario.valor - total.valor) <= 0.02 + q.valor * 0.005) {
      return { quantidade: q.valor, valor: Math.round(total.valor * 100) / 100 };
    }
  }
  return null;
}

const FIM_DA_TABELA = /CALCULO DO ISS|DADOS ADICIONAIS|INFORMACOES COMPLEMENTARES|RESERVADO AO FISCO|CALCULO DO IMPOSTO/;
const NCM = /^\d{4}\.?\d{2}\.?\d{2}$/;

/** Tabela de produtos do DANFE, pela posição da coluna "Descrição". A descrição pode ocupar várias linhas. */
function produtosDaTabela(linhas: Linha[]): ProdutoDaNota[] {
  const produtos: { descricao: string[]; conta: ReturnType<typeof contaDaLinha> }[] = [];
  // `codigo`: até onde vai o título da coluna do código. O texto da descrição pode começar antes do título dela.
  let coluna: { de: number; ate: number; codigo: number } | null = null;
  for (const linha of linhas) {
    const inicio = linha.palavras.findIndex((p) => p.chave.startsWith('DESCRI'));
    if (inicio >= 0 && /NCM|UNIT|QTD|QUANT/.test(semAcento(linha.texto))) {
      // A coluna termina onde começa o primeiro título depois de um espaço grande.
      const seguinte = linha.palavras.find((p, i) => i > inicio && (/^(NCM|CST|QTD|QUANT|UN$|UNID|CFOP)/.test(p.chave) || p.x - linha.palavras[i - 1].fim > linha.altura * 1.5));
      coluna = { de: linha.palavras[inicio].x, ate: seguinte?.x ?? Infinity, codigo: linha.palavras[inicio - 1]?.fim ?? -Infinity };
      continue;
    }
    if (!coluna) continue;
    if (FIM_DA_TABELA.test(semAcento(linha.texto))) {
      coluna = null;
      continue;
    }
    const { de, ate, codigo } = coluna;
    const [primeira] = linha.palavras;
    const comecaPeloCodigo = primeira.x < codigo && /\d/.test(primeira.texto);
    const antesDaColuna = linha.palavras.filter((p) => (p.x + p.fim) / 2 < ate && !NCM.test(p.texto));
    const naDescricao = comecaPeloCodigo ? antesDaColuna.slice(1) : antesDaColuna.filter((p) => p.x >= de - linha.altura * 0.8);
    // O produto mostra onde a coluna começa de verdade; as linhas seguintes da descrição usam essa medida.
    if (comecaPeloCodigo && naDescricao.length > 0) coluna.de = naDescricao[0].x;
    const texto = naDescricao.map((p) => p.texto).join(' ');
    const resto = linha.palavras.filter((p) => !naDescricao.includes(p)).map((p) => p.texto);
    const conta = contaDaLinha(resto.filter((t) => !NCM.test(t)));
    if (texto && (resto.some((t) => NCM.test(t)) || conta)) produtos.push({ descricao: [texto], conta });
    else if (texto && produtos.length > 0) produtos[produtos.length - 1].descricao.push(texto);
  }
  return produtos.map((p) => ({ ...lerDescricaoDoProduto(p.descricao.join(' ')), quantidade: p.conta?.quantidade ?? null, valor: p.conta?.valor ?? null }));
}

const QUANTIDADE_DO_CUPOM = /(?:QTDE?\.?:? ?)?(?<![\d,.])(\d+(?:,\d+)?) ?(?:UN|UND|UNID|PC|PCS|PÇ|CX|KG|JG|KIT|CJ|PAR|M|M2|LT)\b.*$/i;
/** Número do item (3 dígitos) e código do produto, que a foto às vezes lê errado ou nem lê. */
const ITEM_DO_CUPOM = /^#?(?:\d{3} +(?:\d{2}[\dA-Z?]{5,14} +)?|(?:\d{1,2} +)?\d{3,14} +)(?=.*\p{L}{3})(.+)$/u;

/** Itens do cupom: "001 7890000000000 LIQUIDIFICADOR X 1 UN X 199,90 199,90", em uma a três linhas. */
function produtosDoCupom(linhas: Linha[]): ProdutoDaNota[] {
  const produtos: ProdutoDaNota[] = [];
  for (let i = 0; i < linhas.length; i++) {
    const item = ITEM_DO_CUPOM.exec(linhas[i].texto);
    if (!item) continue;
    let descricao = item[1];
    for (let j = i; j <= i + 2 && j < linhas.length; j++) {
      const linha = j === i ? descricao : linhas[j].texto;
      if (j > i && ITEM_DO_CUPOM.test(linha)) break;
      const quantidade = QUANTIDADE_DO_CUPOM.exec(linha);
      const conta = contaDaLinha((quantidade?.[0] ?? linha).replace(/R\$/g, ' ').replace(/, (?=\d{2}\b)/g, ',').split(/[\sxX:]+/));
      if (conta) {
        const antes = quantidade ? linha.slice(0, quantidade.index).trim() : '';
        descricao = j === i ? antes : `${descricao} ${antes}`;
        if (descricao.trim()) produtos.push({ ...lerDescricaoDoProduto(descricao), ...conta });
        i = j;
        break;
      }
      if (j > i) descricao += ` ${linha}`;
    }
  }
  return produtos;
}

/** Chave de acesso: do QR Code, do código de barras ou do texto (com pontos e espaços). */
function acharChave(texto: string, codigos: string[]): string | null {
  for (const fonte of [...codigos, texto]) {
    for (const m of fonte.toUpperCase().matchAll(/(?<![\dA-Z])\d{4}(?:[\s.-]?[\dA-Z]{4}){10}(?![\dA-Z])|(?<!\d)\d{6}[\dA-Z]{12}\d{26}(?!\d)/g)) {
      const chave = m[0].replace(/[^\dA-Z]/g, '');
      if (chaveDeAcessoValida(chave)) return chave;
    }
  }
  return null;
}

const EMPRESA = /\b(LTDA|S\.?\/?A\.?|EIRELI|ME|EPP|COMERCIO|LOJAS?|INDUSTRIA|MAGAZINE|SERVICOS)\b/;

function acharLoja(linhas: Linha[], texto: string, cnpj: string | null): string | null {
  const recibo = /RECEBEMOS DE\s+(.+?),?\s+OS\s+(?:PRODUTOS|SERVI)/i.exec(texto.replace(/\n/g, ' '));
  if (recibo) return recibo[1].trim();
  if (!cnpj) return null;
  const naLinha = linhas.findIndex((l) => cnpjsNoTexto(l.texto).includes(cnpj));
  for (const linha of [linhas[naLinha], linhas[naLinha - 1], linhas[naLinha - 2], linhas[naLinha + 1]]) {
    const nome = linha?.texto.replace(/CNPJ.*$/i, '').replace(/[\d./-]{14,}/g, '').trim();
    if (nome && EMPRESA.test(semAcento(nome))) return nome;
  }
  return null;
}

/** Sem achar o rótulo da emissão, a data só vale se for a única do mês da chave na folha. */
function unicaDataDoMes(texto: string, mes: string | null): string | null {
  if (!mes) return null;
  const datas = new Set(datasNoTexto(texto).filter((d) => d.startsWith(mes)));
  return datas.size === 1 ? [...datas][0] : null;
}

export function lerNotaFiscal({ trechos, codigos }: ArquivoLido): NotaFiscalLida {
  const linhas = montarLinhas(trechos);
  const texto = textoCorrido(linhas);
  const rotulado = acharRotulos(linhas, ROTULOS);
  const chave = acharChave(texto, codigos);
  const cnpjDaChave = chave && cnpjValido(chave.slice(6, 20)) ? chave.slice(6, 20) : null;
  // Sem a chave, o primeiro CNPJ da folha é o de quem emitiu.
  const cnpjLoja = cnpjDaChave ?? cnpjsNoTexto(texto)[0] ?? null;

  // O mês da chave confere a data: uma leitura errada da data não passa.
  const mesDaChave = chave ? `20${chave.slice(2, 4)}-${chave.slice(4, 6)}` : null;
  const confere = (data: string | null) => (data && (!mesDaChave || data.startsWith(mesDaChave)) ? data : null);
  const emissao = valorDe(rotulado, 'emissao', (t) => confere(dataNoTexto(t))) ?? unicaDataDoMes(texto, mesDaChave);

  const daTabela = produtosDaTabela(linhas);
  const produtos = daTabela.length > 0 ? daTabela : produtosDoCupom(linhas);
  const ultimoValor = (t: string) => valoresNoTexto(t).at(-1) ?? null;
  const primeiroValor = (t: string) => valoresNoTexto(t)[0] ?? null;
  return {
    chave,
    emissao,
    valorTotal: valorDe(rotulado, 'total', (t) => ultimoValor(t) || null),
    frete: valorDe(rotulado, 'frete', primeiroValor) || null,
    loja: acharLoja(linhas, texto, cnpjLoja),
    cnpjLoja,
    produtos,
  };
}

/** O que a pessoa vai conseguir aproveitar? Sem nada disso, a leitura falhou. */
export function notaTemDados(nota: NotaFiscalLida): boolean {
  return nota.produtos.length > 0 || !!nota.chave || (!!nota.emissao && nota.valorTotal !== null);
}

export interface CamposDoItem {
  nome: string;
  marca: string | null;
  modelo: string | null;
  data_compra: string | null;
  valor: number | null;
  observacoes: string | null;
}

function observacoesDaNota(nota: NotaFiscalLida, extras: string[]): string | null {
  const loja = nota.loja ?? '';
  const linhas = [
    loja || nota.cnpjLoja ? `Loja: ${loja}${nota.cnpjLoja ? `${loja ? ' (' : ''}CNPJ ${formatarCnpj(nota.cnpjLoja)}${loja ? ')' : ''}` : ''}` : '',
    nota.chave ? `Chave da nota: ${nota.chave}` : '',
    ...extras,
  ].filter(Boolean);
  return linhas.join('\n') || null;
}

const somar = (valores: (number | null)[]) => (valores.some((v) => v === null) ? null : Math.round(valores.reduce<number>((soma, v) => soma + (v ?? 0), 0) * 100) / 100);

/** Tudo num item só, com o frete no valor. */
export function itemUnicoDaNota(nota: NotaFiscalLida, escolhidos: ProdutoDaNota[] = nota.produtos): CamposDoItem {
  const [principal] = escolhidos;
  const todos = escolhidos.length === nota.produtos.length;
  const soma = somar(escolhidos.map((p) => p.valor));
  const valor = todos && nota.valorTotal !== null ? nota.valorTotal : soma === null || escolhidos.length === 0 ? null : somar([soma, nota.frete]);
  const comum = (campo: 'marca' | 'modelo') => (escolhidos.every((p) => p[campo] === principal?.[campo]) ? (principal?.[campo] ?? null) : null);
  return {
    nome: principal?.nome ?? '',
    marca: comum('marca'),
    modelo: comum('modelo'),
    data_compra: nota.emissao,
    valor,
    observacoes: observacoesDaNota(nota, [
      nota.frete && valor !== null ? `Frete de ${formatarMoeda(nota.frete).replace(/\u00a0/g, ' ')} incluído no valor.` : '',
      ...(escolhidos.length > 1 ? ['Produtos:', ...escolhidos.map((p) => `- ${p.descricao}`)] : []),
    ]),
  };
}

/** Um item para cada produto, com o valor de cada um (o frete não é dividido). */
export function itensDaNota(nota: NotaFiscalLida, escolhidos: ProdutoDaNota[]): CamposDoItem[] {
  return escolhidos.map((p) => ({ nome: p.nome, marca: p.marca, modelo: p.modelo, data_compra: nota.emissao, valor: p.valor, observacoes: observacoesDaNota(nota, []) }));
}
