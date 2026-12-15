import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { mesclarBlocosHoje } from '../lib/painelHoje';
import { supabase } from '../lib/supabaseClient';
import type { BlocoHoje } from '../types';

/** O que aparece na aba Hoje de quem está logado, em que ordem e como. Sem nada salvo, vale o padrão. */
export function useHojePreferencias() {
  const meuId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ['hoje_preferencias', meuId],
    enabled: !!meuId,
    queryFn: async (): Promise<BlocoHoje[]> => {
      const { data, error } = await supabase.from('hoje_preferencias').select('blocos').eq('usuario_id', meuId!).maybeSingle();
      if (error) throw error;
      return mesclarBlocosHoje(data?.blocos ?? null);
    },
  });
}

export function useSalvarHojePreferencias() {
  const meuId = useAuth().session?.user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (blocos: BlocoHoje[]) => {
      const { error } = await supabase
        .from('hoje_preferencias')
        .upsert({ usuario_id: meuId, blocos, atualizado_em: new Date().toISOString() }, { onConflict: 'usuario_id' });
      if (error) throw error;
    },
    onSuccess: (_d, blocos) => {
      queryClient.setQueryData(['hoje_preferencias', meuId], blocos);
    },
  });
}
