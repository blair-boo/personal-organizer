import type { ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useAutenticadores } from '../hooks/useMfa';
import { useOnline } from '../hooks/useOnline';
import { useMeuPerfil } from '../hooks/usePermissoes';
import { precisaCadastrarAutenticador } from '../lib/mfa';
import { CodigoMfaPage } from '../pages/CodigoMfaPage';
import { ConfigurarMfaPage } from '../pages/ConfigurarMfaPage';
import { DefinirSenhaPage } from '../pages/DefinirSenhaPage';
import { LoginPage } from '../pages/LoginPage';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading, precisaDefinirSenha, precisaCodigoMfa } = useAuth();
  const online = useOnline();
  const perfil = useMeuPerfil();
  const autenticadores = useAutenticadores();

  if (loading) return <div className="loading-screen">Carregando…</div>;
  if (!session) return <LoginPage />;
  if (precisaDefinirSenha) return <DefinirSenhaPage />;
  if (precisaCodigoMfa) return <CodigoMfaPage />;
  // Sem internet não dá para cadastrar: não trava quem abre o app offline.
  const confirmados = autenticadores.data?.filter((a) => a.confirmado).length;
  if (online && confirmados !== undefined && precisaCadastrarAutenticador(perfil.data?.papel === 'admin', confirmados)) {
    return <ConfigurarMfaPage onConcluido={() => void autenticadores.refetch()} />;
  }
  return <>{children}</>;
}
