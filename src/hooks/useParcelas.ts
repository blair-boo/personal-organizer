import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { hojeIso } from '../lib/datas';
import { executarOuEnfileirar } from '../lib/offline/executarOuEnfileirar';
import { avisosDeParcelas, parcelasEmAberto } from '../lib/parcelas';
import { supabase } from '../lib/supabaseClient';
import type { DocumentoParcela } from '../types';
import { aposGravar, SEM_BLOQUEIO_OFFLINE } from './mutacoesOffline';
import { useDocumentos } from './useDocumentos';
import { usePermissoes } from './usePermissoes';

const QUERY_KEY = ['documentos_parcelas'];
const ORDEM = { campo: 'numero' };

/** Parcelas de todos os documentos de IPTU que quem está usando o app pode ver. */
export function useParcelas() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from('documentos_parcelas').select('*').order('numero');
      if (error) throw error;
      return data as DocumentoParcela[];
    },
  });
}

export function useParcelasDoDocumento(documentoId: string) {
  const { data, isLoading, isError } = useParcelas();
  const parcelas = useMemo(() => (data ?? []).filter((p) => p.documento_id === documentoId), [data, documentoId]);
  return { parcelas, isLoading, isError };
}

/** Grava as parcelas do formulário: cria e altera as que vieram e exclui as que saíram. Funciona sem internet. */
export function useSalvarParcelas() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: async ({ parcelas, anteriores }: { parcelas: DocumentoParcela[]; anteriores: DocumentoParcela[] }) => {
      let resultado: 'enviada' | 'enfileirada' = 'enviada';
      const antes = new Map(anteriores.map((p) => [p.id, p]));
      for (const parcela of parcelas) {
        const { id, documento_id, numero, vencimento, valor, linha_digitavel, paga_em } = parcela;
        const linha = { id, documento_id, numero, vencimento, valor, linha_digitavel, paga_em };
        const anterior = antes.get(id);
        if (anterior && (Object.keys(linha) as (keyof typeof linha)[]).every((c) => linha[c] === anterior[c])) continue;
        resultado = await executarOuEnfileirar(qc, 'tabela.inserir', { tabela: 'documentos_parcelas', consulta: QUERY_KEY, linha, ordenarPor: ORDEM });
      }
      const ficam = new Set(parcelas.map((p) => p.id));
      const ids = anteriores.filter((p) => !ficam.has(p.id)).map((p) => p.id);
      if (ids.length > 0) resultado = await executarOuEnfileirar(qc, 'tabela.excluir', { tabela: 'documentos_parcelas', consultas: [QUERY_KEY], ids });
      return resultado;
    },
    onSuccess: aposGravar(qc, [QUERY_KEY]),
  });
}

/** Marca parcelas como pagas na data (ou de volta para em aberto, com null). Não cria lançamento em Finanças. */
export function useMarcarParcelas() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: async ({ ids, pagaEm }: { ids: string[]; pagaEm: string | null }) => {
      let resultado: 'enviada' | 'enfileirada' = 'enviada';
      for (const id of ids) {
        resultado = await executarOuEnfileirar(qc, 'tabela.atualizar', { tabela: 'documentos_parcelas', consultas: [QUERY_KEY], id, mudancas: { paga_em: pagaEm }, ordenarPor: ORDEM });
      }
      return resultado;
    },
    onSuccess: aposGravar(qc, [QUERY_KEY]),
  });
}

/** Parcelas em aberto e as que já pedem aviso. Quem não vê Documentos do apartamento não recebe nada (o banco também não devolve). */
export function useAvisosParcelas() {
  const { podeVer } = usePermissoes();
  const parcelas = useParcelas();
  const documentos = useDocumentos('apartamento');
  const ve = podeVer('documentos:apartamento');
  const hoje = hojeIso();
  return useMemo(() => {
    const [lista, docs] = ve ? [parcelas.data ?? [], documentos.data ?? []] : [[], []];
    return {
      emAberto: parcelasEmAberto(lista, docs, hoje),
      avisos: avisosDeParcelas(lista, docs, hoje),
      carregando: parcelas.isLoading || documentos.isLoading,
      erro: (parcelas.isError && !parcelas.data) || (documentos.isError && !documentos.data),
    };
  }, [ve, parcelas.data, parcelas.isLoading, parcelas.isError, documentos.data, documentos.isLoading, documentos.isError, hoje]);
}
