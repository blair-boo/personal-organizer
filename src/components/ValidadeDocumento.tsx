import type { EstadoValidade } from '../lib/validadeDocumento';
import type { RenovarTipo, VencimentoTipo, VencimentoUnidade } from '../types';
import { IconeFuncao } from './IconeUso';
import { classeLido, RotuloLido } from './LeitorDocumento';

export interface LinhaLocal {
  chave: string;
  local: string;
  endereco: string;
  telefone: string;
}

function EditorLocais({ locais, onChange }: { locais: LinhaLocal[]; onChange: (locais: LinhaLocal[]) => void }) {
  function atualizar(chave: string, patch: Partial<LinhaLocal>) {
    onChange(locais.map((l) => (l.chave === chave ? { ...l, ...patch } : l)));
  }
  return (
    <div className="documentos-locais-editor">
      {locais.map((l) => (
        <div key={l.chave} className="documentos-local-linha">
          <input type="text" placeholder="Local" aria-label="Local" value={l.local} onChange={(e) => atualizar(l.chave, { local: e.target.value })} />
          <input type="text" placeholder="Endereço" aria-label="Endereço" value={l.endereco} onChange={(e) => atualizar(l.chave, { endereco: e.target.value })} />
          <input type="text" placeholder="Telefone" aria-label="Telefone" value={l.telefone} onChange={(e) => atualizar(l.chave, { telefone: e.target.value })} />
          <button type="button" className="btn-icone btn-icone-perigo" onClick={() => onChange(locais.filter((x) => x.chave !== l.chave))} title="Remover local" aria-label="Remover local de renovação">
            <IconeFuncao funcao="excluir" />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...locais, { chave: crypto.randomUUID(), local: '', endereco: '', telefone: '' }])}>
        + Local
      </button>
    </div>
  );
}

/** Vencimento, aviso e renovação de um documento pessoal. */
export function ValidadeDocumento({
  valor,
  onChange,
  locais,
  onLocaisChange,
  dataLida = false,
}: {
  valor: EstadoValidade;
  onChange: (valor: EstadoValidade) => void;
  locais: LinhaLocal[];
  onLocaisChange: (locais: LinhaLocal[]) => void;
  /** A data veio da leitura do arquivo e ainda não foi conferida. */
  dataLida?: boolean;
}) {
  const vence = valor.tipo === 'data' || valor.tipo === 'prazo';
  const online = valor.renovarTipo === 'online' || valor.renovarTipo === 'ambos';
  const presencial = valor.renovarTipo === 'presencial' || valor.renovarTipo === 'ambos';
  return (
    <>
      <label>
        Vencimento
        <select value={valor.tipo} onChange={(e) => onChange({ ...valor, tipo: e.target.value as VencimentoTipo })}>
          <option value="data">Data</option>
          <option value="prazo">Prazo desde a emissão</option>
          <option value="indeterminado">Indeterminado</option>
        </select>
      </label>
      {valor.tipo === 'data' && (
        <label className={classeLido(dataLida)}>
          <RotuloLido lido={dataLida}>Validade</RotuloLido>
          <input type="date" value={valor.data} onChange={(e) => onChange({ ...valor, data: e.target.value })} />
        </label>
      )}
      {valor.tipo === 'prazo' && (
        <div className="documentos-prazo-linha">
          <input type="number" min={1} placeholder="Quantidade" aria-label="Quantidade do prazo" value={valor.quantidade} onChange={(e) => onChange({ ...valor, quantidade: e.target.value })} />
          <select value={valor.unidade} aria-label="Unidade do prazo" onChange={(e) => onChange({ ...valor, unidade: e.target.value as VencimentoUnidade })}>
            <option value="">Unidade…</option>
            <option value="dias">Dias</option>
            <option value="meses">Meses</option>
            <option value="anos">Anos</option>
          </select>
        </div>
      )}
      {vence && (
        <>
          <label className="documentos-checkbox-linha">
            <input type="checkbox" checked={valor.aviso} onChange={(e) => onChange({ ...valor, aviso: e.target.checked })} />
            Avisar antes do vencimento
          </label>
          {valor.aviso && (
            <label>
              Dias antes
              <input type="number" min={1} value={valor.avisoDias} onChange={(e) => onChange({ ...valor, avisoDias: e.target.value })} />
            </label>
          )}
          <label>
            Renovar
            <select value={valor.renovarTipo} onChange={(e) => onChange({ ...valor, renovarTipo: e.target.value as RenovarTipo | '' })}>
              <option value="">Selecione…</option>
              <option value="online">Online</option>
              <option value="presencial">Presencial</option>
              <option value="ambos">Ambos</option>
            </select>
          </label>
          {online && (
            <>
              <label>
                Nome do site
                <input type="text" value={valor.siteNome} onChange={(e) => onChange({ ...valor, siteNome: e.target.value })} />
              </label>
              <label>
                Link
                <input type="url" value={valor.siteLink} onChange={(e) => onChange({ ...valor, siteLink: e.target.value })} />
              </label>
            </>
          )}
          {presencial && <EditorLocais locais={locais} onChange={onLocaisChange} />}
        </>
      )}
    </>
  );
}
