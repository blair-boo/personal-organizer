import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabaseClient';
import { executarOuEnfileirar } from '../lib/offline/executarOuEnfileirar';
import { aposGravar, SEM_BLOQUEIO_OFFLINE } from './mutacoesOffline';
import type { Item } from '../types';

const QUERY_KEY = ['itens'];

export interface DadosItem {
  nome: string;
  marca: string | null;
  modelo: string | null;
  data_compra: string | null;
  valor: number | null;
  observacoes: string | null;
}

export function useItens() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from('itens').select('*').order('nome');
      if (error) throw error;
      return data as Item[];
    },
  });
}

const ORDEM = { campo: 'nome' };

/** Cria o item com o id gerado no aparelho: funciona sem internet, e salvar de novo depois de um erro não repete o item. */
export function useCriarItem() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: ({ id, dados }: { id: string; dados: DadosItem }) => executarOuEnfileirar(qc, 'tabela.inserir', { tabela: 'itens', consulta: QUERY_KEY, linha: { id, ...dados }, ordenarPor: ORDEM }),
    onSuccess: aposGravar(qc, [QUERY_KEY]),
  });
}

export function useAtualizarItem() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: ({ id, dados }: { id: string; dados: DadosItem }) =>
      executarOuEnfileirar(qc, 'tabela.atualizar', { tabela: 'itens', consultas: [QUERY_KEY], id, mudancas: { ...dados }, ordenarPor: ORDEM }),
    onSuccess: aposGravar(qc, [QUERY_KEY]),
  });
}

export function useExcluirItem() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    /** `caminhos`: arquivos do item e das garantias, que saem do bucket depois da linha. */
    mutationFn: async ({ id, caminhos }: { id: string; caminhos: string[] }) => {
      const resultado = await executarOuEnfileirar(qc, 'tabela.excluir', { tabela: 'itens', consultas: [QUERY_KEY], ids: [id] });
      return caminhos.length > 0 ? executarOuEnfileirar(qc, 'arquivo.excluir', { bucket: 'itens-docs', caminhos }) : resultado;
    },
    onSuccess: aposGravar(qc, [QUERY_KEY, ['itens_garantias']]),
  });
}
