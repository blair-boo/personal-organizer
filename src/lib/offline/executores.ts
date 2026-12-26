import { supabase } from '../supabaseClient';
import { chamarGerenciarUsuarios } from '../gerenciarUsuarios';
import { enviarArquivo, removerArquivos } from '../storage';
import { resumoDoHistorico } from '../historicoTarefa';
import type { HistoricoTarefa } from '../../types';
import type { OperacaoPendente } from './fila';
import type {
  AtualizarExecucaoDados,
  AtualizarLinhaDados,
  DefinirAdiamentoDados,
  DefinirClassificacoesDados,
  DefinirFotoDados,
  DefinirPessoasExecucaoDados,
  EdicaoStorageDados,
  ExcluirAnexoDados,
  ExcluirArquivosDados,
  ExcluirExecucaoDados,
  ExcluirLinhasDados,
  IncluirAnexoDados,
  InserirExecucaoDados,
  InserirLinhaDados,
  SubstituirConjuntoDados,
  CriarDocumentoCompletoDados,
  CriarPessoaDados,
  ExcluirGatoDados,
  SalvarCaixaDados,
} from './operacoes';

/**
 * As gravações no servidor de cada tipo de alteração. Servem tanto ao caminho
 * com internet (a alteração roda na hora) quanto ao envio da fila. Por isso
 * precisam aguentar rodar de novo se o envio caiu no meio: usam upsert e
 * exclusões que não reclamam de linha que já não existe.
 */

export const BUCKET_STORAGE = 'confidencial';

/** Apaga do bucket os arquivos dos anexos dessas caixas (as linhas saem junto com a caixa, por cascade). */
async function removerArquivosDasCaixas(caixaIds: string[]): Promise<void> {
  if (caixaIds.length === 0) return;
  const { data, error } = await supabase.from('storage_caixa_anexos').select('arquivo_url').in('storage_id', caixaIds);
  if (error) throw error;
  await removerArquivos(BUCKET_STORAGE, (data as { arquivo_url: string }[]).map((a) => a.arquivo_url));
}

/** Apaga do bucket os arquivos de todos os anexos desses itens (as linhas saem junto com o item, por cascade). */
async function removerArquivosDosItens(itemIds: string[]): Promise<void> {
  if (itemIds.length === 0) return;
  const { data, error } = await supabase.from('storage_anexos').select('arquivo_url').in('item_id', itemIds);
  if (error) throw error;
  await removerArquivos(BUCKET_STORAGE, (data as { arquivo_url: string }[]).map((a) => a.arquivo_url));
}

/**
 * Salva a caixa inteira de uma vez: a caixa (com o id já gerado no aparelho,
 * pra bater com os arquivos enviados durante a criação), os itens, as
 * observações e os anexos. Foto tirada sem internet sobe antes de entrar no banco.
 */
export async function executarSalvarCaixa({ id, numero, nome, tag_id, novo, ordemNova, itens, itensRemovidos, anexosCaixaNovos = [], anexosCaixaRemovidos = [] }: SalvarCaixaDados): Promise<void> {
  const tag = tag_id !== undefined ? { tag_id } : {};
  if (novo) {
    const { error } = await supabase.from('storage').upsert({ id, ...(numero !== undefined ? { numero } : {}), nome, ordem: ordemNova, ...tag });
    if (error) throw error;
  } else {
    const { error } = await supabase.from('storage').update({ nome, ...tag }).eq('id', id);
    if (error) throw error;
  }

  // Anexos da caixa inteira: os removidos saem do banco e do bucket, os novos sobem e entram.
  if (anexosCaixaRemovidos.length > 0) {
    const { error } = await supabase.from('storage_caixa_anexos').delete().in('id', anexosCaixaRemovidos.map((a) => a.id));
    if (error) throw error;
    await removerArquivos(BUCKET_STORAGE, anexosCaixaRemovidos.map((a) => a.arquivo_url));
  }
  for (const anexo of anexosCaixaNovos) {
    if (!anexo.arquivoLocal) continue;
    const arquivo = anexo.arquivoLocal instanceof File ? anexo.arquivoLocal : new File([anexo.arquivoLocal], anexo.nome_arquivo, { type: anexo.arquivoLocal.type });
    await enviarArquivo(BUCKET_STORAGE, anexo.arquivo_url, arquivo);
  }
  if (anexosCaixaNovos.length > 0) {
    const { error } = await supabase
      .from('storage_caixa_anexos')
      .upsert(anexosCaixaNovos.map((a) => ({ id: a.id, storage_id: id, nome: a.nome, arquivo_url: a.arquivo_url, nome_arquivo: a.nome_arquivo })));
    if (error) throw error;
  }

  if (itensRemovidos.length > 0) {
    await removerArquivosDosItens(itensRemovidos);
    const { error } = await supabase.from('storage_itens').delete().in('id', itensRemovidos);
    if (error) throw error;
  }

  if (itens.length === 0) return;
  const linhasItens = itens.map((item, indice) => ({
    id: item.id,
    storage_id: id,
    nome: item.nome,
    quantidade: item.quantidade,
    tag_id: item.tag_id,
    ordem: indice + 1,
  }));
  const { error: erroItens } = await supabase.from('storage_itens').upsert(linhasItens);
  if (erroItens) throw erroItens;

  // Observações: substitui o conjunto de cada item.
  const { error: erroLimparObs } = await supabase.from('storage_obs').delete().in('item_id', itens.map((i) => i.id));
  if (erroLimparObs) throw erroLimparObs;
  const linhasObs = itens.flatMap((item) => item.obs.map((texto, indice) => ({ item_id: item.id, texto, ordem: indice + 1 })));
  if (linhasObs.length > 0) {
    const { error } = await supabase.from('storage_obs').insert(linhasObs);
    if (error) throw error;
  }

  // Anexos: os removidos saem do banco e do bucket, os novos sobem e entram.
  const removidos = itens.flatMap((item) => item.anexosRemovidos);
  if (removidos.length > 0) {
    const { error } = await supabase.from('storage_anexos').delete().in('id', removidos.map((a) => a.id));
    if (error) throw error;
    await removerArquivos(BUCKET_STORAGE, removidos.map((a) => a.arquivo_url));
  }
  const novosAnexos = itens.flatMap((item) => item.anexosNovos.map((anexo) => ({ item, anexo })));
  for (const { anexo } of novosAnexos) {
    if (!anexo.arquivoLocal) continue;
    const arquivo = anexo.arquivoLocal instanceof File ? anexo.arquivoLocal : new File([anexo.arquivoLocal], anexo.nome_arquivo, { type: anexo.arquivoLocal.type });
    await enviarArquivo(BUCKET_STORAGE, anexo.arquivo_url, arquivo);
  }
  if (novosAnexos.length > 0) {
    const { error } = await supabase
      .from('storage_anexos')
      .upsert(novosAnexos.map(({ item, anexo }) => ({ id: anexo.id, item_id: item.id, nome: anexo.nome, arquivo_url: anexo.arquivo_url, nome_arquivo: anexo.nome_arquivo })));
    if (error) throw error;
  }
}

/** Aplica de uma vez o que ficou pendente no modo de edição: ordem, mudança de caixa, nomes e exclusões. */
export async function executarEdicaoStorage({ caixas, itens, renomeacoes, caixasExcluidas, itensExcluidos, tagsItens = [] }: EdicaoStorageDados): Promise<void> {
  const excluir = new Set(caixasExcluidas);
  const exclusaoItens = new Set(itensExcluidos);

  // Primeiro o que é movido, pra um item nunca ser apagado junto com a caixa de onde saiu.
  for (const { id, storage_id, ordem } of itens) {
    if (exclusaoItens.has(id)) continue;
    const { error } = await supabase.from('storage_itens').update({ storage_id, ordem }).eq('id', id);
    if (error) throw error;
  }
  for (const { id, tag_id } of tagsItens) {
    if (exclusaoItens.has(id)) continue;
    const { error } = await supabase.from('storage_itens').update({ tag_id }).eq('id', id);
    if (error) throw error;
  }
  for (const { id, nome } of renomeacoes) {
    if (excluir.has(id)) continue;
    const { error } = await supabase.from('storage').update({ nome }).eq('id', id);
    if (error) throw error;
  }
  for (const { id, ordem } of caixas) {
    if (excluir.has(id)) continue;
    const { error } = await supabase.from('storage').update({ ordem }).eq('id', id);
    if (error) throw error;
  }

  if (itensExcluidos.length > 0) {
    await removerArquivosDosItens(itensExcluidos);
    const { error } = await supabase.from('storage_itens').delete().in('id', itensExcluidos);
    if (error) throw error;
  }
  if (caixasExcluidas.length > 0) {
    const { data, error: erroItens } = await supabase.from('storage_itens').select('id').in('storage_id', caixasExcluidas);
    if (erroItens) throw erroItens;
    await removerArquivosDosItens((data as { id: string }[]).map((i) => i.id));
    await removerArquivosDasCaixas(caixasExcluidas);
    const { error } = await supabase.from('storage').delete().in('id', caixasExcluidas);
    if (error) throw error;
  }
}

export async function entradasDaTarefa(tarefaId: string): Promise<HistoricoTarefa[]> {
  const { data, error } = await supabase.from('tarefas_manutencao_historico').select('*').eq('tarefa_id', tarefaId);
  if (error) throw error;
  return data as HistoricoTarefa[];
}

/** Recalcula, a partir do histórico, a última execução e a data-base da próxima, e grava na tarefa. */
async function recalcularTarefa(tarefaId: string, encerrarAdiamentoSeFeitaEm?: string): Promise<void> {
  const resumo = resumoDoHistorico(await entradasDaTarefa(tarefaId));
  // Fazer a tarefa (como execução mais recente) encerra o adiamento.
  const encerra = encerrarAdiamentoSeFeitaEm !== undefined && resumo.ultima_execucao === encerrarAdiamentoSeFeitaEm;
  const { error } = await supabase.from('tarefas_manutencao').update(encerra ? { ...resumo, adiada_ate: null } : resumo).eq('id', tarefaId);
  if (error) throw error;
}

/** Adia a tarefa para uma data (ou cancela o adiamento com null). */
export async function executarDefinirAdiamento({ id, tarefaId, adiadaAte, tipo, dataAnterior, pessoaId, observacao }: DefinirAdiamentoDados): Promise<void> {
  const { error } = await supabase.from('tarefas_manutencao').update({ adiada_ate: adiadaAte }).eq('id', tarefaId);
  if (error) throw error;
  // upsert pelo id: reenviar a fila não duplica o registro.
  const { error: erroRegistro } = await supabase
    .from('tarefas_adiamentos')
    .upsert({ id, tarefa_id: tarefaId, tipo, data_anterior: dataAnterior, adiada_para: adiadaAte, pessoa_id: pessoaId, observacao });
  if (erroRegistro) throw erroRegistro;
}

/** Troca quem fez uma execução (o conjunto inteiro, como nas observações). */
export async function executarDefinirPessoasExecucao({ historicoId, pessoaIds }: DefinirPessoasExecucaoDados): Promise<void> {
  const { error: erroLimpar } = await supabase.from('tarefas_historico_pessoas').delete().eq('historico_id', historicoId);
  if (erroLimpar) throw erroLimpar;
  if (pessoaIds.length === 0) return;
  const { error } = await supabase.from('tarefas_historico_pessoas').insert(pessoaIds.map((pessoa_id) => ({ historico_id: historicoId, pessoa_id })));
  if (error) throw error;
}

export async function executarInserirExecucao({ id, tarefaId, dataExecucao, dataPrevista, base, pessoaIds }: InserirExecucaoDados): Promise<void> {
  const { error } = await supabase
    .from('tarefas_manutencao_historico')
    .upsert({ id, tarefa_id: tarefaId, data_execucao: dataExecucao, data_prevista: dataPrevista, base_proxima: base });
  if (error) throw error;
  await executarDefinirPessoasExecucao({ historicoId: id, pessoaIds });
  await recalcularTarefa(tarefaId, dataExecucao);
}

export async function executarAtualizarExecucao({ id, tarefaId, dataExecucao, base }: AtualizarExecucaoDados): Promise<void> {
  const mudancas: Record<string, string> = {};
  if (dataExecucao) mudancas.data_execucao = dataExecucao;
  if (base) mudancas.base_proxima = base;
  const { error } = await supabase.from('tarefas_manutencao_historico').update(mudancas).eq('id', id);
  if (error) throw error;
  await recalcularTarefa(tarefaId);
}

export async function executarExcluirExecucao({ id, tarefaId }: ExcluirExecucaoDados): Promise<void> {
  const { error } = await supabase.from('tarefas_manutencao_historico').delete().eq('id', id);
  if (error) throw error;
  await recalcularTarefa(tarefaId);
}

// --- Linhas genéricas ------------------------------------------------------------------

export async function executarInserirLinha({ tabela, linha }: InserirLinhaDados): Promise<void> {
  const { error } = await supabase.from(tabela).upsert(linha);
  if (error) throw error;
}

export async function executarAtualizarLinha({ tabela, id, mudancas }: AtualizarLinhaDados): Promise<void> {
  const { error } = await supabase.from(tabela).update(mudancas).eq('id', id);
  if (error) throw error;
}

/** Apaga do bucket os arquivos dos anexos desses documentos (as linhas saem junto com o documento, por cascade). */
async function removerArquivosDosDocumentos(documentoIds: string[]): Promise<void> {
  if (documentoIds.length === 0) return;
  const { data, error } = await supabase.from('documentos_anexos').select('arquivo_url').in('documento_id', documentoIds);
  if (error) throw error;
  await removerArquivos(BUCKET_STORAGE, (data as { arquivo_url: string }[]).map((a) => a.arquivo_url));
}

/** Arquivos dos documentos e vistos das pessoas. Os documentos em comum ficam: não têm pessoa_id. */
async function removerArquivosDasPessoas(pessoaIds: string[]): Promise<void> {
  const { data: documentos, error } = await supabase.from('documentos').select('id').in('pessoa_id', pessoaIds);
  if (error) throw error;
  await removerArquivosDosDocumentos((documentos as { id: string }[]).map((d) => d.id));
  const { data: vistos, error: erroVistos } = await supabase.from('documentos_vistos').select('arquivo_url').in('pessoa_id', pessoaIds);
  if (erroVistos) throw erroVistos;
  await removerArquivos(BUCKET_STORAGE, (vistos as { arquivo_url: string | null }[]).flatMap((v) => (v.arquivo_url ? [v.arquivo_url] : [])));
}

/**
 * Os documentos de quem tem login só a própria pessoa enxerga: a exclusão dela (só do admin) roda na edge
 * function, que apaga os arquivos e a pessoa. Quem não tem login sai por aqui mesmo.
 */
async function excluirPessoas(ids: string[]): Promise<void> {
  const { data, error } = await supabase.from('documentos_pessoas').select('id, usuario_id').in('id', ids);
  if (error) throw error;
  const comLogin = (data as { id: string; usuario_id: string | null }[]).filter((p) => p.usuario_id).map((p) => p.id);
  for (const pessoaId of comLogin) await chamarGerenciarUsuarios({ acao: 'excluir_pessoa', pessoaId });
  const semLogin = ids.filter((id) => !comLogin.includes(id));
  if (semLogin.length === 0) return;
  await removerArquivosDasPessoas(semLogin);
  const { error: erroExcluir } = await supabase.from('documentos_pessoas').delete().in('id', semLogin);
  if (erroExcluir) throw erroExcluir;
}

export async function executarExcluirLinhas({ tabela, ids }: ExcluirLinhasDados): Promise<void> {
  if (ids.length === 0) return;
  // Os arquivos saem antes das linhas: a permissão de apagar no bucket depende de o documento existir.
  if (tabela === 'documentos') await removerArquivosDosDocumentos(ids);
  if (tabela === 'documentos_pessoas') return excluirPessoas(ids);
  const { error } = await supabase.from(tabela).delete().in('id', ids);
  if (error) throw error;
}

function comoArquivo(blob: Blob, nome: string): File {
  return blob instanceof File ? blob : new File([blob], nome, { type: blob.type });
}

/** Sobe o arquivo (se veio no pedido) e grava a linha do anexo. */
export async function executarIncluirAnexo({ tabela, linha, bucket, arquivoLocal, nomeArquivo }: IncluirAnexoDados): Promise<void> {
  if (arquivoLocal) await enviarArquivo(bucket, String(linha.arquivo_url), comoArquivo(arquivoLocal, nomeArquivo));
  const { error } = await supabase.from(tabela).upsert(linha);
  if (error) throw error;
}

export async function executarExcluirAnexo({ tabela, id, bucket, caminho }: ExcluirAnexoDados): Promise<void> {
  await removerArquivos(bucket, [caminho]);
  const { error } = await supabase.from(tabela).delete().eq('id', id);
  if (error) throw error;
}

/** Substitui o conjunto de cômodos de uma tarefa. */
export async function executarDefinirClassificacoes({ tarefaId, tagIds }: DefinirClassificacoesDados): Promise<void> {
  const { error: erroExcluir } = await supabase.from('tarefa_classificacoes').delete().eq('tarefa_id', tarefaId);
  if (erroExcluir) throw erroExcluir;
  if (tagIds.length === 0) return;
  const { error } = await supabase.from('tarefa_classificacoes').insert(tagIds.map((tag_id) => ({ tarefa_id: tarefaId, tag_id })));
  if (error) throw error;
}

/** Troca a foto do gato: sobe a nova, grava o caminho e só então apaga a antiga. */
export async function executarDefinirFoto({ gatoId, caminho, anterior, arquivoLocal, nomeArquivo }: DefinirFotoDados): Promise<void> {
  if (caminho && arquivoLocal) await enviarArquivo(BUCKET_STORAGE, caminho, comoArquivo(arquivoLocal, nomeArquivo ?? 'foto'));
  const { error } = await supabase.from('gatos').update({ foto_url: caminho }).eq('id', gatoId);
  if (error) throw error;
  if (anterior && anterior !== caminho) await removerArquivos(BUCKET_STORAGE, [anterior]).catch(() => undefined);
}

/** Troca o conjunto de linhas de um dono: apaga as dele e grava as novas. */
export async function executarSubstituirConjunto({ tabela, coluna, vinculoId, linhas }: SubstituirConjuntoDados): Promise<void> {
  const { error: erroExcluir } = await supabase.from(tabela).delete().eq(coluna, vinculoId);
  if (erroExcluir) throw erroExcluir;
  if (linhas.length === 0) return;
  const { error } = await supabase.from(tabela).insert(linhas);
  if (error) throw error;
}

/** Cria o documento inteiro: linha, campos, locais de renovação e anexos (os arquivos tirados sem internet sobem agora). */
export async function executarCriarDocumentoCompleto({ documento, campos, locais, anexos, bucket }: CriarDocumentoCompletoDados): Promise<void> {
  const { error } = await supabase.from('documentos').upsert(documento);
  if (error) throw error;
  await executarSubstituirConjunto({ tabela: 'documentos_campos', coluna: 'documento_id', vinculoId: documento.id, consulta: [], linhas: campos });
  await executarSubstituirConjunto({ tabela: 'documentos_locais_renovacao', coluna: 'documento_id', vinculoId: documento.id, consulta: [], linhas: locais });
  for (const anexo of anexos) {
    await executarIncluirAnexo({ tabela: 'documentos_anexos', consulta: [], linha: anexo.linha, bucket, arquivoLocal: anexo.arquivoLocal, nomeArquivo: anexo.nomeArquivo });
  }
}

/** Cria a pessoa da família e os documentos escolhidos para ela. */
export async function executarCriarPessoa({ pessoa, documentos }: CriarPessoaDados): Promise<void> {
  const { error } = await supabase.from('documentos_pessoas').upsert(pessoa);
  if (error) throw error;
  if (documentos.length === 0) return;
  const { error: erroDocumentos } = await supabase.from('documentos').upsert(documentos);
  if (erroDocumentos) throw erroDocumentos;
}

/** Exclui o gato com tudo dele: as linhas saem por cascade e os arquivos (exames, foto e anexos de documentos) são apagados do bucket antes. */
export async function executarExcluirGato({ gatoId }: ExcluirGatoDados): Promise<void> {
  const { data: exames, error: erroExames } = await supabase.from('gato_exames').select('arquivo_url').eq('gato_id', gatoId);
  if (erroExames) throw erroExames;
  const { data: documentos, error: erroDocumentos } = await supabase.from('documentos').select('id').eq('gato_id', gatoId);
  if (erroDocumentos) throw erroDocumentos;
  const ids = (documentos as { id: string }[]).map((d) => d.id);
  const { data: anexos, error: erroAnexos } = ids.length > 0 ? await supabase.from('documentos_anexos').select('arquivo_url').in('documento_id', ids) : { data: [], error: null };
  if (erroAnexos) throw erroAnexos;
  const { data: gato } = await supabase.from('gatos').select('foto_url').eq('id', gatoId).maybeSingle();
  const foto = (gato as { foto_url: string | null } | null)?.foto_url;
  const caminhos = [...(exames as { arquivo_url: string }[]), ...(anexos as { arquivo_url: string }[])].map((a) => a.arquivo_url).concat(foto ? [foto] : []);
  await removerArquivos(BUCKET_STORAGE, caminhos);
  const { error } = await supabase.from('gatos').delete().eq('id', gatoId);
  if (error) throw error;
}

/** Roda uma operação da fila no servidor. */
export async function executarOperacao({ tipo, dados }: Pick<OperacaoPendente, 'tipo' | 'dados'>): Promise<void> {
  switch (tipo) {
    case 'storage.salvarCaixa':
      return executarSalvarCaixa(dados as SalvarCaixaDados);
    case 'storage.aplicarEdicao':
      return executarEdicaoStorage(dados as EdicaoStorageDados);
    case 'manutencao.inserirExecucao':
      return executarInserirExecucao(dados as InserirExecucaoDados);
    case 'manutencao.atualizarExecucao':
      return executarAtualizarExecucao(dados as AtualizarExecucaoDados);
    case 'manutencao.definirPessoasExecucao':
      return executarDefinirPessoasExecucao(dados as DefinirPessoasExecucaoDados);
    case 'manutencao.excluirExecucao':
      return executarExcluirExecucao(dados as ExcluirExecucaoDados);
    case 'manutencao.definirAdiamento':
      return executarDefinirAdiamento(dados as DefinirAdiamentoDados);
    case 'tabela.inserir':
      return executarInserirLinha(dados as InserirLinhaDados);
    case 'tabela.atualizar':
      return executarAtualizarLinha(dados as AtualizarLinhaDados);
    case 'tabela.excluir':
      return executarExcluirLinhas(dados as ExcluirLinhasDados);
    case 'anexo.incluir':
      return executarIncluirAnexo(dados as IncluirAnexoDados);
    case 'anexo.excluir':
      return executarExcluirAnexo(dados as ExcluirAnexoDados);
    case 'tarefa.definirClassificacoes':
      return executarDefinirClassificacoes(dados as DefinirClassificacoesDados);
    case 'gato.definirFoto':
      return executarDefinirFoto(dados as DefinirFotoDados);
    case 'tabela.substituirConjunto':
      return executarSubstituirConjunto(dados as SubstituirConjuntoDados);
    case 'documento.criarCompleto':
      return executarCriarDocumentoCompleto(dados as CriarDocumentoCompletoDados);
    case 'arquivo.excluir': {
      const { bucket, caminhos } = dados as ExcluirArquivosDados;
      return removerArquivos(bucket, caminhos);
    }
    case 'pessoa.criar':
      return executarCriarPessoa(dados as CriarPessoaDados);
    case 'gato.excluir':
      return executarExcluirGato(dados as ExcluirGatoDados);
  }
}
