import { useState } from 'react';
import { useDialogos } from '../components/Dialogo';
import { useToast } from '../components/Toast';
import { mensagemDeErro } from '../lib/erros';

/** Modo de exclusão das listas de documentos: a lixeira mostra as caixas e o salvar pergunta antes de excluir. */
export function useSelecaoExclusao(excluir: (id: string) => Promise<unknown>) {
  const { confirmar } = useDialogos();
  const { mostrarToast } = useToast();
  const [selecionando, setSelecionando] = useState(false);
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [excluindo, setExcluindo] = useState(false);

  function alternarModo() {
    setSelecionando((atual) => !atual);
    setMarcados(new Set());
  }

  function alternar(id: string) {
    setMarcados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  async function salvar() {
    if (marcados.size === 0) return;
    const quantos = marcados.size;
    const ok = await confirmar({
      titulo: quantos === 1 ? 'Excluir 1 documento?' : `Excluir ${quantos} documentos?`,
      mensagem: 'As informações e os arquivos anexados também serão excluídos. Essa ação não pode ser desfeita.',
      confirmarRotulo: 'Excluir',
      perigoso: true,
    });
    if (!ok) return;
    setExcluindo(true);
    try {
      for (const id of marcados) {
        await excluir(id);
      }
      mostrarToast(quantos === 1 ? 'Documento excluído.' : 'Documentos excluídos.');
      setSelecionando(false);
      setMarcados(new Set());
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    } finally {
      setExcluindo(false);
    }
  }

  return { selecionando, marcados, excluindo, alternarModo, alternar, salvar };
}
