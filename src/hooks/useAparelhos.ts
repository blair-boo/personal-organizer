import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { supabase } from '../lib/supabaseClient';
import type { Aparelho } from '../types';

/** Aparelhos do login atual (Settings > App). Não fica offline: só faz sentido com internet. */
export function useAparelhos(ativo: boolean) {
  const { session, conferirLogin } = useAuth();
  const usuarioId = session?.user.id;
  return useQuery({
    queryKey: ['aparelhos', usuarioId],
    enabled: ativo && !!usuarioId,
    staleTime: 0,
    queryFn: async (): Promise<Aparelho[]> => {
      // Garante que este aparelho já está registrado antes de listar.
      if (!(await conferirLogin())) return [];
      const { data, error } = await supabase.rpc('listar_aparelhos');
      if (error) throw error;
      return ((data ?? []) as Aparelho[]).sort((a, b) => b.ultimo_uso.localeCompare(a.ultimo_uso));
    },
  });
}

export function useRenomearAparelho() {
  const qc = useQueryClient();
  const usuarioId = useAuth().session?.user.id;
  return useMutation({
    meta: { daPropriaConta: true },
    mutationFn: async ({ id, nome }: { id: string; nome: string }) => {
      const { data, error } = await supabase.from('aparelhos').update({ nome }).eq('usuario_id', usuarioId!).eq('id', id).select('id');
      if (error) throw error;
      if (data.length === 0) throw new Error('Este aparelho não está mais na lista.');
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['aparelhos'] }),
  });
}

export function useEncerrarAparelho() {
  const qc = useQueryClient();
  return useMutation({
    meta: { daPropriaConta: true },
    mutationFn: async ({ id, esquecer }: { id: string; esquecer: boolean }) => {
      const { error } = await supabase.rpc('encerrar_aparelho', { p_id: id, p_esquecer: esquecer });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['aparelhos'] }),
  });
}

export function useEncerrarOutrosAparelhos() {
  const qc = useQueryClient();
  return useMutation({
    meta: { daPropriaConta: true },
    mutationFn: async () => {
      const { error } = await supabase.rpc('encerrar_outros_aparelhos');
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['aparelhos'] }),
  });
}
