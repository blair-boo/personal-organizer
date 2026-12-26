import { useState } from 'react';
import { ArquivosDocumento } from '../../components/AnexosDocumento';
import { CampoCopiavel } from '../../components/CampoCopiavel';
import { DocumentoAreaModal } from '../../components/DocumentoAreaModal';
import { ParcelasDocumento } from '../../components/ParcelasDocumento';
import { BotaoEditarDocumento, BotoesExclusao, LinhaDocumento } from '../../components/LinhaDocumento';
import { formatarData, hojeIso } from '../../lib/datas';
import { MODELO_CERTIDAO, MODELO_IPTU, resumoDasParcelas } from '../../lib/parcelas';
import { useParcelasDoDocumento } from '../../hooks/useParcelas';
import { usePermissoes } from '../../hooks/usePermissoes';
import {
  useDocumentoCampos,
  useDocumentos,
  useExcluirDocumento,
} from '../../hooks/useDocumentos';
import { useSelecaoExclusao } from '../../hooks/useSelecaoExclusao';
import type { AreaDocumento, Documento } from '../../types';

const AREA_LABEL: Record<AreaDocumento, string> = {
  pessoais: 'Pessoais',
  apartamento: 'Apartamento',
  arquivo: 'Arquivo',
  outros: 'Outros',
  gatos: 'Gatos',
};

/** Linha abaixo do título: a próxima parcela do IPTU ou a validade da certidão. */
function SituacaoDocumento({ documento }: { documento: Documento }) {
  const { parcelas } = useParcelasDoDocumento(documento.id);
  const hoje = hojeIso();
  if (documento.modelo === MODELO_IPTU) {
    const resumo = resumoDasParcelas(parcelas, hoje);
    const vencida = parcelas.some((p) => !p.paga_em && p.vencimento < hoje);
    return resumo && <span className={vencida ? 'vistos-vencido' : 'conta-detalhe'}>{resumo}</span>;
  }
  if (documento.modelo === MODELO_CERTIDAO && documento.vencimento_data) {
    const vencida = documento.vencimento_data < hoje;
    return <span className={vencida ? 'vistos-vencido' : 'conta-detalhe'}>{`${vencida ? 'Venceu em' : 'Válida até'} ${formatarData(documento.vencimento_data)}`}</span>;
  }
  return null;
}

/** Documento aberto na lista: tocar num campo copia; o ícone de editar abre o documento inteiro. */
function ItemDocumentoExpandido({ documento, onEditar }: { documento: Documento; onEditar: () => void }) {
  const { data: campos, isLoading, isError } = useDocumentoCampos(documento.id);
  const { podeEditar } = usePermissoes();
  if (isLoading) return <p>Carregando…</p>;
  return (
    <div className="documentos-item-expandido">
      {isError && !campos ? (
        <p role="alert">Não foi possível carregar os campos.</p>
      ) : (campos ?? []).length === 0 ? (
        <p className="hierarquia-vazio">Nenhum campo ainda.</p>
      ) : (
        <div className="documentos-campos-exibicao">
          {(campos ?? []).map((c) => (
            <CampoCopiavel key={c.id} rotulo={c.nome} valor={c.conteudo ?? ''} />
          ))}
        </div>
      )}
      {documento.modelo === MODELO_IPTU && <ParcelasDocumento documentoId={documento.id} podeEditar={podeEditar('documentos:apartamento')} />}
      <ArquivosDocumento documentoId={documento.id} />
      <BotaoEditarDocumento onEditar={onEditar} />
    </div>
  );
}

/** Lista de documentos de uma área. Em Gatos, `gatoId` limita aos documentos de um gato. */
export function DocumentosAreaPage({ area, gatoId }: { area: AreaDocumento; gatoId?: string }) {
  const { data: documentos, isLoading } = useDocumentos(area, undefined, gatoId);
  const excluir = useExcluirDocumento(area, undefined, gatoId);
  const selecao = useSelecaoExclusao(excluir.mutateAsync);

  const [busca, setBusca] = useState('');
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<{ documento?: Documento } | null>(null);

  const dados = documentos ?? [];
  const q = busca.trim().toLowerCase();
  const filtrados = !q ? dados : dados.filter((d) => d.titulo.toLowerCase().includes(q));

  function alternarExpandir(id: string) {
    setExpandidos((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  return (
    <div className="documentos-lista-pagina">
      <div className="documentos-busca-linha">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder={`Buscar em ${AREA_LABEL[area]}…`}
          aria-label={`Buscar em ${AREA_LABEL[area]}`}
        />
        <button type="button" className="botao-adicionar-principal" onClick={() => setModal({})} disabled={selecao.selecionando}>
          + Documento
        </button>
        <BotoesExclusao selecionando={selecao.selecionando} podeSalvar={selecao.marcados.size > 0 && !selecao.excluindo} onAlternar={selecao.alternarModo} onSalvar={() => void selecao.salvar()} />
      </div>

      {isLoading ? (
        <p>Carregando…</p>
      ) : filtrados.length === 0 ? (
        <p className="documentos-vazio">{q ? 'Nenhum resultado.' : `Nenhum documento em ${AREA_LABEL[area]} ainda.`}</p>
      ) : (
        <div className="documentos-lista-area">
          {filtrados.map((d) => {
            const expandido = q ? true : expandidos.has(d.id);
            return (
              <div key={d.id}>
                <LinhaDocumento
                  titulo={d.titulo}
                  expandido={expandido}
                  onExpandir={() => alternarExpandir(d.id)}
                  selecionavel={selecao.selecionando}
                  marcado={selecao.marcados.has(d.id)}
                  onMarcar={() => selecao.alternar(d.id)}
                >
                  <span className="documentos-titulo-texto">
                    {d.titulo}
                    <SituacaoDocumento documento={d} />
                  </span>
                </LinhaDocumento>
                {expandido && <ItemDocumentoExpandido documento={d} onEditar={() => setModal({ documento: d })} />}
              </div>
            );
          })}
        </div>
      )}

      {modal && <DocumentoAreaModal area={area} gatoId={gatoId} documento={modal.documento} onFechar={() => setModal(null)} />}
    </div>
  );
}
