import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabaseClient';
import type { DadosGarantia } from '../lib/garantias';
import { executarOuEnfileirar } from '../lib/offline/executarOuEnfileirar';
import { caminhoGarantiaItem } from '../lib/storage';
import { aposGravar, SEM_BLOQUEIO_OFFLINE } from './mutacoesOffline';
import type { ItemGarantia } from '../types';

export const BUCKET_ITENS = 'itens-docs';
const QUERY_KEY = ['itens_garantias'];
const ORDEM = { campo: 'fim' };

/** Garantias de todos os itens, pela data em que acabam. */
export function useItensGarantias() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from('itens_garantias').select('*').order('fim');
      if (error) throw error;
      return data as ItemGarantia[];
    },
  });
}

export interface SalvarGarantiaInput {
  /** Nasce no aparelho: repetir o salvamento depois de um erro não cria outra garantia. */
  id: string;
  itemId: string;
  /** A garantia como está no banco; ausente = nova. */
  anterior?: ItemGarantia;
  dados: DadosGarantia;
  /** Arquivo novo (entra no lugar do atual). */
  arquivo: File | null;
  /** Tira o arquivo atual sem pôr outro. */
  removerArquivo?: boolean;
}

/** Cria ou altera uma garantia, com o arquivo opcional. O arquivo trocado ou retirado sai do bucket depois da linha. Funciona sem internet. */
export function useSalvarGarantia() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: async ({ id, itemId, anterior, dados, arquivo, removerArquivo = false }: SalvarGarantiaInput) => {
      const mantido = removerArquivo ? { arquivo_url: null, nome_arquivo: null } : { arquivo_url: anterior?.arquivo_url ?? null, nome_arquivo: anterior?.nome_arquivo ?? null };
      let resultado: 'enviada' | 'enfileirada';
      if (arquivo) {
        const linha = { id, item_id: itemId, ...dados, arquivo_url: caminhoGarantiaItem(itemId, id, arquivo), nome_arquivo: arquivo.name };
        resultado = await executarOuEnfileirar(qc, 'anexo.incluir', { tabela: 'itens_garantias', consulta: QUERY_KEY, linha, bucket: BUCKET_ITENS, arquivoLocal: arquivo, nomeArquivo: arquivo.name });
      } else if (anterior) {
        resultado = await executarOuEnfileirar(qc, 'tabela.atualizar', { tabela: 'itens_garantias', consultas: [QUERY_KEY], id, mudancas: { ...dados, ...mantido }, ordenarPor: ORDEM });
      } else {
        resultado = await executarOuEnfileirar(qc, 'tabela.inserir', { tabela: 'itens_garantias', consulta: QUERY_KEY, linha: { id, item_id: itemId, ...dados, ...mantido }, ordenarPor: ORDEM });
      }
      if (anterior?.arquivo_url && (arquivo || removerArquivo)) {
        resultado = await executarOuEnfileirar(qc, 'arquivo.excluir', { bucket: BUCKET_ITENS, caminhos: [anterior.arquivo_url] });
      }
      return resultado;
    },
    onSuccess: aposGravar(qc, [QUERY_KEY]),
  });
}

export function useExcluirGarantia() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: async (garantia: ItemGarantia) => {
      const resultado = await executarOuEnfileirar(qc, 'tabela.excluir', { tabela: 'itens_garantias', consultas: [QUERY_KEY], ids: [garantia.id] });
      if (!garantia.arquivo_url) return resultado;
      return executarOuEnfileirar(qc, 'arquivo.excluir', { bucket: BUCKET_ITENS, caminhos: [garantia.arquivo_url] });
    },
    onSuccess: aposGravar(qc, [QUERY_KEY]),
  });
}
