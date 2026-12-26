import { IconeFuncao } from './IconeUso';

export interface LinhaCampo {
  chave: string;
  nome: string;
  conteudo: string;
  /** Preenchido pela leitura do arquivo, ainda não conferido. */
  lido?: boolean;
}

export const linhaCampo = (nome: string, conteudo = ''): LinhaCampo => ({ chave: crypto.randomUUID(), nome, conteudo });

/** Campos livres de um documento: nome e conteúdo, com "+ Campo". */
export function EditorCampos({ campos, onChange }: { campos: LinhaCampo[]; onChange: (campos: LinhaCampo[]) => void }) {
  function atualizar(chave: string, patch: Partial<LinhaCampo>) {
    onChange(campos.map((c) => (c.chave === chave ? { ...c, ...patch, lido: false } : c)));
  }
  return (
    <div className="documentos-campos-editor">
      {campos.map((campo) => (
        <div key={campo.chave} className={`documentos-campo-linha${campo.lido ? ' campo-lido' : ''}`}>
          <input type="text" placeholder="Nome do campo" aria-label="Nome do campo" value={campo.nome} onChange={(e) => atualizar(campo.chave, { nome: e.target.value })} />
          <input
            type="text"
            placeholder="Conteúdo do campo"
            aria-label={`Conteúdo de ${campo.nome || 'campo sem nome'}`}
            value={campo.conteudo}
            onChange={(e) => atualizar(campo.chave, { conteudo: e.target.value })}
          />
          {campo.lido && <span className="campo-lido-etiqueta">lido do arquivo</span>}
          <button
            type="button"
            className="btn-icone btn-icone-perigo"
            onClick={() => onChange(campos.filter((c) => c.chave !== campo.chave))}
            title="Remover campo"
            aria-label={`Remover campo ${campo.nome || 'sem nome'}`}
          >
            <IconeFuncao funcao="excluir" />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...campos, linhaCampo('')])}>
        + Campo
      </button>
    </div>
  );
}
