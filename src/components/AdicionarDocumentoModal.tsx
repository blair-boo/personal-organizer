import { useState } from 'react';
import { useAdicionarDocumentos, type NovoDocumentoPessoal } from '../hooks/useDocumentos';
import { DOCUMENTOS_PADRAO, modeloPorChave, padraoQueFalta } from '../lib/documentosPadrao';
import { mensagemDeErro } from '../lib/erros';
import { NIVEL_CRIAR, type Nivel } from '../lib/pessoasVisiveis';
import type { Documento, PessoaDocumentos } from '../types';
import { ListaDocumentosPadrao } from './ListaDocumentosPadrao';
import { ModalBase } from './ModalBase';
import { Pilulas } from './Pilulas';
import { useToast } from './Toast';

/**
 * Adiciona documentos a uma pessoa (os padrão que ela ainda não tem ou um novo) ou, sem `pessoa`, em comum.
 * Eles nascem vazios e `onCriados` os recebe para preencher em seguida.
 */
export function AdicionarDocumentoModal({
  pessoa,
  pessoas,
  documentos,
  nivelEmComum,
  onCriados,
  onFechar,
}: {
  pessoa: PessoaDocumentos | null;
  pessoas: PessoaDocumentos[];
  /** O que já existe: os da pessoa e os em comum de que ela participa. */
  documentos: Documento[];
  nivelEmComum: (participantes: string[]) => Nivel;
  onCriados: (documentos: Documento[]) => void;
  onFechar: () => void;
}) {
  const { mostrarToast } = useToast();
  const adicionar = useAdicionarDocumentos(pessoa?.id ?? null);
  const [modelos, setModelos] = useState<string[]>([]);
  const [novo, setNovo] = useState('');
  const [comQuem, setComQuem] = useState<string[]>([]);

  const opcoes = pessoa ? padraoQueFalta(documentos) : DOCUMENTOS_PADRAO.filter((m) => m.emComum);
  const participantes = pessoa ? [pessoa.id, ...comQuem] : comQuem;
  const precisaDeMais = !pessoa || modelos.some((m) => modeloPorChave(m).emComum);
  const poucasPessoas = precisaDeMais && participantes.length < 2;
  const semAcesso = precisaDeMais && !poucasPessoas && nivelEmComum(participantes) < NIVEL_CRIAR;
  const nada = modelos.length === 0 && !novo.trim();

  async function salvar() {
    const novos: NovoDocumentoPessoal[] = modelos.map((chave) => {
      const { titulo, emComum } = modeloPorChave(chave);
      return { modelo: chave, titulo, participantes: emComum ? participantes : null };
    });
    if (novo.trim()) novos.push({ modelo: null, titulo: novo.trim(), participantes: pessoa ? null : participantes });
    try {
      const { documentos: criados } = await adicionar.mutateAsync(novos);
      mostrarToast(criados.length === 1 ? 'Documento adicionado.' : `${criados.length} documentos adicionados.`);
      onCriados(criados);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <ModalBase
      aberto
      rotulo="Adicionar documento"
      onFechar={onFechar}
      classe="modal-edicao"
      titulo="Adicionar documento"
      rodape={
        <button type="button" onClick={() => void salvar()} disabled={nada || poucasPessoas || semAcesso || adicionar.isPending}>
          {adicionar.isPending ? 'Salvando…' : 'Adicionar'}
        </button>
      }
    >
      {opcoes.length > 0 && (
        <>
          <p>{pessoa ? `Documentos padrão que ${pessoa.nome} ainda não tem` : 'Documentos padrão em comum'}</p>
          <ListaDocumentosPadrao modelos={opcoes} marcados={modelos} onChange={setModelos} />
        </>
      )}
      {precisaDeMais && (
        <>
          <Pilulas
            rotulo={pessoa ? 'Em comum com' : 'De quem é'}
            opcoes={pessoas.filter((p) => p.id !== pessoa?.id).map((p) => ({ valor: p.id, rotulo: p.nome }))}
            selecionadas={comQuem}
            onTocar={(id) => setComQuem(comQuem.includes(id) ? comQuem.filter((x) => x !== id) : [...comQuem, id])}
          />
          {semAcesso && <p role="alert">Inclua você ou alguém sem login: um documento em comum só de outros logins não apareceria para você.</p>}
        </>
      )}
      <label>
        {opcoes.length > 0 ? 'Ou criar um novo' : 'Nome do documento'}
        <input type="text" value={novo} onChange={(e) => setNovo(e.target.value)} placeholder="Ex.: Carteirinha da escola" aria-label="Nome do documento" />
      </label>
    </ModalBase>
  );
}
