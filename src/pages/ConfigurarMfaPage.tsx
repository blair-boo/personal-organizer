import { useAuth } from '../auth/AuthContext';
import { CadastroAutenticador } from '../components/CadastroAutenticador';
import { APP_NAME } from '../config';

/** Admin sem app autenticador: cadastra um antes de usar o app (verificação em duas etapas obrigatória). */
export function ConfigurarMfaPage({ onConcluido }: { onConcluido: () => void }) {
  const { signOut } = useAuth();
  return (
    <div className="login-page">
      <div className="login-form">
        <h1>{APP_NAME}</h1>
        <p className="login-subtitle">
          Como admin, você entra com senha e com um código do app autenticador. Cadastre o app uma vez para continuar.
        </p>
        <CadastroAutenticador onConcluido={onConcluido} />
        <button type="button" onClick={() => void signOut()}>
          Sair
        </button>
      </div>
    </div>
  );
}
