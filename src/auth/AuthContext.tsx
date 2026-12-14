import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { normalizarCodigo, precisaDeCodigo, type NivelMfa } from '../lib/mfa';
import { limparTudoAoSair } from '../lib/offline/limpar';
import { supabase, TIPO_DO_LINK_DE_ACESSO } from '../lib/supabaseClient';
import { lerSessaoGuardada, proximaSessao } from './sessaoGuardada';

interface AuthState {
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  /** Quem chegou por convite (ou recuperação de senha) precisa escolher uma senha antes de usar o app. */
  precisaDefinirSenha: boolean;
  definirSenha: (senha: string) => Promise<{ error: string | null }>;
  /** Entrou com senha e tem app autenticador: falta o código de 6 dígitos (verificação em duas etapas). */
  precisaCodigoMfa: boolean;
  verificarCodigoMfa: (codigo: string) => Promise<{ error: string | null }>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [precisaDefinirSenha, setPrecisaDefinirSenha] = useState(TIPO_DO_LINK_DE_ACESSO !== null);
  const [nivelMfa, setNivelMfa] = useState<NivelMfa | null>(null);
  const queryClient = useQueryClient();

  // O nível (só senha ou senha + código) vem do token, sem ir à rede: funciona offline também.
  useEffect(() => {
    if (!session) {
      setNivelMfa(null);
      return;
    }
    let cancelado = false;
    void supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (!cancelado) setNivelMfa(data ? { currentLevel: data.currentLevel, nextLevel: data.nextLevel } : null);
    });
    return () => {
      cancelado = true;
    };
  }, [session]);

  useEffect(() => {
    // Sem internet o supabase-js tenta renovar o token vencido por até ~30 s antes de desistir, e o app
    // ficaria em "Carregando…" esse tempo todo. Com uma sessão guardada, abre na hora com ela (os dados
    // vêm do aparelho) e deixa o supabase-js terminar a verificação por baixo.
    const guardada = lerSessaoGuardada(localStorage, import.meta.env.VITE_SUPABASE_URL);
    if (guardada && !navigator.onLine) {
      setSession(guardada);
      setLoading(false);
    }
    supabase.auth.getSession().then(({ data }) => {
      // O token vencido não renova sem internet e o supabase-js devolve "sem sessão": mantém a guardada.
      setSession((atual) => data.session ?? atual ?? guardada);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') setPrecisaDefinirSenha(true);
      setSession((atual) => proximaSessao(atual, event, newSession));
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }

  async function definirSenha(senha: string) {
    const { error } = await supabase.auth.updateUser({ password: senha });
    if (!error) setPrecisaDefinirSenha(false);
    return { error: error?.message ?? null };
  }

  /** Confere o código em cada autenticador confirmado (celular e iPad geram códigos diferentes). */
  async function verificarCodigoMfa(codigo: string) {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) return { error: error.message };
    for (const fator of data.totp) {
      const { error: erroCodigo } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: normalizarCodigo(codigo) });
      if (!erroCodigo) return { error: null };
    }
    return { error: 'Código inválido ou vencido. Confira o app autenticador e tente de novo.' };
  }

  async function signOut() {
    await supabase.auth.signOut();
    await limparTudoAoSair(queryClient);
  }

  return (
    <AuthContext.Provider
      value={{ session, loading, signIn, signOut, precisaDefinirSenha, definirSenha, precisaCodigoMfa: precisaDeCodigo(nivelMfa), verificarCodigoMfa }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}
