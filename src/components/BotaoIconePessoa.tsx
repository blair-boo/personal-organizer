import { useState } from 'react';
import { useIconesUsos, useRemoverUsoIcone, useSalvarUsoIcone } from '../hooks/useIconesUsos';
import { useTemaEfetivo } from '../hooks/useTema';
import { mensagemDeErro } from '../lib/erros';
import { resolverUso } from '../lib/iconesUsos';
import type { PessoaDocumentos, UsoIcone } from '../types';
import { useDialogos } from './Dialogo';
import { IconePessoa } from './IconePessoa';
import { ModalIcone } from './ModalIcone';
import { useToast } from './Toast';

/** Ícone da pessoa como botão: tocar escolhe, troca ou remove. */
export function BotaoIconePessoa({ pessoa, desativado = false }: { pessoa: Pick<PessoaDocumentos, 'id' | 'nome'>; desativado?: boolean }) {
  const { mostrarToast } = useToast();
  const { confirmar } = useDialogos();
  const { data: usosIcones = [] } = useIconesUsos();
  const temaEfetivo = useTemaEfetivo();
  const salvarUso = useSalvarUsoIcone();
  const removerUso = useRemoverUsoIcone();
  const [escolhendo, setEscolhendo] = useState(false);
  const rotulo = desativado ? `Ícone de ${pessoa.nome}` : `Escolher ícone de ${pessoa.nome}`;

  async function aplicar(uso: UsoIcone) {
    try {
      await salvarUso.mutateAsync(uso);
      mostrarToast(`Ícone de ${pessoa.nome} salvo.`);
      setEscolhendo(false);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  async function remover() {
    const ok = await confirmar({ titulo: 'Remover ícone?', mensagem: `O ícone sai de "${pessoa.nome}". O arquivo continua disponível na lista de ícones.`, confirmarRotulo: 'Remover', perigoso: true });
    if (!ok) return;
    try {
      await removerUso.mutateAsync({ alvoTipo: 'pessoa', alvoId: pessoa.id });
      mostrarToast(`Ícone de ${pessoa.nome} removido.`);
      setEscolhendo(false);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <>
      <button type="button" className="btn-icone documentos-icone-pessoa-botao" onClick={() => setEscolhendo(true)} disabled={desativado} title={rotulo} aria-label={rotulo}>
        <IconePessoa pessoa={pessoa} tamanho={24} />
      </button>
      {escolhendo && (
        <ModalIcone
          aberto
          rotuloAlvo={pessoa.nome}
          alvoTipo="pessoa"
          alvoId={pessoa.id}
          inicial={resolverUso(usosIcones, 'pessoa', pessoa.id, temaEfetivo)}
          tamanhoBase={18}
          permiteRemover
          onConfirmar={(uso: UsoIcone) => void aplicar(uso)}
          onRemover={() => void remover()}
          onFechar={() => setEscolhendo(false)}
        />
      )}
    </>
  );
}
