import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { normalizarCodigo } from '../lib/mfa';
import { supabase } from '../lib/supabaseClient';
import type { Autenticador, CadastroAutenticador } from '../types';

/** Autenticadores (TOTP) do login atual. Não fica offline: só é usado com internet. */
export function useAutenticadores() {
  const usuarioId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ['mfa_autenticadores', usuarioId],
    enabled: !!usuarioId,
    queryFn: async (): Promise<Autenticador[]> => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      return data.all
        .filter((f) => f.factor_type === 'totp')
        .map((f) => ({ id: f.id, nome: f.friendly_name ?? 'Autenticador', confirmado: f.status === 'verified', criado_em: f.created_at }));
    },
  });
}

/** Começa o cadastro: apaga cadastros abandonados (não confirmados) e gera o QR code. */
export function useIniciarCadastroAutenticador() {
  return useMutation({
    mutationFn: async (nome: string): Promise<CadastroAutenticador> => {
      const { data: lista, error: erroLista } = await supabase.auth.mfa.listFactors();
      if (erroLista) throw erroLista;
      for (const f of lista.all.filter((f) => f.factor_type === 'totp' && f.status !== 'verified')) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: nome });
      if (error) throw error;
      return { id: data.id, qrCode: data.totp.qr_code, segredo: data.totp.secret };
    },
  });
}

/** Confirma o cadastro com o primeiro código do app. A sessão passa a valer com duas etapas. */
export function useConfirmarAutenticador() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, codigo }: { id: string; codigo: string }) => {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code: normalizarCodigo(codigo) });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfa_autenticadores'] }),
  });
}

export function useRemoverAutenticador() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
      if (error) throw error;
      // Sem autenticador, a sessão volta ao nível de só senha.
      await supabase.auth.refreshSession();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfa_autenticadores'] }),
  });
}
