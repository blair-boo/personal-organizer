import { useState } from 'react';
import { CadastroAutenticador } from '../../components/CadastroAutenticador';
import { useDialogos } from '../../components/Dialogo';
import { IconeFuncao } from '../../components/IconeUso';
import { ModalBase } from '../../components/ModalBase';
import { useToast } from '../../components/Toast';
import { useAutenticadores, useRemoverAutenticador } from '../../hooks/useMfa';
import { mensagemDeErro } from '../../lib/erros';
import { MAXIMO_AUTENTICADORES } from '../../lib/mfa';
import type { Autenticador } from '../../types';

/**
 * Verificação em duas etapas do próprio login (dentro da linha "Você" em Settings > Usuários):
 * lista os apps autenticadores, cadastra até dois e remove. Obrigatória para admin.
 */
export function AutenticadoresSecao({ admin, onFechar }: { admin: boolean; onFechar: () => void }) {
  const { mostrarToast } = useToast();
  const { confirmar } = useDialogos();
  const { data, isLoading, isError } = useAutenticadores();
  const remover = useRemoverAutenticador();
  const [cadastrando, setCadastrando] = useState(false);

  const confirmados = (data ?? []).filter((a) => a.confirmado);
  const podeAdicionar = confirmados.length < MAXIMO_AUTENTICADORES;

  async function removerAutenticador(autenticador: Autenticador) {
    const ultimo = confirmados.length === 1;
    const ok = await confirmar({
      titulo: `Remover ${autenticador.nome}?`,
      mensagem: ultimo
        ? admin
          ? 'É o único autenticador. Como admin, você vai precisar cadastrar outro para continuar usando o app.'
          : 'É o único autenticador. O login volta a pedir só a senha.'
        : 'Os códigos desse app deixam de valer para entrar.',
      confirmarRotulo: 'Remover',
      perigoso: true,
    });
    if (!ok) return;
    try {
      await remover.mutateAsync(autenticador.id);
      mostrarToast(`${autenticador.nome} removido.`);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <div className="usuarios-permissoes">
      <div className="usuarios-permissoes-topo">
        <strong>Verificação em duas etapas</strong>
        <span className="usuarios-acoes">
          <button
            type="button"
            className="btn-icone"
            onClick={() => setCadastrando(true)}
            disabled={!podeAdicionar || isLoading || isError}
            title={podeAdicionar ? 'Adicionar autenticador' : `Limite de ${MAXIMO_AUTENTICADORES} autenticadores`}
            aria-label={podeAdicionar ? 'Adicionar autenticador' : `Limite de ${MAXIMO_AUTENTICADORES} autenticadores`}
          >
            <IconeFuncao funcao="adicionar" />
          </button>
          <button type="button" className="btn-icone" onClick={onFechar} title="Fechar verificação em duas etapas" aria-label="Fechar verificação em duas etapas">
            <IconeFuncao funcao="fechar" />
          </button>
        </span>
      </div>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar os autenticadores.</p>
      ) : confirmados.length === 0 ? (
        <p className="hierarquia-vazio">Nenhum autenticador ainda.</p>
      ) : (
        <ul className="lista-documentos">
          {confirmados.map((a) => (
            <li key={a.id}>
              <span>{a.nome}</span>
              <span className="conta-detalhe">desde {new Date(a.criado_em).toLocaleDateString('pt-BR')}</span>
              <button
                type="button"
                className="btn-icone btn-icone-perigo"
                onClick={() => void removerAutenticador(a)}
                disabled={remover.isPending}
                title={`Remover ${a.nome}`}
                aria-label={`Remover ${a.nome}`}
              >
                <IconeFuncao funcao="excluir" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="conta-detalhe">
        Ao entrar, o app pede a senha e um código de 6 dígitos do app autenticador (Apple Senhas, Google Authenticator, 1Password). Cadastre até {MAXIMO_AUTENTICADORES}, por
        exemplo celular e iPad, para não ficar sem acesso se perder um.{admin ? ' Obrigatória para admin.' : ''}
      </p>
      {cadastrando && (
        <ModalBase aberto rotulo="Adicionar autenticador" onFechar={() => setCadastrando(false)} classe="modal-edicao" titulo="Adicionar autenticador">
          <CadastroAutenticador nomeInicial={confirmados.length === 0 ? 'Celular' : 'iPad'} onConcluido={() => setCadastrando(false)} />
        </ModalBase>
      )}
    </div>
  );
}
