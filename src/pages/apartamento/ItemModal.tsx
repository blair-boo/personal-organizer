import { useRef, useState, type FormEvent } from 'react';
import { ArquivoLink } from '../../components/ArquivoLink';
import { useDialogos } from '../../components/Dialogo';
import { GarantiaModal, type GarantiaRascunho } from '../../components/GarantiaModal';
import { IconeFuncao } from '../../components/IconeUso';
import { arquivoNovo, ArquivosNovos, BotaoLerDocumento, classeLido, nomeDoArquivo, RotuloLido, type ArquivoNovo } from '../../components/LeitorDocumento';
import { BotaoSalvarModal, ModalBase } from '../../components/ModalBase';
import { TagMultiSelect } from '../../components/TagMultiSelect';
import { useToast } from '../../components/Toast';
import { useAdicionarDocumentoItem, useItemDocumentos, useRemoverDocumentoItem } from '../../hooks/useItemDocumentos';
import { useDefinirTagsItem } from '../../hooks/useItemTags';
import { useAtualizarItem, useCriarItem, useExcluirItem, type DadosItem } from '../../hooks/useItens';
import { BUCKET_ITENS, useExcluirGarantia, useSalvarGarantia } from '../../hooks/useItensGarantias';
import { useLeitor } from '../../hooks/useLeitor';
import { formatarData } from '../../lib/datas';
import { mensagemDeErro } from '../../lib/erros';
import { cobertoAte, ROTULO_ORIGEM } from '../../lib/garantias';
import { itemUnicoDaNota, itensDaNota, lerNotaFiscal, notaTemDados, type CamposDoItem, type NotaFiscalLida, type ProdutoDaNota } from '../../lib/leitorNotaFiscal';
import { completarVazios } from '../../lib/leitorValidacao';
import { obterBlobDoArquivo } from '../../lib/offline/abrirArquivo';
import type { Item, ItemDocumento, ItemGarantia, TipoDocumentoItem } from '../../types';
import { NotaFiscalModal } from './NotaFiscalModal';

const ITEM_VAZIO: DadosItem = { nome: '', marca: null, modelo: null, data_compra: null, valor: null, observacoes: null };

const TIPO_DOC_LABEL: Record<TipoDocumentoItem, string> = { nota_fiscal: 'Nota fiscal', manual: 'Manual', outro: 'Outro' };

interface ArquivoDoItem extends ArquivoNovo {
  tipo: TipoDocumentoItem;
}

const arquivoDoItem = (arquivo: File): ArquivoDoItem => ({ ...arquivoNovo(arquivo), tipo: 'nota_fiscal' });

/** Notas, manuais e outros que já estão guardados. */
function DocumentosGuardados({ documentos }: { documentos: ItemDocumento[] }) {
  const remover = useRemoverDocumentoItem(documentos[0]?.item_id ?? '');
  const { confirmar } = useDialogos();
  const { mostrarToast } = useToast();

  async function excluir(doc: ItemDocumento) {
    if (!(await confirmar({ titulo: 'Excluir documento?', mensagem: `O arquivo "${doc.nome_arquivo}" será apagado agora. Os campos do item continuam como estão.`, confirmarRotulo: 'Excluir', perigoso: true }))) return;
    try {
      await remover.mutateAsync(doc);
      mostrarToast('Documento excluído.');
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <ul className="lista-documentos">
      {documentos.map((doc) => (
        <li key={doc.id}>
          <ArquivoLink bucket={BUCKET_ITENS} caminho={doc.arquivo_url}>
            {doc.descricao ? `${TIPO_DOC_LABEL[doc.tipo]}: ${doc.descricao}` : TIPO_DOC_LABEL[doc.tipo]}
          </ArquivoLink>
          <button type="button" className="btn-icone btn-icone-perigo" onClick={() => void excluir(doc)} disabled={remover.isPending} title="Excluir documento" aria-label={`Excluir ${TIPO_DOC_LABEL[doc.tipo]}`}>
            <IconeFuncao funcao="excluir" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function rascunhoDaGarantia(garantia: ItemGarantia): GarantiaRascunho {
  const { origem, cobre, prazo_meses, inicio, fim, empresa, numero, valor_pago } = garantia;
  return { id: garantia.id, anterior: garantia, dados: { origem, cobre, prazo_meses, inicio, fim, empresa, numero, valor_pago }, arquivo: null, removerArquivo: false, mudou: false };
}

function LinhaGarantia({ garantia, onEditar, onExcluir }: { garantia: GarantiaRascunho; onEditar: () => void; onExcluir: () => void }) {
  const { origem, inicio, fim, empresa, cobre } = garantia.dados;
  const titulo = origem === 'nota' ? (cobre ?? 'Produto') : (empresa ?? ROTULO_ORIGEM[origem]);
  return (
    <li>
      <button type="button" className="garantia-linha" onClick={onEditar} aria-label={`Editar garantia: ${titulo}`}>
        <strong>{titulo}</strong>
        <span className="conta-detalhe">{inicio ? `${formatarData(inicio)} a ${formatarData(fim)}` : `Até ${formatarData(fim)}`}</span>
        <span className="conta-detalhe">{ROTULO_ORIGEM[origem]}</span>
      </button>
      <button type="button" className="btn-icone btn-icone-perigo" onClick={onExcluir} title="Excluir garantia" aria-label={`Excluir garantia: ${titulo}`}>
        <IconeFuncao funcao="excluir" />
      </button>
    </li>
  );
}

interface CampoDoFormulario {
  chave: Exclude<keyof DadosItem, 'nome'>;
  rotulo: string;
  tipo: 'text' | 'date' | 'number' | 'longo';
}

const CAMPOS: CampoDoFormulario[] = [
  { chave: 'marca', rotulo: 'Marca', tipo: 'text' },
  { chave: 'modelo', rotulo: 'Modelo', tipo: 'text' },
  { chave: 'data_compra', rotulo: 'Data da compra', tipo: 'date' },
  { chave: 'valor', rotulo: 'Valor', tipo: 'number' },
  { chave: 'observacoes', rotulo: 'Observações', tipo: 'longo' },
];

/** Campos de um item. Com vários itens da mesma nota, o formulário aparece uma vez para cada. */
function CamposItem({ dados, lidos, onChange, autofocus }: { dados: DadosItem; lidos: Set<string>; onChange: (chave: keyof DadosItem, valor: string | number | null) => void; autofocus?: boolean }) {
  return (
    <>
      <label className={classeLido(lidos.has('nome'))}>
        <RotuloLido lido={lidos.has('nome')}>Nome</RotuloLido>
        <input type="text" value={dados.nome} onChange={(e) => onChange('nome', e.target.value)} data-autofocus={autofocus || undefined} required />
      </label>
      {CAMPOS.map(({ chave, rotulo, tipo }) => (
        <label key={chave} className={classeLido(lidos.has(chave))}>
          <RotuloLido lido={lidos.has(chave)}>{rotulo}</RotuloLido>
          {tipo === 'longo' ? (
            <textarea rows={3} value={dados[chave] ?? ''} onChange={(e) => onChange(chave, e.target.value || null)} />
          ) : (
            <input
              type={tipo}
              step={tipo === 'number' ? '0.01' : undefined}
              value={dados[chave] ?? ''}
              onChange={(e) => onChange(chave, e.target.value === '' ? null : tipo === 'number' ? Number(e.target.value) : e.target.value)}
            />
          )}
        </label>
      ))}
    </>
  );
}

/** Um item em preenchimento: os valores e quais vieram da leitura. */
interface ItemRascunho {
  chave: string;
  dados: DadosItem;
  lidos: Set<string>;
}

const camposPreenchidos = (dados: CamposDoItem) => new Set(Object.entries(dados).filter(([, valor]) => valor !== null && valor !== '').map(([chave]) => chave));

/** Cria ou edita um item: arquivos (com leitura da nota), campos e garantias. Tudo é gravado de uma vez, ao salvar. */
export function ItemModal({
  item,
  tagsIniciais,
  todasTags,
  garantiasSalvas,
  onFechar,
}: {
  item: Item | null;
  tagsIniciais: string[];
  todasTags: { id: string; nome: string }[];
  garantiasSalvas: ItemGarantia[];
  onFechar: () => void;
}) {
  const { mostrarToast } = useToast();
  const { confirmar } = useDialogos();
  const documentos = useItemDocumentos(item?.id ?? '');
  const criar = useCriarItem();
  const atualizar = useAtualizarItem();
  const excluir = useExcluirItem();
  const definirTags = useDefinirTagsItem();
  const anexar = useAdicionarDocumentoItem();
  const salvarGarantia = useSalvarGarantia();
  const excluirGarantia = useExcluirGarantia();

  const [itens, setItens] = useState<ItemRascunho[]>(() => {
    const { nome, marca, modelo, data_compra, valor, observacoes } = item ?? ITEM_VAZIO;
    return [{ chave: item?.id ?? crypto.randomUUID(), dados: { nome, marca, modelo, data_compra, valor, observacoes }, lidos: new Set() }];
  });
  const [tagIds, setTagIds] = useState(tagsIniciais);
  const [arquivos, setArquivos] = useState<ArquivoDoItem[]>([]);
  const [garantias, setGarantias] = useState(() => garantiasSalvas.map(rascunhoDaGarantia));
  const [garantiasExcluidas, setGarantiasExcluidas] = useState<ItemGarantia[]>([]);
  const [garantiaAberta, setGarantiaAberta] = useState<{ rascunho: GarantiaRascunho | null } | null>(null);
  const [notaParaEscolher, setNotaParaEscolher] = useState<NotaFiscalLida | null>(null);
  const [leuNota, setLeuNota] = useState(false);
  const [salvando, setSalvando] = useState(false);
  // O que já foi gravado: se um passo falhar, salvar de novo não repete os anteriores.
  const feitos = useRef(new Set<string>());

  const [principal] = itens;
  const varios = itens.length > 1;
  const cobertura = cobertoAte(garantias.map((g) => g.dados));
  const notasGuardadas = (documentos.data ?? []).filter((d) => d.tipo === 'nota_fiscal');
  const notasNovas = arquivos.filter((a) => a.tipo === 'nota_fiscal');

  function mudarCampo(chaveDoItem: string, campo: keyof DadosItem, valor: string | number | null) {
    setItens(
      itens.map((i) => {
        if (i.chave !== chaveDoItem) return i;
        const lidos = new Set(i.lidos);
        lidos.delete(campo);
        return { ...i, dados: { ...i.dados, [campo]: campo === 'nome' ? (valor ?? '') : valor }, lidos };
      })
    );
  }

  /** Completa o item com o que a nota diz. Campo que ela já preencheu não muda. */
  function completar(lido: CamposDoItem): number {
    const { valores, preenchidos } = completarVazios(principal.dados, lido);
    setItens([{ ...principal, dados: valores, lidos: new Set([...principal.lidos, ...preenchidos]) }]);
    return preenchidos.length;
  }

  const leitor = useLeitor<NotaFiscalLida>({
    interpretar: lerNotaFiscal,
    temDados: notaTemDados,
    aplicar: (nota) => {
      setLeuNota(true);
      if (nota.produtos.length > 1) {
        setNotaParaEscolher(nota);
        return nota.produtos.length;
      }
      return completar(itemUnicoDaNota(nota));
    },
  });

  function escolherProdutos(escolhidos: ProdutoDaNota[], separados: boolean) {
    const nota = notaParaEscolher;
    setNotaParaEscolher(null);
    if (!nota) return;
    if (!separados || escolhidos.length < 2) {
      completar(itemUnicoDaNota(nota, escolhidos));
      return;
    }
    setItens(itensDaNota(nota, escolhidos).map((dados) => ({ chave: crypto.randomUUID(), dados, lidos: camposPreenchidos(dados) })));
  }

  function guardarGarantia(garantia: GarantiaRascunho) {
    setGarantias((atuais) => (atuais.some((g) => g.id === garantia.id) ? atuais.map((g) => (g.id === garantia.id ? garantia : g)) : [...atuais, garantia]));
    setGarantiaAberta(null);
  }

  async function tirarGarantia(garantia: GarantiaRascunho) {
    const { anterior } = garantia;
    if (anterior) {
      const ok = await confirmar({ titulo: 'Excluir esta garantia?', mensagem: 'Ela e o arquivo dela serão apagados quando o item for salvo.', confirmarRotulo: 'Excluir', perigoso: true });
      if (!ok) return;
      setGarantiasExcluidas((atuais) => [...atuais, anterior]);
    }
    setGarantias((atuais) => atuais.filter((g) => g.id !== garantia.id));
  }

  async function umaVez(passo: string, gravar: () => Promise<unknown>) {
    if (feitos.current.has(passo)) return;
    await gravar();
    feitos.current.add(passo);
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || leitor.situacao === 'lendo') return;
    if (arquivos.some((a) => a.guardar && a.tipo === 'outro' && !a.nome.trim())) {
      mostrarToast('Descreva o que é o arquivo do tipo "Outro".', 'erro');
      return;
    }
    setSalvando(true);
    try {
      const mudouTags = [...tagIds].sort().join() !== [...tagsIniciais].sort().join();
      for (const { chave: itemId, dados } of itens) {
        const completos = { ...dados, nome: dados.nome.trim() };
        if (item) await atualizar.mutateAsync({ id: itemId, dados: completos });
        else await criar.mutateAsync({ id: itemId, dados: completos });
        if (mudouTags) await definirTags.mutateAsync({ itemId, tagIds });
        for (const a of arquivos.filter((x) => x.guardar)) {
          const descricao = a.tipo === 'outro' ? nomeDoArquivo(a) : null;
          await umaVez(`${itemId}:${a.chave}`, () => anexar.mutateAsync({ itemId, nomeItem: completos.nome, arquivo: a.arquivo, tipo: a.tipo, descricao }));
        }
        for (const g of garantias.filter((x) => x.mudou)) {
          // Na nota com vários itens, cada item leva a sua cópia da garantia.
          const id = itemId === principal.chave ? g.id : crypto.randomUUID();
          const arquivo = g.arquivo?.guardar ? g.arquivo.arquivo : null;
          await umaVez(`${itemId}:${g.id}:${JSON.stringify(g.dados)}:${g.arquivo?.chave}`, () => salvarGarantia.mutateAsync({ id, itemId, anterior: g.anterior, dados: g.dados, arquivo, removerArquivo: g.removerArquivo }));
        }
      }
      for (const g of garantiasExcluidas) await umaVez(`excluir:${g.id}`, () => excluirGarantia.mutateAsync(g));
      mostrarToast(varios ? `${itens.length} itens salvos.` : 'Item salvo.');
      onFechar();
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
      setSalvando(false);
    }
  }

  async function excluirItem() {
    if (!item) return;
    const ok = await confirmar({ titulo: `Excluir "${item.nome}"?`, mensagem: 'Os documentos anexados e as garantias também serão excluídos.', confirmarRotulo: 'Excluir', perigoso: true });
    if (!ok) return;
    try {
      const caminhos = [...(documentos.data ?? []), ...garantiasSalvas].flatMap((x) => x.arquivo_url ?? []);
      await excluir.mutateAsync({ id: item.id, caminhos });
      mostrarToast('Item excluído.');
      onFechar();
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  const titulo = item ? 'Editar item' : varios ? `${itens.length} itens da nota` : 'Novo item';
  const alterado = itens.some((i) => i.lidos.size > 0) || garantias.some((g) => g.mudou) || garantiasExcluidas.length > 0;
  return (
    <>
      <ModalBase aberto rotulo={item ? item.nome : titulo} onFechar={onFechar} classe="modal-edicao" titulo={titulo} alterado={alterado} rodape={<BotaoSalvarModal form="form-modal" salvando={salvando} disabled={leitor.situacao === 'lendo'} />}>
        <form id="form-modal" onSubmit={(e) => void salvar(e)}>
          <div className="documentos-secao documentos-secao-primeira">
            <h4>Nota fiscal, manual e outros arquivos</h4>
            {documentos.isLoading ? (
              <p>Carregando…</p>
            ) : documentos.isError ? (
              <p role="alert">Não foi possível carregar os documentos.</p>
            ) : (documentos.data ?? []).length > 0 ? (
              <DocumentosGuardados documentos={documentos.data ?? []} />
            ) : (
              arquivos.length === 0 && <p className="hierarquia-vazio">Nenhum documento ainda.</p>
            )}
            <ArquivosNovos
              arquivos={arquivos}
              onChange={setArquivos}
              criar={arquivoDoItem}
              campos={(a, mudar) => (
                <>
                  <select aria-label="Tipo do arquivo" value={a.tipo} onChange={(e) => mudar({ tipo: e.target.value as TipoDocumentoItem })}>
                    {(Object.keys(TIPO_DOC_LABEL) as TipoDocumentoItem[]).map((t) => (
                      <option key={t} value={t}>
                        {TIPO_DOC_LABEL[t]}
                      </option>
                    ))}
                  </select>
                  {a.tipo === 'outro' ? (
                    <input type="text" placeholder="O que é esse arquivo?" aria-label="O que é esse arquivo?" value={a.nome} onChange={(e) => mudar({ nome: e.target.value })} />
                  ) : (
                    <span className="arquivos-novos-nome">{a.arquivo.name}</span>
                  )}
                </>
              )}
            />
            {(notasNovas.length > 0 || notasGuardadas.length > 0) && !varios && (
              <BotaoLerDocumento
                leitor={leitor}
                arquivos={notasNovas.length > 0 ? notasNovas.map((a) => () => Promise.resolve(a.arquivo)) : notasGuardadas.map((d) => () => obterBlobDoArquivo(BUCKET_ITENS, d.arquivo_url))}
              />
            )}
          </div>

          {varios ? (
            itens.map((i, posicao) => (
              <fieldset key={i.chave} className="item-da-nota">
                <legend>{`Item ${posicao + 1} de ${itens.length}`}</legend>
                <CamposItem dados={i.dados} lidos={i.lidos} onChange={(campo, valor) => mudarCampo(i.chave, campo, valor)} />
                <button type="button" onClick={() => setItens(itens.filter((x) => x.chave !== i.chave))}>
                  Tirar da lista
                </button>
              </fieldset>
            ))
          ) : (
            <CamposItem dados={principal.dados} lidos={principal.lidos} onChange={(campo, valor) => mudarCampo(principal.chave, campo, valor)} autofocus />
          )}
          <label>
            Tags
            <TagMultiSelect todasTags={todasTags} selecionadas={tagIds} onChange={setTagIds} />
          </label>

          <div className="documentos-secao">
            <h4>Garantias</h4>
            {cobertura && <p className="garantia-cobertura">Coberto até {formatarData(cobertura)}</p>}
            {garantias.length > 0 ? (
              <ul className="garantias-lista">
                {garantias.map((g) => (
                  <LinhaGarantia key={g.id} garantia={g} onEditar={() => setGarantiaAberta({ rascunho: g })} onExcluir={() => void tirarGarantia(g)} />
                ))}
              </ul>
            ) : (
              <p className="hierarquia-vazio">{leuNota ? 'A nota não informa prazo de garantia.' : 'Nenhuma garantia ainda.'}</p>
            )}
            {varios && garantias.length > 0 && <p className="leitor-aviso">Vale para todos os itens desta nota.</p>}
            <button type="button" onClick={() => setGarantiaAberta({ rascunho: null })}>
              + Garantia
            </button>
          </div>
        </form>
        {item && (
          <button type="button" className="botao-perigoso" onClick={() => void excluirItem()} disabled={excluir.isPending}>
            Excluir item
          </button>
        )}
      </ModalBase>
      {notaParaEscolher && <NotaFiscalModal nota={notaParaEscolher} podeSeparar={!item} onContinuar={escolherProdutos} onFechar={() => setNotaParaEscolher(null)} />}
      {garantiaAberta && (
        <GarantiaModal
          rascunho={garantiaAberta.rascunho}
          dataCompra={principal.dados.data_compra}
          outras={garantias.filter((g) => g.id !== garantiaAberta.rascunho?.id).map((g) => ({ fim: g.dados.fim }))}
          onConfirmar={guardarGarantia}
          onFechar={() => setGarantiaAberta(null)}
        />
      )}
    </>
  );
}
