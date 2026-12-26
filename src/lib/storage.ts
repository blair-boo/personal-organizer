import { supabase } from './supabaseClient';

/** Normaliza texto pra usar em nome de arquivo: sem acento, minúsculo, espaços viram hífen. */
export function slugify(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extensaoDe(nomeArquivo: string): string {
  const partes = nomeArquivo.split('.');
  return partes.length > 1 ? partes[partes.length - 1].toLowerCase() : 'pdf';
}

export async function enviarArquivo(bucket: string, caminho: string, arquivo: File): Promise<void> {
  const { error } = await supabase.storage.from(bucket).upload(caminho, arquivo, { upsert: true });
  if (error) throw error;
}

export async function obterUrlAssinada(bucket: string, caminho: string, expiraEmSegundos = 3600): Promise<string> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(caminho, expiraEmSegundos);
  if (error) throw error;
  return data.signedUrl;
}

export async function removerArquivo(bucket: string, caminho: string): Promise<void> {
  const { error } = await supabase.storage.from(bucket).remove([caminho]);
  if (error) throw error;
}

export async function removerArquivos(bucket: string, caminhos: string[]): Promise<void> {
  if (caminhos.length === 0) return;
  const { error } = await supabase.storage.from(bucket).remove(caminhos);
  if (error) throw error;
}

/** Caminho de um documento de item (nota fiscal/manual/outro), seguindo a convenção {nome}_nf / _manual / _outros, com a hora no fim. */
export function caminhoDocumentoItem(itemId: string, nomeItem: string, tipo: 'nota_fiscal' | 'manual' | 'outro', arquivo: File): string {
  const slug = slugify(nomeItem);
  const ext = extensaoDe(arquivo.name);
  const sigla = tipo === 'nota_fiscal' ? 'nf' : tipo === 'manual' ? 'manual' : 'outros';
  // A hora no nome evita que a segunda nota do mesmo item apague a primeira.
  return `${itemId}/${slug}_${sigla}-${Date.now()}.${ext}`;
}

/** Caminho do arquivo de uma garantia (bucket itens-docs): {itemId}/garantias/{garantiaId}-{timestamp}.{ext}. */
export function caminhoGarantiaItem(itemId: string, garantiaId: string, arquivo: File): string {
  return `${itemId}/garantias/${garantiaId}-${Date.now()}.${extensaoDe(arquivo.name)}`;
}

/** Caminho de um anexo de projeto, seguindo a convenção projeto_{descricao do anexo}. */
export function caminhoAnexoProjeto(projetoId: string, descricaoAnexo: string, arquivo: File): string {
  const slug = slugify(descricaoAnexo) || 'anexo';
  const ext = extensaoDe(arquivo.name);
  return `${projetoId}/projeto_${slug}-${Date.now()}.${ext}`;
}

/** Caminho de um comprovante financeiro (fatura/extrato), seguindo a convenção fatura_/extrato_{sigla}_{banco}_{AA-MM}. */
export function caminhoComprovante(
  contaId: string,
  prefixo: string,
  banco: string,
  siglaCompetencia: string,
  arquivo: File
): string {
  const ext = extensaoDe(arquivo.name);
  return `${contaId}/${prefixo}_${slugify(banco)}_${siglaCompetencia}.${ext}`;
}

/** Caminho de um anexo de documento (bucket confidencial), seguindo a convenção {subpasta}/{documentoId}/{slug}-{timestamp}.{ext}. */
export function caminhoAnexoDocumento(subpasta: string, documentoId: string, nomeAnexo: string, arquivo: File): string {
  const slug = slugify(nomeAnexo) || 'anexo';
  const ext = extensaoDe(arquivo.name);
  return `${subpasta}/${documentoId}/${slug}-${Date.now()}.${ext}`;
}

/** Caminho do arquivo de um visto (bucket confidencial): documentos-vistos/{pessoaId}/{vistoId}-{timestamp}.{ext}. A permissão no banco sai do {pessoaId}. */
export function caminhoAnexoVisto(pessoaId: string, vistoId: string, arquivo: File): string {
  return `documentos-vistos/${pessoaId}/${vistoId}-${Date.now()}.${extensaoDe(arquivo.name)}`;
}

/** Caminho do arquivo de um exame de gato (bucket confidencial), seguindo a convenção gatos/{gatoId}/exames/{slug}-{timestamp}.{ext}. */
export function caminhoExameGato(gatoId: string, nomeExame: string, arquivo: File): string {
  const slug = slugify(nomeExame) || 'exame';
  const ext = extensaoDe(arquivo.name);
  return `gatos/${gatoId}/exames/${slug}-${Date.now()}.${ext}`;
}

/** Caminho da foto de um gato (bucket confidencial): gatos/{gatoId}/foto-{timestamp}.{ext}. */
export function caminhoFotoGato(gatoId: string, arquivo: File): string {
  return `gatos/${gatoId}/foto-${Date.now()}.${extensaoDe(arquivo.name)}`;
}

/** Caminho de um anexo da caixa inteira (bucket confidencial): storage/caixas/{caixaId}/{slug}-{timestamp}.{ext}. */
export function caminhoAnexoCaixaStorage(caixaId: string, nomeAnexo: string, arquivo: File): string {
  const slug = slugify(nomeAnexo) || 'anexo';
  return `storage/caixas/${caixaId}/${slug}-${Date.now()}.${extensaoDe(arquivo.name)}`;
}

/** Caminho de um anexo de item de caixa (bucket confidencial), seguindo a convenção storage/{itemId}/{slug}-{timestamp}.{ext}. */
export function caminhoAnexoStorage(itemId: string, nomeAnexo: string, arquivo: File): string {
  const slug = slugify(nomeAnexo) || 'anexo';
  const ext = extensaoDe(arquivo.name);
  return `storage/${itemId}/${slug}-${Date.now()}.${ext}`;
}

/** Caminho de um ícone no bucket `icones` (pasta '' = raiz; cada pasta do bucket é uma divisão da galeria). */
export function caminhoIcone(pasta: string, nomeArquivo: string): string {
  return pasta ? `${pasta}/${nomeArquivo}` : nomeArquivo;
}
