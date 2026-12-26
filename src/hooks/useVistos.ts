import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabaseClient';
import { executarOuEnfileirar } from '../lib/offline/executarOuEnfileirar';
import { caminhoAnexoVisto } from '../lib/storage';
import { aposGravar, SEM_BLOQUEIO_OFFLINE } from './mutacoesOffline';
import { BUCKET_CONFIDENCIAL } from './useDocumentos';
import type { Visto } from '../types';

const QUERY_KEY = ['documentos_vistos'];
const ORDEM = { campo: 'validade' };

/** Vistos de todas as pessoas que quem está usando o app enxerga, pelo vencimento. */
export function useVistos() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from('documentos_vistos').select('*').order('validade');
      if (error) throw error;
      return data as Visto[];
    },
  });
}

export type DadosVisto = Omit<Visto, 'id' | 'arquivo_url' | 'nome_arquivo'>;

export interface SalvarVistoInput {
  /** O visto como está hoje; ausente = novo. */
  anterior?: Visto;
  dados: DadosVisto;
  /** Arquivo novo (entra no lugar do atual). */
  arquivo: File | null;
  /** Tira o anexo atual sem pôr outro. */
  removerArquivo?: boolean;
}

/** Cria ou altera um visto, com o anexo opcional. O arquivo trocado ou retirado sai do bucket depois da linha. Funciona sem internet. */
export function useSalvarVisto() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: async ({ anterior, dados, arquivo, removerArquivo = false }: SalvarVistoInput) => {
      const id = anterior?.id ?? crypto.randomUUID();
      const mantido = removerArquivo ? { arquivo_url: null, nome_arquivo: null } : { arquivo_url: anterior?.arquivo_url ?? null, nome_arquivo: anterior?.nome_arquivo ?? null };
      let resultado: 'enviada' | 'enfileirada';
      if (arquivo) {
        const linha = { id, ...dados, arquivo_url: caminhoAnexoVisto(dados.pessoa_id, id, arquivo), nome_arquivo: arquivo.name };
        resultado = await executarOuEnfileirar(qc, 'anexo.incluir', { tabela: 'documentos_vistos', consulta: QUERY_KEY, linha, bucket: BUCKET_CONFIDENCIAL, arquivoLocal: arquivo, nomeArquivo: arquivo.name });
      } else if (anterior) {
        resultado = await executarOuEnfileirar(qc, 'tabela.atualizar', { tabela: 'documentos_vistos', consultas: [QUERY_KEY], id, mudancas: { ...dados, ...mantido }, ordenarPor: ORDEM });
      } else {
        resultado = await executarOuEnfileirar(qc, 'tabela.inserir', { tabela: 'documentos_vistos', consulta: QUERY_KEY, linha: { id, ...dados, ...mantido }, ordenarPor: ORDEM });
      }
      if (anterior?.arquivo_url && (arquivo || removerArquivo)) {
        resultado = await executarOuEnfileirar(qc, 'arquivo.excluir', { bucket: BUCKET_CONFIDENCIAL, caminhos: [anterior.arquivo_url] });
      }
      return resultado;
    },
    onSuccess: aposGravar(qc, [QUERY_KEY]),
  });
}

export function useExcluirVisto() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: async (visto: Visto) => {
      const resultado = await executarOuEnfileirar(qc, 'tabela.excluir', { tabela: 'documentos_vistos', consultas: [QUERY_KEY], ids: [visto.id] });
      if (!visto.arquivo_url) return resultado;
      return executarOuEnfileirar(qc, 'arquivo.excluir', { bucket: BUCKET_CONFIDENCIAL, caminhos: [visto.arquivo_url] });
    },
    onSuccess: aposGravar(qc, [QUERY_KEY]),
  });
}
