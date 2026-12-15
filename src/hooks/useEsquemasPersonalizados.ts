import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { supabase } from '../lib/supabaseClient';
import type { EsquemaPersonalizado } from '../types';

function useChave() {
  const meuId = useAuth().session?.user.id;
  return { meuId, chave: ['esquemas_cores', meuId] as const };
}

/** Esquemas de cores que quem está logado criou, por nome. */
export function useEsquemasPersonalizados() {
  const { meuId, chave } = useChave();
  return useQuery({
    queryKey: chave,
    enabled: !!meuId,
    queryFn: async (): Promise<EsquemaPersonalizado[]> => {
      const { data, error } = await supabase.from('esquemas_cores_usuario').select('id, nome, claro, escuro').eq('usuario_id', meuId!).order('nome');
      if (error) throw error;
      return data as EsquemaPersonalizado[];
    },
  });
}

export type DadosEsquema = Omit<EsquemaPersonalizado, 'id'>;

export function useCriarEsquemaPersonalizado() {
  const { chave } = useChave();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dados: DadosEsquema): Promise<string> => {
      const { data, error } = await supabase.from('esquemas_cores_usuario').insert(dados).select('id').single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chave }),
  });
}

export function useAtualizarEsquemaPersonalizado() {
  const { chave } = useChave();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dados }: EsquemaPersonalizado) => {
      const { error } = await supabase
        .from('esquemas_cores_usuario')
        .update({ ...dados, atualizado_em: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chave }),
  });
}

export function useExcluirEsquemaPersonalizado() {
  const { chave } = useChave();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('esquemas_cores_usuario').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chave }),
  });
}
