import type { ModeloDocumento } from '../lib/documentosPadrao';

/** Documentos padrão com caixa de seleção. */
export function ListaDocumentosPadrao({ modelos, marcados, onChange }: { modelos: ModeloDocumento[]; marcados: string[]; onChange: (marcados: string[]) => void }) {
  return (
    <div className="documentos-padrao-lista">
      {modelos.map((m) => (
        <label key={m.chave} className="documentos-checkbox-linha">
          <input type="checkbox" checked={marcados.includes(m.chave)} onChange={(e) => onChange(e.target.checked ? [...marcados, m.chave] : marcados.filter((c) => c !== m.chave))} />
          {m.titulo}
          {m.emComum && <span className="conta-detalhe">em comum</span>}
        </label>
      ))}
    </div>
  );
}
