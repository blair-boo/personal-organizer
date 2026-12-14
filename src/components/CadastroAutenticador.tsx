import { useState } from 'react';
import { useConfirmarAutenticador, useIniciarCadastroAutenticador } from '../hooks/useMfa';
import { copiarConteudo } from '../lib/clipboard';
import { mensagemDeErro } from '../lib/erros';
import { codigoValido } from '../lib/mfa';
import type { CadastroAutenticador as Cadastro } from '../types';
import { IconeFuncao } from './IconeUso';
import { useToast } from './Toast';

/**
 * Cadastro de um app autenticador (Google Authenticator, 1Password, Apple Senhas...): dá um nome,
 * lê o QR code (ou digita a chave) no app e confirma com o primeiro código de 6 dígitos.
 */
export function CadastroAutenticador({ nomeInicial = 'Celular', onConcluido }: { nomeInicial?: string; onConcluido: () => void }) {
  const { mostrarToast } = useToast();
  const iniciar = useIniciarCadastroAutenticador();
  const confirmar = useConfirmarAutenticador();
  const [nome, setNome] = useState(nomeInicial);
  const [cadastro, setCadastro] = useState<Cadastro | null>(null);
  const [codigo, setCodigo] = useState('');

  async function gerar() {
    try {
      setCadastro(await iniciar.mutateAsync(nome.trim()));
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  async function concluir() {
    if (!cadastro) return;
    try {
      await confirmar.mutateAsync({ id: cadastro.id, codigo });
      mostrarToast('Autenticador cadastrado.');
      onConcluido();
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  if (!cadastro) {
    return (
      <div className="mfa-cadastro">
        <label>
          Nome do aparelho
          <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} data-autofocus />
        </label>
        <button type="button" onClick={() => void gerar()} disabled={!nome.trim() || iniciar.isPending}>
          {iniciar.isPending ? 'Gerando…' : 'Gerar QR code'}
        </button>
      </div>
    );
  }

  return (
    <div className="mfa-cadastro">
      <p className="conta-detalhe">Leia o QR code no app autenticador. Sem câmera, digite a chave abaixo no app.</p>
      <img className="mfa-qr" src={cadastro.qrCode} alt="QR code para o app autenticador" />
      <div className="mfa-chave">
        <code>{cadastro.segredo}</code>
        <button type="button" className="btn-icone" onClick={() => void copiarConteudo(cadastro.segredo, mostrarToast, 'Chave')} title="Copiar a chave" aria-label="Copiar a chave">
          <IconeFuncao funcao="copiar" />
        </button>
      </div>
      <label>
        Código de 6 dígitos
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          data-autofocus
        />
      </label>
      <button type="button" onClick={() => void concluir()} disabled={!codigoValido(codigo) || confirmar.isPending}>
        {confirmar.isPending ? 'Confirmando…' : 'Confirmar'}
      </button>
    </div>
  );
}
