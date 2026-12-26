import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { inicioDoLogin, VALIDADE_DO_LOGIN_DIAS, vencimentoDoLogin } from '../lib/aparelhos';
import {
  armazenamentoDaSessao,
  definirLembrar,
  descricaoDesteAparelho,
  esquecerEscolhaDeLembrar,
  gravarDonoAnterior,
  gravarMarcaDoLogin,
  idDoAparelho,
  lerDonoAnterior,
  lerMarcaDoLogin,
  limpezaPendente,
  loginTemporario,
  marcarLimpezaPendente,
} from '../lib/loginDoAparelho';
import { normalizarCodigo, precisaDeCodigo, type NivelMfa } from '../lib/mfa';
import { gravarAparelhoConfiavel, lerAparelhoConfiavel } from '../lib/offline/aparelhoConfiavel';
import { apagarDadosOffline, apagarDoDonoAnterior, limparTudoAoSair } from '../lib/offline/limpar';
import { supabase, TIPO_DO_LINK_DE_ACESSO } from '../lib/supabaseClient';
import { chaveDaSessao, lerSessaoGuardada, proximaSessao } from './sessaoGuardada';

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
  verificarCodigoMfa: (codigo: string, lembrar: boolean) => Promise<{ error: string | null }>;
  /** Por que o login terminou sem a pessoa tocar em Sair (deslogado à distância ou vencido); null = nada a avisar. */
  avisoDeSaida: string | null;
  /**
   * Avisa o servidor que este aparelho está em uso e confere se o login ainda vale. Se não vale, apaga os dados
   * guardados, volta para a tela de entrada e devolve false. Sem resposta do servidor, devolve true.
   */
  conferirLogin: (opcoes?: { agora?: boolean }) => Promise<boolean>;
}

type MotivoDoFim = 'saiu' | 'encerrada' | 'vencida';

const AVISOS_DE_SAIDA: Record<MotivoDoFim, string | null> = {
  saiu: null,
  encerrada: 'Este aparelho foi desconectado. Os dados guardados nele foram apagados.',
  vencida: `O login deste aparelho venceu depois de ${VALIDADE_DO_LOGIN_DIAS} dias. Entre de novo para continuar.`,
};

const CHAVE_DA_SESSAO = chaveDaSessao(import.meta.env.VITE_SUPABASE_URL);

function marcarLogin(sessao: Session): void {
  gravarMarcaDoLogin({ usuarioId: sessao.user.id, entrouEm: inicioDoLogin(sessao.access_token)?.toISOString() ?? null });
}

// Login aberto por uma versão do app anterior à marca: marca já, antes de o supabase-js tentar renovar a sessão
// (se ela foi encerrada de fora, some do aparelho sem deixar rastro e os dados guardados ficariam para trás).
const sessaoAoAbrir = lerSessaoGuardada(armazenamentoDaSessao, import.meta.env.VITE_SUPABASE_URL);
if (sessaoAoAbrir && !lerMarcaDoLogin()) marcarLogin(sessaoAoAbrir);

/** Duas conferências seguidas (abrir o app e sincronizar, por exemplo) dividem a mesma resposta. */
const CONFERENCIA_VALE_MS = 3_000;
const CONFERIR_A_CADA_MS = 5 * 60_000;

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [precisaDefinirSenha, setPrecisaDefinirSenha] = useState(TIPO_DO_LINK_DE_ACESSO !== null);
  const [nivelMfa, setNivelMfa] = useState<NivelMfa | null>(null);
  const queryClient = useQueryClient();

  const [avisoDeSaida, setAvisoDeSaida] = useState<string | null>(null);
  const conferencia = useRef<{ em: number; resposta: Promise<boolean> } | null>(null);
  const usuarioId = session?.user.id;

  /** Apaga o que está guardado no aparelho e volta para a tela de entrada. */
  const terminarLogin = useCallback(
    async (motivo: MotivoDoFim) => {
      const marca = lerMarcaDoLogin();
      // Sem a marca, as outras abas e o evento SIGNED_OUT sabem que este fim já está sendo tratado.
      gravarMarcaDoLogin(null);
      marcarLimpezaPendente(true);
      conferencia.current = null;
      setAvisoDeSaida(AVISOS_DE_SAIDA[motivo]);
      const esperarMesmaPessoa = motivo === 'vencida' && marca !== null;
      gravarDonoAnterior(esperarMesmaPessoa ? marca.usuarioId : null);
      // Só este aparelho: os outros continuam logados.
      await supabase.auth.signOut({ scope: 'local' });
      // Sem internet e com o token vencido, o supabase-js desiste antes de apagar a sessão.
      armazenamentoDaSessao.removeItem(CHAVE_DA_SESSAO);
      setSession(null);
      await limparTudoAoSair(queryClient, { esperarMesmaPessoa });
      marcarLimpezaPendente(false);
      esquecerEscolhaDeLembrar();
      // Só para a lista de aparelhos mostrar que os dados foram apagados.
      await supabase.rpc('confirmar_dados_apagados', { p_id: idDoAparelho() });
    },
    [queryClient]
  );

  /** A sessão sumiu. Se ninguém tocou em Sair (a marca continua), ela foi encerrada no servidor. */
  const tratarSessaoSumida = useCallback(() => {
    const marca = lerMarcaDoLogin();
    if (marca) {
      const venceu = marca.entrouEm !== null && vencimentoDoLogin(new Date(marca.entrouEm)) <= new Date();
      void terminarLogin(venceu ? 'vencida' : 'encerrada');
    } else if (limpezaPendente()) {
      // O app foi fechado no meio da limpeza: termina agora.
      void limparTudoAoSair(queryClient, { esperarMesmaPessoa: lerDonoAnterior() !== null }).then(() => marcarLimpezaPendente(false));
    } else {
      // Outra aba saiu: o que esta tinha na memória não pode voltar a ser guardado.
      queryClient.clear();
    }
  }, [queryClient, terminarLogin]);

  const conferirLogin = useCallback(
    ({ agora = false } = {}): Promise<boolean> => {
      if (!usuarioId || !navigator.onLine) return Promise.resolve(true);
      const anterior = conferencia.current;
      if (!agora && anterior && Date.now() - anterior.em < CONFERENCIA_VALE_MS) return anterior.resposta;
      const tipo = descricaoDesteAparelho();
      const resposta = (async () => {
        const { data, error } = await supabase.rpc('registrar_aparelho', {
          p_id: idDoAparelho(),
          p_nome: tipo,
          p_tipo: tipo,
          p_lembrado: !loginTemporario(),
          p_confiavel: lerAparelhoConfiavel(),
        });
        if (error || (data !== 'encerrada' && data !== 'vencida')) {
          // Falha de rede ou só a senha por enquanto: a próxima conferência pergunta de novo.
          if (data !== 'ok') conferencia.current = null;
          return true;
        }
        // A sessão pode ter terminado (ou trocado) enquanto a resposta vinha.
        if (lerMarcaDoLogin()?.usuarioId === usuarioId) await terminarLogin(data);
        return false;
      })();
      conferencia.current = { em: Date.now(), resposta };
      return resposta;
    },
    [usuarioId, terminarLogin]
  );

  // Marca de quem está logado aqui, para reconhecer depois um login encerrado de fora.
  useEffect(() => {
    if (session) marcarLogin(session);
  }, [session]);

  // Confere ao abrir, ao voltar para o app, quando a internet volta e de tempos em tempos.
  useEffect(() => {
    if (!usuarioId) return;
    const conferir = () => {
      if (document.visibilityState === 'visible') void conferirLogin();
    };
    conferir();
    const intervalo = setInterval(conferir, CONFERIR_A_CADA_MS);
    document.addEventListener('visibilitychange', conferir);
    window.addEventListener('online', conferir);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', conferir);
      window.removeEventListener('online', conferir);
    };
  }, [usuarioId, nivelMfa?.currentLevel, conferirLogin]);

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
    const guardada = lerSessaoGuardada(armazenamentoDaSessao, import.meta.env.VITE_SUPABASE_URL);
    if (guardada && !navigator.onLine) {
      setSession(guardada);
      setLoading(false);
    }
    supabase.auth.getSession().then(({ data }) => {
      // O token vencido não renova sem internet e o supabase-js devolve "sem sessão": mantém a guardada.
      setSession((atual) => data.session ?? atual ?? guardada);
      if (!data.session && !lerSessaoGuardada(armazenamentoDaSessao, import.meta.env.VITE_SUPABASE_URL)) {
        setSession(null);
        tratarSessaoSumida();
      }
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') setPrecisaDefinirSenha(true);
      const donoAnterior = lerDonoAnterior();
      if (newSession && donoAnterior) {
        gravarDonoAnterior(null);
        if (donoAnterior !== newSession.user.id) {
          // Outra pessoa entrou: antes de abrir o app, apaga o que esperava a anterior.
          void apagarDoDonoAnterior().finally(() => setSession(newSession));
          return;
        }
      }
      setSession((atual) => proximaSessao(atual, event, newSession));
      // Fora do callback: chamar o supabase-js daqui de dentro trava a sessão.
      if (event === 'SIGNED_OUT') setTimeout(tratarSessaoSumida, 0);
    });
    return () => listener.subscription.unsubscribe();
  }, [tratarSessaoSumida]);

  async function signIn(email: string, password: string) {
    setAvisoDeSaida(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }

  async function definirSenha(senha: string) {
    const { error } = await supabase.auth.updateUser({ password: senha });
    if (!error) setPrecisaDefinirSenha(false);
    return { error: error?.message ?? null };
  }

  /** Confere o código em cada autenticador confirmado (celular e iPad geram códigos diferentes). */
  async function verificarCodigoMfa(codigo: string, lembrar: boolean) {
    definirLembrar(lembrar, CHAVE_DA_SESSAO);
    if (!lembrar) {
      // Pode haver sobra de um login anterior: neste, nada fica guardado.
      gravarAparelhoConfiavel(false);
      await apagarDadosOffline(queryClient);
    }
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) return { error: error.message };
    for (const fator of data.totp) {
      const { error: erroCodigo } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: normalizarCodigo(codigo) });
      if (!erroCodigo) return { error: null };
    }
    return { error: 'Código inválido ou vencido. Confira o app autenticador e tente de novo.' };
  }

  async function signOut() {
    await terminarLogin('saiu');
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        signIn,
        signOut,
        precisaDefinirSenha,
        definirSenha,
        precisaCodigoMfa: precisaDeCodigo(nivelMfa),
        verificarCodigoMfa,
        avisoDeSaida,
        conferirLogin,
      }}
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
