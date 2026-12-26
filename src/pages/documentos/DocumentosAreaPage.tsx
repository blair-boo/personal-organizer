import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AnexosDocumentoNovo, ArquivosDocumento, EditorAnexosDocumento, type AnexoNovo } from '../../components/AnexosDocumento';
import { CampoCopiavel } from '../../components/CampoCopiavel';
import { EditorCampos, type LinhaCampo } from '../../components/EditorCampos';
import { BotaoSalvarModal, ModalBase } from '../../components/ModalBase';
import { IconeFuncao } from '../../components/IconeUso';
import { useDialogos } from '../../components/Dialogo';
import { useToast } from '../../components/Toast';
import { mensagemDeErro } from '../../lib/erros';
import { caminhoAnexoDocumento } from '../../lib/storage';
import {
  useCriarDocumentoCompleto,
  useDocumentoCampos,
  useDocumentos,
  useExcluirDocumento,
  useRenomearDocumento,
  useReordenarDocumentos,
  useSalvarCamposDocumento,
  type AnexoParaSalvar,
  type DadosCampoDocumento,
} from '../../hooks/useDocumentos';
import type { AreaDocumento, Documento } from '../../types';

const AREA_LABEL: Record<AreaDocumento, string> = {
  pessoais: 'Pessoais',
  apartamento: 'Apartamento',
  arquivo: 'Arquivo',
  outros: 'Outros',
  gatos: 'Gatos',
};

function ItemDocumentoLinha({
  documento,
  tituloExibido,
  renomeacaoPendente,
  modoEdicao,
  pendente,
  editando,
  rascunho,
  onExpandir,
  expandido,
  onIniciarRenomear,
  onRascunhoChange,
  onConfirmarEdicao,
  onCancelarEdicao,
  onMarcarExclusao,
  onDesfazerExclusao,
}: {
  documento: Documento;
  tituloExibido: string;
  renomeacaoPendente: boolean;
  modoEdicao: boolean;
  pendente: boolean;
  editando: boolean;
  rascunho: string;
  onExpandir: () => void;
  expandido: boolean;
  onIniciarRenomear: () => void;
  onRascunhoChange: (v: string) => void;
  onConfirmarEdicao: () => void;
  onCancelarEdicao: () => void;
  onMarcarExclusao: () => void;
  onDesfazerExclusao: () => void;
}) {
  const sortable = useSortable({ id: documento.id });
  const style = { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition };

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      onConfirmarEdicao();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancelarEdicao();
    }
  }

  if (editando) {
    return (
      <div ref={sortable.setNodeRef} style={style} className="documentos-item documentos-item-editando">
        <input value={rascunho} onChange={(e) => onRascunhoChange(e.target.value)} onKeyDown={handleKeyDown} autoFocus aria-label={`Renomear ${tituloExibido}`} />
        <button type="button" className="btn-icone" onClick={onConfirmarEdicao} title="Confirmar" aria-label="Confirmar">
          <IconeFuncao funcao="confirmar" />
        </button>
        <button type="button" className="btn-icone" onClick={onCancelarEdicao} title="Cancelar" aria-label="Cancelar">
          <IconeFuncao funcao="fechar" />
        </button>
      </div>
    );
  }

  return (
    <div ref={sortable.setNodeRef} style={style} className={`documentos-item${pendente ? ' documentos-item-pendente' : ''}${renomeacaoPendente ? ' documentos-item-renomeado' : ''}`}>
      {modoEdicao && !pendente && (
        <button type="button" className="btn-icone documentos-arrastar" aria-label={`Arrastar ${tituloExibido}`} {...sortable.attributes} {...sortable.listeners}>
          <IconeFuncao funcao="editar" />
        </button>
      )}
      <button type="button" className="documentos-titulo-botao" onClick={onExpandir} disabled={pendente}>
        <span className="documentos-seta">{expandido ? '▾' : '▸'}</span>
        {tituloExibido}
      </button>
      {modoEdicao && !pendente && (
        <button type="button" className="btn-icone" onClick={onIniciarRenomear} title="Renomear" aria-label={`Renomear ${tituloExibido}`}>
          <IconeFuncao funcao="salvar" />
        </button>
      )}
      {modoEdicao &&
        (pendente ? (
          <button type="button" className="documentos-btn-desfazer" onClick={onDesfazerExclusao} title={`Desfazer exclusão de ${tituloExibido}`}>
            Desfazer
          </button>
        ) : (
          <button type="button" className="btn-icone btn-icone-perigo" onClick={onMarcarExclusao} title={`Excluir ${tituloExibido}`} aria-label={`Excluir ${tituloExibido}`}>
            <IconeFuncao funcao="excluir" />
          </button>
        ))}
    </div>
  );
}

/** Documento aberto na lista: tocar num campo copia; um botão só edita o documento inteiro. */
function ItemDocumentoExpandido({ documento, onEditar }: { documento: Documento; onEditar?: () => void }) {
  const { data: campos, isLoading, isError } = useDocumentoCampos(documento.id);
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
      <ArquivosDocumento documentoId={documento.id} />
      {onEditar && (
        <div className="documentos-acoes-documento">
          <button type="button" onClick={onEditar}>
            Editar documento
          </button>
        </div>
      )}
    </div>
  );
}

/** Lista de documentos de uma área. Em Gatos, `gatoId` limita aos documentos de um gato. */
export function DocumentosAreaPage({ area, gatoId }: { area: AreaDocumento; gatoId?: string }) {
  const { data: documentos, isLoading } = useDocumentos(area, undefined, gatoId);
  const criarCompleto = useCriarDocumentoCompleto(area, undefined, gatoId);
  const renomear = useRenomearDocumento(area, undefined, gatoId);
  const excluir = useExcluirDocumento(area, undefined, gatoId);
  const reordenar = useReordenarDocumentos(area, undefined, gatoId);
  const { confirmar } = useDialogos();
  const { mostrarToast } = useToast();

  const [busca, setBusca] = useState('');
  const [modoEdicao, setModoEdicao] = useState(false);
  const [edicaoAtivaId, setEdicaoAtivaId] = useState<string | null>(null);
  const [rascunhoNome, setRascunhoNome] = useState('');
  const [ordemLocal, setOrdemLocal] = useState<Documento[] | null>(null);
  const [exclusoesPendentes, setExclusoesPendentes] = useState<Set<string>>(new Set());
  const [renomeacoesPendentes, setRenomeacoesPendentes] = useState<Map<string, string>>(new Map());
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());
  const [salvando, setSalvando] = useState(false);

  const [modalAberto, setModalAberto] = useState(false);
  const [documentoEditando, setDocumentoEditando] = useState<Documento | null>(null);
  const [novoId, setNovoId] = useState<string>('');
  const [novoTitulo, setNovoTitulo] = useState('');
  const [novosCampos, setNovosCampos] = useState<LinhaCampo[]>([]);
  const [novosAnexos, setNovosAnexos] = useState<AnexoNovo[]>([]);
  const [tituloEdicao, setTituloEdicao] = useState('');
  const [camposEdicao, setCamposEdicao] = useState<LinhaCampo[]>([]);
  const [salvandoModal, setSalvandoModal] = useState(false);

  const { data: camposDocumentoEditando } = useDocumentoCampos(documentoEditando?.id ?? '');
  const salvarCamposEdicao = useSalvarCamposDocumento(documentoEditando?.id ?? '');
  const campoSeedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!documentoEditando) {
      campoSeedRef.current = null;
      return;
    }
    if (campoSeedRef.current === documentoEditando.id) return;
    if (camposDocumentoEditando === undefined) return;
    campoSeedRef.current = documentoEditando.id;
    setCamposEdicao(camposDocumentoEditando.map((c) => ({ chave: c.id, nome: c.nome, conteudo: c.conteudo ?? '' })));
  }, [documentoEditando, camposDocumentoEditando]);

  const haAlteracoesOrdem = ordemLocal !== null;
  const temPendencias = haAlteracoesOrdem || exclusoesPendentes.size > 0 || renomeacoesPendentes.size > 0;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const dados = ordemLocal ?? documentos ?? [];
  const q = busca.trim().toLowerCase();
  const filtrados = !q ? dados : dados.filter((d) => d.titulo.toLowerCase().includes(q));

  function tituloAtual(d: Documento): string {
    return renomeacoesPendentes.get(d.id) ?? d.titulo;
  }

  function alternarExpandir(id: string) {
    setExpandidos((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function marcarExclusao(d: Documento) {
    setExclusoesPendentes((atual) => new Set(atual).add(d.id));
  }
  function desfazerExclusao(d: Documento) {
    setExclusoesPendentes((atual) => {
      const novo = new Set(atual);
      novo.delete(d.id);
      return novo;
    });
  }
  function iniciarEdicaoNome(d: Documento) {
    setEdicaoAtivaId(d.id);
    setRascunhoNome(tituloAtual(d));
  }
  function cancelarEdicaoNome() {
    setEdicaoAtivaId(null);
    setRascunhoNome('');
  }
  function confirmarEdicaoNome(d: Documento) {
    const novo = rascunhoNome.trim();
    cancelarEdicaoNome();
    if (!novo || novo === tituloAtual(d)) return;
    setRenomeacoesPendentes((atual) => {
      const novoMapa = new Map(atual);
      if (novo === d.titulo) novoMapa.delete(d.id);
      else novoMapa.set(d.id, novo);
      return novoMapa;
    });
  }

  function entrarModoEdicao() {
    setModoEdicao(true);
  }
  function sairModoEdicao() {
    setModoEdicao(false);
    setOrdemLocal(null);
    setExclusoesPendentes(new Set());
    setRenomeacoesPendentes(new Map());
    cancelarEdicaoNome();
  }

  async function pedirSairModoEdicao() {
    if (temPendencias) {
      const ok = await confirmar({ titulo: 'Descartar as alterações?', mensagem: 'O que você alterou não será salvo.', confirmarRotulo: 'Descartar', perigoso: true });
      if (!ok) return;
    }
    sairModoEdicao();
  }

  async function salvarAlteracoesLista() {
    if (!temPendencias) return;
    if (exclusoesPendentes.size > 0) {
      const ok = await confirmar({
        titulo: `Excluir ${exclusoesPendentes.size} documento(s)?`,
        mensagem: 'Os campos e anexos desses documentos também serão excluídos. Essa ação não pode ser desfeita.',
        confirmarRotulo: 'Excluir e salvar',
        perigoso: true,
      });
      if (!ok) return;
    }
    setSalvando(true);
    try {
      if (ordemLocal) {
        await reordenar.mutateAsync(ordemLocal.map((d, i) => ({ id: d.id, ordem: i + 1 })));
      }
      for (const [id, titulo] of renomeacoesPendentes) {
        if (exclusoesPendentes.has(id)) continue;
        await renomear.mutateAsync({ id, titulo });
      }
      for (const id of exclusoesPendentes) {
        await excluir.mutateAsync(id);
      }
      mostrarToast('Alterações salvas.');
      sairModoEdicao();
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    } finally {
      setSalvando(false);
    }
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const base = ordemLocal ?? documentos ?? [];
    const oldIndex = base.findIndex((d) => d.id === active.id);
    const newIndex = base.findIndex((d) => d.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    setBusca('');
    setOrdemLocal(arrayMove(base, oldIndex, newIndex));
  }

  function abrirNovo() {
    setDocumentoEditando(null);
    setNovoId(crypto.randomUUID());
    setNovoTitulo('');
    setNovosCampos([]);
    setNovosAnexos([]);
    setModalAberto(true);
  }

  function abrirEdicao(d: Documento) {
    campoSeedRef.current = null;
    setDocumentoEditando(d);
    setTituloEdicao(d.titulo);
    setCamposEdicao([]);
    setModalAberto(true);
  }

  function fecharEdicao() {
    setModalAberto(false);
    setDocumentoEditando(null);
  }

  async function fecharModal() {
    if (!documentoEditando && (novoTitulo.trim() || novosCampos.some((c) => c.nome.trim() || c.conteudo.trim()) || novosAnexos.length > 0)) {
      const ok = await confirmar({ titulo: 'Descartar este documento?', mensagem: 'O que você preencheu não será salvo.', confirmarRotulo: 'Descartar', perigoso: true });
      if (!ok) return;
    }
    setModalAberto(false);
    setDocumentoEditando(null);
  }

  async function salvarNovo() {
    if (!novoTitulo.trim()) {
      mostrarToast('Dê um título ao documento.', 'erro');
      return;
    }
    const camposInvalidos = novosCampos.some((c) => c.conteudo.trim() && !c.nome.trim());
    if (camposInvalidos) {
      mostrarToast('Dê um nome ao campo antes de salvar.', 'erro');
      return;
    }
    setSalvandoModal(true);
    try {
      const camposValidos = novosCampos.filter((c) => c.nome.trim());
      const campos: DadosCampoDocumento[] = camposValidos.map((c) => ({ nome: c.nome.trim(), conteudo: c.conteudo.trim() || null, copiavel: true }));
      const anexos: AnexoParaSalvar[] = novosAnexos.map((a) => ({
        nome: a.nome,
        arquivo_url: caminhoAnexoDocumento('documentos-pessoais', novoId, a.nome, a.arquivo),
        nome_arquivo: a.arquivo.name,
        arquivoLocal: a.arquivo,
      }));
      await criarCompleto.mutateAsync({ id: novoId, titulo: novoTitulo.trim(), camposLivres: campos, anexos });
      mostrarToast('Documento salvo.');
      setModalAberto(false);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    } finally {
      setSalvandoModal(false);
    }
  }

  async function salvarEdicao() {
    if (!documentoEditando) return;
    if (!tituloEdicao.trim()) {
      mostrarToast('Dê um título ao documento.', 'erro');
      return;
    }
    const camposInvalidos = camposEdicao.some((c) => c.conteudo.trim() && !c.nome.trim());
    if (camposInvalidos) {
      mostrarToast('Dê um nome ao campo antes de salvar.', 'erro');
      return;
    }
    setSalvandoModal(true);
    try {
      if (tituloEdicao.trim() !== documentoEditando.titulo) {
        await renomear.mutateAsync({ id: documentoEditando.id, titulo: tituloEdicao.trim() });
      }
      const campos: DadosCampoDocumento[] = camposEdicao
        .filter((c) => c.nome.trim())
        .map((c) => ({ nome: c.nome.trim(), conteudo: c.conteudo.trim() || null, copiavel: true }));
      await salvarCamposEdicao.mutateAsync(campos);
      mostrarToast('Documento salvo.');
      setModalAberto(false);
      setDocumentoEditando(null);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    } finally {
      setSalvandoModal(false);
    }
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
          disabled={haAlteracoesOrdem}
        />
        <button type="button" className="botao-adicionar-principal" onClick={abrirNovo} disabled={modoEdicao}>
          + Documento
        </button>
        <button
          type="button"
          className={`btn-icone${modoEdicao ? ' documentos-modo-ativo' : ''}`}
          onClick={() => (modoEdicao ? void pedirSairModoEdicao() : entrarModoEdicao())}
          title={modoEdicao ? 'Sair do modo de edição' : 'Editar (ordem e nomes dos documentos)'}
          aria-label={modoEdicao ? 'Sair do modo de edição' : 'Entrar no modo de edição'}
        >
          <IconeFuncao funcao="editar" />
        </button>
        <button
          type="button"
          className="btn-icone"
          onClick={salvarAlteracoesLista}
          disabled={!modoEdicao || !temPendencias || salvando}
          title="Salvar alterações"
          aria-label="Salvar alterações"
        >
          <IconeFuncao funcao="salvar" />
        </button>
      </div>

      {isLoading ? (
        <p>Carregando…</p>
      ) : filtrados.length === 0 ? (
        <p className="documentos-vazio">{q ? 'Nenhum resultado.' : `Nenhum documento em ${AREA_LABEL[area]} ainda.`}</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={filtrados.map((d) => d.id)} strategy={verticalListSortingStrategy}>
            <div className="documentos-lista-area">
              {filtrados.map((d) => {
                const pendente = exclusoesPendentes.has(d.id);
                const expandido = q ? true : expandidos.has(d.id);
                return (
                  <div key={d.id}>
                    <ItemDocumentoLinha
                      documento={d}
                      tituloExibido={tituloAtual(d)}
                      renomeacaoPendente={renomeacoesPendentes.has(d.id)}
                      modoEdicao={modoEdicao}
                      pendente={pendente}
                      editando={edicaoAtivaId === d.id}
                      rascunho={rascunhoNome}
                      onExpandir={() => alternarExpandir(d.id)}
                      expandido={expandido}
                      onIniciarRenomear={() => iniciarEdicaoNome(d)}
                      onRascunhoChange={setRascunhoNome}
                      onConfirmarEdicao={() => confirmarEdicaoNome(d)}
                      onCancelarEdicao={cancelarEdicaoNome}
                      onMarcarExclusao={() => marcarExclusao(d)}
                      onDesfazerExclusao={() => desfazerExclusao(d)}
                    />
                    {expandido && <ItemDocumentoExpandido documento={d} onEditar={pendente ? undefined : () => abrirEdicao(d)} />}
                  </div>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <ModalBase aberto={modalAberto} rotulo={documentoEditando ? documentoEditando.titulo : 'Novo documento'} onFechar={documentoEditando ? fecharEdicao : fecharModal} classe="modal-edicao" perguntarAoDescartar={!!documentoEditando} titulo={documentoEditando ? 'Editar documento' : 'Novo documento'} rodape={
        <>
          {documentoEditando ? (
            <BotaoSalvarModal onClick={() => void salvarEdicao()} disabled={!tituloEdicao.trim()} salvando={salvandoModal} />
          ) : (
            <BotaoSalvarModal onClick={() => void salvarNovo()} disabled={!novoTitulo.trim()} salvando={salvandoModal} />
          )}
        </>
      }>
        {documentoEditando ? (
          <>
            <label>
              Título
              <input type="text" value={tituloEdicao} onChange={(e) => setTituloEdicao(e.target.value)} data-autofocus />
            </label>
            <EditorCampos campos={camposEdicao} onChange={setCamposEdicao} />
            <EditorAnexosDocumento documentoId={documentoEditando.id} podeExcluir />
          </>
        ) : (
          <>
            <label>
              Título
              <input type="text" value={novoTitulo} onChange={(e) => setNovoTitulo(e.target.value)} data-autofocus />
            </label>
            <EditorCampos campos={novosCampos} onChange={setNovosCampos} />
            <AnexosDocumentoNovo anexos={novosAnexos} onChange={setNovosAnexos} />
          </>
        )}
      </ModalBase>
    </div>
  );
}
