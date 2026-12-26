import { useMemo, useState } from 'react';
import { BotaoExportarCsv } from '../../components/BotaoExportarCsv';
import { IconeFuncao } from '../../components/IconeUso';
import { TagsChips } from '../../components/TagsChips';
import { useTodosItemTags } from '../../hooks/useItemTags';
import { useItens } from '../../hooks/useItens';
import { useItensGarantias } from '../../hooks/useItensGarantias';
import { useTagsItens } from '../../hooks/useTagsItens';
import { formatarData, formatarMoeda } from '../../lib/datas';
import { coberturaPorItem } from '../../lib/garantias';
import type { Item } from '../../types';
import { ItemModal } from './ItemModal';

export function ItensPage() {
  const { data: itens, isLoading, isError } = useItens();
  const garantias = useItensGarantias();
  const { data: todasTags } = useTagsItens();
  const { data: itemTags } = useTodosItemTags();
  const [modal, setModal] = useState<{ item: Item | null } | null>(null);
  const cobertura = useMemo(() => coberturaPorItem(garantias.data ?? []), [garantias.data]);
  const garantiaAte = (item: Item) => {
    const ate = cobertura.get(item.id);
    return ate ? formatarData(ate) : null;
  };

  return (
    <div className="settings-secao">
      <h2>Itens do apartamento</h2>
      <div className="apartamento-barra">
        <button type="button" className="botao-adicionar-principal" onClick={() => setModal({ item: null })}>
          + Item
        </button>
        <BotaoExportarCsv
          nome="Itens do apartamento"
          linhas={itens}
          colunas={[
            { titulo: 'Nome', valor: (i: Item) => i.nome },
            { titulo: 'Marca', valor: (i: Item) => i.marca },
            { titulo: 'Modelo', valor: (i: Item) => i.modelo },
            { titulo: 'Data da compra', valor: (i: Item) => (i.data_compra ? formatarData(i.data_compra) : null) },
            { titulo: 'Garantia até', valor: garantiaAte },
            { titulo: 'Valor', valor: (i: Item) => i.valor },
            { titulo: 'Tags', valor: (i: Item) => (itemTags?.get(i.id) ?? []).map((t) => t.nome).join(' | ') },
            { titulo: 'Observações', valor: (i: Item) => i.observacoes },
          ]}
        />
      </div>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError && !itens ? (
        <p role="alert">Não foi possível carregar os itens.</p>
      ) : (
        <ul className="lista-contas">
          {(itens ?? []).map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.nome}</strong>
                <span className="conta-detalhe">
                  <TagsChips tags={itemTags?.get(item.id)} />
                </span>
                <span className="conta-detalhe">
                  {[item.valor != null ? formatarMoeda(item.valor) : '', cobertura.has(item.id) ? `Coberto até ${garantiaAte(item)}` : ''].filter(Boolean).join(' · ')}
                </span>
              </div>
              <button type="button" className="btn-icone" onClick={() => setModal({ item })} disabled={garantias.isLoading} title="Ver e editar" aria-label={`Ver e editar ${item.nome}`}>
                <IconeFuncao funcao="editar" />
              </button>
            </li>
          ))}
          {itens?.length === 0 && <p className="hierarquia-vazio">Nenhum item cadastrado ainda.</p>}
        </ul>
      )}
      {modal && (
        <ItemModal
          item={modal.item}
          tagsIniciais={modal.item ? (itemTags?.get(modal.item.id) ?? []).map((t) => t.id) : []}
          todasTags={todasTags ?? []}
          garantiasSalvas={(garantias.data ?? []).filter((g) => g.item_id === modal.item?.id)}
          onFechar={() => setModal(null)}
        />
      )}
    </div>
  );
}
