import type { ReactNode } from 'react';
import { IconeFuncao } from './IconeUso';

/** Lixeira e salvar ao lado da busca: excluir vários documentos de uma vez. */
export function BotoesExclusao({ selecionando, podeSalvar, onAlternar, onSalvar }: { selecionando: boolean; podeSalvar: boolean; onAlternar: () => void; onSalvar: () => void }) {
  const rotulo = selecionando ? 'Cancelar a exclusão' : 'Excluir documentos';
  return (
    <>
      <button type="button" className={`btn-icone btn-icone-perigo${selecionando ? ' documentos-modo-ativo' : ''}`} onClick={onAlternar} title={rotulo} aria-label={rotulo} aria-pressed={selecionando}>
        <IconeFuncao funcao="excluir" />
      </button>
      <button type="button" className="btn-icone" onClick={onSalvar} disabled={!podeSalvar} title="Excluir os marcados" aria-label="Excluir os marcados">
        <IconeFuncao funcao="salvar" />
      </button>
    </>
  );
}

/** Linha de um documento na lista, com a caixa de seleção no modo de exclusão. */
export function LinhaDocumento({
  titulo,
  expandido,
  onExpandir,
  selecionavel,
  marcado,
  onMarcar,
  children,
}: {
  titulo: string;
  expandido: boolean;
  onExpandir: () => void;
  /** Está no modo de exclusão e dá para excluir este documento. */
  selecionavel: boolean;
  marcado: boolean;
  onMarcar: () => void;
  /** O que aparece no botão que abre o documento. */
  children: ReactNode;
}) {
  return (
    <div className="documentos-item">
      {selecionavel && <input type="checkbox" className="documentos-selecao" checked={marcado} onChange={onMarcar} aria-label={`Marcar ${titulo} para excluir`} />}
      <button type="button" className="documentos-titulo-botao" onClick={onExpandir} aria-expanded={expandido}>
        <span className="documentos-seta">{expandido ? '▾' : '▸'}</span>
        {children}
      </button>
    </div>
  );
}

/** Botão no fim do documento aberto que abre o formulário dele. */
export function BotaoEditarDocumento({ onEditar }: { onEditar: () => void }) {
  return (
    <div className="documentos-acoes-documento">
      <button type="button" className="btn-icone" onClick={onEditar} title="Editar documento" aria-label="Editar documento">
        <IconeFuncao funcao="editar" />
      </button>
    </div>
  );
}
