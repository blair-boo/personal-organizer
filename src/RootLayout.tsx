import { Outlet } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { RequireAuth } from './components/RequireAuth';
import { GuardaDePermissao } from './components/GuardaDePermissao';
import { Layout } from './components/Layout';
import { OfflineProvider } from './components/OfflineContext';
import { ToastProvider } from './components/Toast';

// O ToastProvider fica por fora do RequireAuth: as telas de entrada (cadastro do autenticador) também mostram avisos.
export function RootLayout() {
  return (
    <AuthProvider>
      <ToastProvider>
        <RequireAuth>
          <OfflineProvider>
            <Layout>
              <GuardaDePermissao>
                <Outlet />
              </GuardaDePermissao>
            </Layout>
          </OfflineProvider>
        </RequireAuth>
      </ToastProvider>
    </AuthProvider>
  );
}
