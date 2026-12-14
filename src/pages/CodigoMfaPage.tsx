import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { APP_NAME } from '../config';
import { codigoValido } from '../lib/mfa';

/** Segunda etapa do login: o código de 6 dígitos do app autenticador. */
export function CodigoMfaPage() {
  const { verificarCodigoMfa, signOut } = useAuth();
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!codigoValido(codigo)) {
      setError('Digite os 6 números do app autenticador.');
      return;
    }
    setLoading(true);
    setError(null);
    const { error } = await verificarCodigoMfa(codigo);
    setLoading(false);
    if (error) setError(error);
  }

  return (
    <div className="login-page">
      <form className="login-form" onSubmit={handleSubmit}>
        <h1>{APP_NAME}</h1>
        <p className="login-subtitle">Digite o código do seu app autenticador.</p>
        <label>
          Código de 6 dígitos
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            required
            data-autofocus
          />
        </label>
        {error && <p className="login-error">{error}</p>}
        <button type="submit" disabled={loading}>
          {loading ? 'Conferindo…' : 'Entrar'}
        </button>
        <button type="button" onClick={() => void signOut()}>
          Sair
        </button>
      </form>
    </div>
  );
}
