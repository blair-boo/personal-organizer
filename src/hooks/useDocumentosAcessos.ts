import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { supabase } from '../lib/supabaseClient';
import type { DocumentosAcesso, NivelAcessoDocumentos } from '../types';

/** Documentos que eu liberei (dono_id = eu) e os que liberaram para mim (convidado_id = eu). A RLS só devolve linhas em que eu sou uma das pontas. */
export function useDocumentosAcessos() {
  const meuId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ['documentos_acessos', meuId],
    enabled: !!meuId,
    queryFn: async () => {
      const { data, error } = await supabase.from('documentos_acessos').select('dono_id, convidado_id, nivel');
      if (error) throw error;
      return data as DocumentosAcesso[];
    },
  });
}

/** Libera os meus documentos para um login, com um nível, ou tira o acesso (nivel null). */
export function useDefinirAcessoDocumentos() {
  const qc = useQueryClient();
  const meuId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async ({ convidadoId, nivel }: { convidadoId: string; nivel: NivelAcessoDocumentos | null }) => {
      if (!meuId) throw new Error('Sessão expirada. Entre de novo.');
      if (nivel === null) {
        const { error } = await supabase.from('documentos_acessos').delete().eq('dono_id', meuId).eq('convidado_id', convidadoId);
        if (error) throw error;
        return;
      }
      const { error } = await supabase.from('documentos_acessos').upsert({ dono_id: meuId, convidado_id: convidadoId, nivel }, { onConflict: 'dono_id,convidado_id' });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['documentos_acessos'] }),
  });
}
