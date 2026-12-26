import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AdicionarDocumentoModal } from '../../components/AdicionarDocumentoModal';
import { AdicionarPessoaModal } from '../../components/AdicionarPessoaModal';
import { ArquivosDocumento } from '../../components/AnexosDocumento';
import { BotaoIconePessoa } from '../../components/BotaoIconePessoa';
import { CampoCopiavel } from '../../components/CampoCopiavel';
import { useDialogos } from '../../components/Dialogo';
import { IconePessoa } from '../../components/IconePessoa';
import { IconePng } from '../../components/IconeSupabase';
import { IconeFuncao } from '../../components/IconeUso';
import { ModalDocumentoPessoal, PreencherDocumentos } from '../../components/ModalDocumentoPessoal';
import { useToast } from '../../components/Toast';
import { VistosPassaporte } from '../../components/VistosPassaporte';
import {
  EM_COMUM,
  useAcessoFamilia,
  useDocumentoCampos,
  useDocumentoLocaisRenovacao,
  useDocumentos,
  useDocumentosPendentes,
  useExcluirDocumento,
  useExcluirPessoaDocumentos,
  useProximosVencimentosPessoais,
  useRenomearDocumento,
  useRenomearPessoaDocumentos,
  useReordenarDocumentos,
} from '../../hooks/useDocumentos';
import { useVistos } from '../../hooks/useVistos';
import { hojeIso } from '../../lib/datas';
import { camposDoFormulario, textoDoCampo, valoresSalvos } from '../../lib/documentosPadrao';
import { DOC_PASSAPORTE, semPreenchimento } from '../../lib/documentosPendentes';
import { mensagemDeErro } from '../../lib/erros';
import { NIVEL_CRIAR, NIVEL_EXCLUIR, podeEditarCadastro, podeExcluirCadastro, type Nivel } from '../../lib/pessoasVisiveis';
import { textoVencimento } from '../../lib/validadeDocumento';
import { nomesDosParticipantes, proximosVencimentos, textoPrazo } from '../../lib/vencimentos';
import type { Documento, DocumentoCampo, DocumentoLocalRenovacao, PessoaDocumentos } from '../../types';

/** Tudo o que o documento tem preenchido, na ordem do formulário. */
function camposPreenchidos(documento: Documento, campos: DocumentoCampo[], locais: DocumentoLocalRenovacao[]): { rotulo: string; valor: string }[] {
  const { valores, livres } = valoresSalvos(documento, campos);
  const online = documento.renovar_tipo === 'online' || documento.renovar_tipo === 'ambos';
  const temAviso = documento.vencimento_tipo === 'data' || documento.vencimento_tipo === 'prazo';
  const aviso = !documento.aviso_vencimento ? 'Não' : documento.aviso_dias ? `Sim, ${documento.aviso_dias} dias antes` : 'Sim, no dia';
  return [
    ...camposDoFormulario(documento.modelo, valores, documento).map((c) => ({ rotulo: c.nome, valor: textoDoCampo(c, valores[c.nome] ?? '') })),
    { rotulo: documento.vencimento_tipo === 'data' ? 'Validade' : 'Vencimento', valor: textoVencimento(documento) ?? '' },
    { rotulo: 'Aviso de vencimento', valor: temAviso ? aviso : '' },
    { rotulo: 'Site para renovar', valor: (online && documento.renovar_site_nome) || '' },
    { rotulo: 'Link para renovar', valor: (online && documento.renovar_site_link) || '' },
    ...locais.flatMap((l) => [
      { rotulo: 'Local para renovar', valor: l.local ?? '' },
      { rotulo: 'Endereço', valor: l.endereco ?? '' },
      { rotulo: 'Telefone', valor: l.telefone ?? '' },
    ]),
    ...livres.map((c) => ({ rotulo: c.nome, valor: c.conteudo ?? '' })),
  ].filter((c) => c.valor);
}

/** Documento aberto na lista: tocar num campo copia; um botão só edita o documento inteiro. */
function ExibicaoDocumentoPessoal({ documento, nivel, onEditar }: { documento: Documento; nivel: Nivel; onEditar?: () => void }) {
  const { data: campos, isLoading: carregandoCampos, isError: erroCampos } = useDocumentoCampos(documento.id);
  const { data: locais, isLoading: carregandoLocais } = useDocumentoLocaisRenovacao(documento.id);
  if (carregandoCampos || carregandoLocais) return <p>Carregando…</p>;
  const preenchidos = camposPreenchidos(documento, campos ?? [], locais ?? []);
  return (
    <div className="documentos-item-expandido">
      {erroCampos && !campos ? (
        <p role="alert">Não foi possível carregar os campos.</p>
      ) : preenchidos.length === 0 ? (
        <p className="hierarquia-vazio">Nenhuma informação preenchida ainda.</p>
      ) : (
        <div className="documentos-campos-exibicao">
          {preenchidos.map((c, i) => (
            <CampoCopiavel key={`${c.rotulo}-${i}`} rotulo={c.rotulo} valor={c.valor} />
          ))}
        </div>
      )}
      <ArquivosDocumento documentoId={documento.id} />
      {documento.modelo === 'passaporte' && documento.pessoa_id && <VistosPassaporte pessoaId={documento.pessoa_id} passaporteNumero={documento.numero} nivel={nivel} />}
      {onEditar && nivel >= NIVEL_CRIAR && (
        <div className="documentos-acoes-documento">
          <button type="button" onClick={onEditar}>
            Editar documento
          </button>
        </div>
      )}
    </div>
  );
}

function ItemDocumentoLinha({
  documento,
  tituloExibido,
  renomeacaoPendente,
  incompleto,
  detalhe,
  modoEdicao,
  podeExcluir,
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
  incompleto: boolean;
  /** De quem é o documento em comum. */
  detalhe?: string;
  modoEdicao: boolean;
  podeExcluir: boolean;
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
        {incompleto && <IconePng arquivo="Warnings/UI_Img_DataSnake_Enemy_Mark.png" tamanho={16} titulo="Ainda sem preenchimento" />}
        {tituloExibido}
        {detalhe && <span className="conta-detalhe">{detalhe}</span>}
      </button>
      {modoEdicao && !pendente && (
        <button type="button" className="btn-icone" onClick={onIniciarRenomear} title="Renomear" aria-label={`Renomear ${tituloExibido}`}>
          <IconeFuncao funcao="salvar" />
        </button>
      )}
      {modoEdicao &&
        podeExcluir &&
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

interface EdicaoPessoasProps {
  /** Há renomeações ou exclusões de pessoas esperando o salvar. */
  pessoasPendentes: boolean;
  /** Pergunta antes de excluir pessoas; false cancela o salvamento inteiro. */
  confirmarPessoas: () => Promise<boolean>;
  aplicarPessoas: () => Promise<void>;
  descartarPessoas: () => void;
}

/** Documentos de uma pessoa ou, com `pessoa` null, os em comum. */
function ListaDocumentosPessoa({
  pessoa,
  pessoas,
  nivelPessoa,
  nivelFamilia,
  nivelEmComum,
  abrirDocumentoId,
  modoEdicao,
  onModoEdicao,
  pessoasPendentes,
  confirmarPessoas,
  aplicarPessoas,
  descartarPessoas,
}: {
  pessoa: PessoaDocumentos | null;
  pessoas: PessoaDocumentos[];
  nivelPessoa: Nivel;
  nivelFamilia: Nivel;
  nivelEmComum: (participantes: string[]) => Nivel;
  abrirDocumentoId: string | null;
  modoEdicao: boolean;
  onModoEdicao: (ativo: boolean) => void;
} & EdicaoPessoasProps) {
  const pessoaId = pessoa?.id ?? EM_COMUM;
  const pessoaNome = pessoa?.nome ?? 'Em comum';
  const { data: documentos, isLoading, isError } = useDocumentos('pessoais', pessoaId);
  const { data: emComum } = useDocumentos('pessoais', EM_COMUM);
  const { data: vistos } = useVistos();
  const { data: pendencias } = useDocumentosPendentes();
  const renomear = useRenomearDocumento('pessoais', pessoaId);
  const excluir = useExcluirDocumento('pessoais', pessoaId);
  const reordenar = useReordenarDocumentos('pessoais', pessoaId);
  const { confirmar } = useDialogos();
  const { mostrarToast } = useToast();

  const [busca, setBusca] = useState('');
  const [edicaoAtivaId, setEdicaoAtivaId] = useState<string | null>(null);
  const [rascunhoNome, setRascunhoNome] = useState('');
  const [ordemLocal, setOrdemLocal] = useState<Documento[] | null>(null);
  const [exclusoesPendentes, setExclusoesPendentes] = useState<Set<string>>(new Set());
  const [renomeacoesPendentes, setRenomeacoesPendentes] = useState<Map<string, string>>(new Map());
  const [expandidos, setExpandidos] = useState<Set<string>>(() => new Set(abrirDocumentoId ? [abrirDocumentoId] : []));
  const [salvando, setSalvando] = useState(false);

  const [adicionando, setAdicionando] = useState(false);
  const [preenchendo, setPreenchendo] = useState<Documento[]>([]);
  const [editandoId, setEditandoId] = useState<string | null>(null);

  // Link de um visto (Hoje): abre o passaporte da pessoa assim que a lista chega.
  const [passaporteDoLink, setPassaporteDoLink] = useState(abrirDocumentoId === DOC_PASSAPORTE);
  useEffect(() => {
    if (!passaporteDoLink || !documentos) return;
    setPassaporteDoLink(false);
    setExpandidos((atual) => new Set([...atual, ...documentos.filter((d) => d.modelo === 'passaporte').map((d) => d.id)]));
  }, [passaporteDoLink, documentos]);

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
    onModoEdicao(true);
  }
  /** Sai do modo de edição e descarta tudo o que estava pendente (documentos e pessoas). */
  function limparEdicao() {
    onModoEdicao(false);
    setOrdemLocal(null);
    setExclusoesPendentes(new Set());
    setRenomeacoesPendentes(new Map());
    cancelarEdicaoNome();
    descartarPessoas();
  }
  async function pedirSairModoEdicao() {
    if (temPendencias || pessoasPendentes) {
      const ok = await confirmar({ titulo: 'Descartar as alterações?', mensagem: 'O que você alterou não será salvo.', confirmarRotulo: 'Descartar', perigoso: true });
      if (!ok) return;
    }
    limparEdicao();
  }

  async function salvarAlteracoesLista() {
    if (!temPendencias && !pessoasPendentes) return;
    if (exclusoesPendentes.size > 0) {
      const ok = await confirmar({
        titulo: `Excluir ${exclusoesPendentes.size} documento(s)?`,
        mensagem: 'As informações e anexos desses documentos também serão excluídos. Essa ação não pode ser desfeita.',
        confirmarRotulo: 'Excluir e salvar',
        perigoso: true,
      });
      if (!ok) return;
    }
    if (!(await confirmarPessoas())) return;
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
      await aplicarPessoas();
      mostrarToast('Alterações salvas.');
      limparEdicao();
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

  const nivelDe = (d: Documento): Nivel => (d.participantes ? nivelEmComum(d.participantes) : nivelPessoa);
  // Documento padrão guarda o conteúdo nos campos: a contagem deles vem junto com as pendências.
  const incompletos = new Set((pendencias ?? []).filter((d) => d.area === 'pessoais' && semPreenchimento(d)).map((d) => d.id));
  const nivelLista = pessoa ? nivelPessoa : nivelFamilia;
  const podeEntrarNaEdicao = nivelLista >= NIVEL_CRIAR || nivelFamilia >= NIVEL_CRIAR;
  const documentoEditando = editandoId ? (documentos ?? []).find((d) => d.id === editandoId) : undefined;
  const temPassaporte = (documentos ?? []).some((d) => d.modelo === 'passaporte');
  const vistosSemPassaporte = !!pessoa && !!documentos && !temPassaporte && (vistos ?? []).some((v) => v.pessoa_id === pessoa.id);

  return (
    <div className="documentos-lista-pagina">
      <div className="documentos-busca-linha">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder={pessoa ? `Buscar em ${pessoaNome}…` : 'Buscar nos documentos em comum…'}
          aria-label={pessoa ? `Buscar em ${pessoaNome}` : 'Buscar nos documentos em comum'}
          disabled={haAlteracoesOrdem}
        />
        {nivelLista >= NIVEL_CRIAR && (
          <button type="button" className="botao-adicionar-principal" onClick={() => setAdicionando(true)} disabled={modoEdicao}>
            + Documento
          </button>
        )}
        {podeEntrarNaEdicao && (
          <>
            <button
              type="button"
              className={`btn-icone${modoEdicao ? ' documentos-modo-ativo' : ''}`}
              onClick={() => (modoEdicao ? void pedirSairModoEdicao() : entrarModoEdicao())}
              title={modoEdicao ? 'Sair do modo de edição' : 'Editar (pessoas, ordem e nomes dos documentos)'}
              aria-label={modoEdicao ? 'Sair do modo de edição' : 'Entrar no modo de edição'}
            >
              <IconeFuncao funcao="editar" />
            </button>
            <button
              type="button"
              className="btn-icone"
              onClick={salvarAlteracoesLista}
              disabled={!modoEdicao || !(temPendencias || pessoasPendentes) || salvando}
              title="Salvar alterações"
              aria-label="Salvar alterações"
            >
              <IconeFuncao funcao="salvar" />
            </button>
          </>
        )}
      </div>

      {pessoa && (
        <div className="documentos-icone-pessoa">
          <BotaoIconePessoa pessoa={pessoa} />
          <span className="conta-detalhe">Ícone de {pessoaNome}, usado onde há pouco espaço.</span>
        </div>
      )}

      {isLoading ? (
        <p>Carregando…</p>
      ) : isError && !documentos ? (
        <p role="alert">Não foi possível carregar os documentos. Tente de novo.</p>
      ) : filtrados.length === 0 ? (
        <p className="documentos-vazio">{q ? 'Nenhum resultado.' : pessoa ? `Nenhum documento em ${pessoaNome} ainda.` : 'Nenhum documento em comum ainda.'}</p>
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
                      incompleto={incompletos.has(d.id)}
                      detalhe={d.participantes ? nomesDosParticipantes(d.participantes, pessoas) : undefined}
                      podeExcluir={nivelDe(d) >= NIVEL_EXCLUIR}
                      modoEdicao={modoEdicao && nivelDe(d) >= NIVEL_CRIAR}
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
                    {expandido && <ExibicaoDocumentoPessoal documento={d} nivel={nivelDe(d)} onEditar={pendente ? undefined : () => setEditandoId(d.id)} />}
                  </div>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {vistosSemPassaporte && <VistosPassaporte pessoaId={pessoa.id} passaporteNumero={null} nivel={nivelPessoa} />}

      {adicionando && (
        <AdicionarDocumentoModal
          pessoa={pessoa}
          pessoas={pessoas}
          documentos={[...(documentos ?? []), ...(pessoa ? (emComum ?? []).filter((d) => d.participantes?.includes(pessoa.id)) : [])]}
          nivelEmComum={nivelEmComum}
          onCriados={(criados) => {
            setAdicionando(false);
            setPreenchendo(criados);
          }}
          onFechar={() => setAdicionando(false)}
        />
      )}
      {preenchendo.length > 0 && <PreencherDocumentos documentos={preenchendo} pessoas={pessoas} nivelDe={nivelDe} onFim={() => setPreenchendo([])} />}
      {documentoEditando && (
        <ModalDocumentoPessoal
          key={documentoEditando.id}
          documento={documentoEditando}
          pessoas={pessoas}
          nivel={nivelDe(documentoEditando)}
          onSalvo={() => setEditandoId(null)}
          onFechar={() => setEditandoId(null)}
        />
      )}
    </div>
  );
}

/** Documentos, em comum e vistos dentro do prazo de aviso. */
function ResumoVencimentos({ pessoas, onSelecionar }: { pessoas: PessoaDocumentos[]; onSelecionar: (aba: string) => void }) {
  const { data: documentos } = useProximosVencimentosPessoais();
  const { data: vistos } = useVistos();
  const itens = useMemo(() => proximosVencimentos(documentos ?? [], vistos ?? [], pessoas, hojeIso()), [documentos, vistos, pessoas]);
  if (itens.length === 0) return null;
  return (
    <div className="documentos-resumo-vencimentos">
      <h3>Vencendo em breve</h3>
      <ul>
        {itens.map((item) => (
          <li key={item.id}>
            <button type="button" className="documentos-resumo-item" onClick={() => onSelecionar(item.aba)}>
              <strong>{item.quem}</strong> · {item.titulo}: {textoPrazo(item.diasRestantes, item.data)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AbasPessoas({
  pessoas,
  mostraEmComum,
  podeCriar,
  podeRenomear,
  podeExcluir,
  pessoaAtualId,
  modoEdicao,
  renomeacoes,
  exclusoes,
  onSelecionar,
  onCriar,
  onRenomear,
  onMarcarExclusao,
  onDesfazerExclusao,
}: {
  pessoas: PessoaDocumentos[];
  mostraEmComum: boolean;
  podeCriar: boolean;
  podeRenomear: (p: PessoaDocumentos) => boolean;
  podeExcluir: (p: PessoaDocumentos) => boolean;
  pessoaAtualId: string | null;
  modoEdicao: boolean;
  renomeacoes: Map<string, string>;
  exclusoes: Set<string>;
  onSelecionar: (id: string) => void;
  onCriar: () => void;
  onRenomear: (p: PessoaDocumentos, nome: string) => void;
  onMarcarExclusao: (p: PessoaDocumentos) => void;
  onDesfazerExclusao: (p: PessoaDocumentos) => void;
}) {
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState('');

  function nomeExibido(p: PessoaDocumentos): string {
    return renomeacoes.get(p.id) ?? p.nome;
  }
  function iniciarRenomear(p: PessoaDocumentos) {
    setEditandoId(p.id);
    setRascunho(nomeExibido(p));
  }
  function cancelarRenomear() {
    setEditandoId(null);
    setRascunho('');
  }
  function confirmarRenomear(p: PessoaDocumentos) {
    const novo = rascunho.trim();
    cancelarRenomear();
    if (!novo || novo === nomeExibido(p)) return;
    onRenomear(p, novo);
  }
  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>, p: PessoaDocumentos) {
    if (e.key === 'Enter') {
      e.preventDefault();
      confirmarRenomear(p);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelarRenomear();
    }
  }

  return (
    <nav className="app-nav documentos-abas-pessoa">
      {pessoas.map((p) =>
        modoEdicao ? (
          <span key={p.id} className={`documentos-pessoa-editando${exclusoes.has(p.id) ? ' documentos-item-pendente' : ''}${renomeacoes.has(p.id) ? ' documentos-item-renomeado' : ''}`}>
            {editandoId === p.id ? (
              <input
                value={rascunho}
                onChange={(e) => setRascunho(e.target.value)}
                onKeyDown={(e) => handleKeyDown(e, p)}
                autoFocus
                aria-label={`Renomear ${nomeExibido(p)}`}
              />
            ) : (
              <button type="button" onClick={() => iniciarRenomear(p)} disabled={exclusoes.has(p.id) || !podeRenomear(p)} title={`Renomear ${nomeExibido(p)}`}>
                <IconePessoa pessoa={p} />
                {nomeExibido(p)}
              </button>
            )}
            {exclusoes.has(p.id) ? (
              <button type="button" className="documentos-btn-desfazer" onClick={() => onDesfazerExclusao(p)} title={`Desfazer exclusão de ${p.nome}`}>
                Desfazer
              </button>
            ) : podeExcluir(p) && (
              <button type="button" className="btn-icone btn-icone-perigo" onClick={() => onMarcarExclusao(p)} title={`Excluir ${nomeExibido(p)}`} aria-label={`Excluir ${nomeExibido(p)}`}>
                <IconeFuncao funcao="excluir" />
              </button>
            )}
          </span>
        ) : (
          <button key={p.id} type="button" className={`documentos-aba-pessoa${pessoaAtualId === p.id ? ' active' : ''}`} onClick={() => onSelecionar(p.id)}>
            <IconePessoa pessoa={p} />
            {p.nome}
          </button>
        )
      )}
      {mostraEmComum && (
        <button type="button" className={`documentos-aba-pessoa${pessoaAtualId === EM_COMUM ? ' active' : ''}`} onClick={() => onSelecionar(EM_COMUM)} disabled={modoEdicao}>
          Em comum
        </button>
      )}
      {podeCriar && !modoEdicao && (
        <button type="button" className="documentos-aba-pessoa" onClick={onCriar} title="Adicionar pessoa à família">
          + Pessoa
        </button>
      )}
    </nav>
  );
}

export function DocumentosPessoaisPage() {
  // Só as pessoas que este login enxerga; o que dá para fazer depende do nível de acesso (migration 0041).
  const { pessoas: todas, visiveis: pessoas, quem, nivelFamilia, nivelDe, nivelEmComum, isLoading, isError } = useAcessoFamilia();
  const { data: emComum } = useDocumentos('pessoais', EM_COMUM);
  const renomearPessoa = useRenomearPessoaDocumentos();
  const excluirPessoa = useExcluirPessoaDocumentos();
  const { confirmar } = useDialogos();
  const [parametros] = useSearchParams();
  const pessoaDoLink = parametros.get('pessoa');
  const documentoDoLink = parametros.get('doc');
  const [pessoaAtualId, setPessoaAtualId] = useState<string | null>(pessoaDoLink);
  const [criandoPessoa, setCriandoPessoa] = useState(false);
  const [preenchendo, setPreenchendo] = useState<Documento[]>([]);
  const [modoEdicao, setModoEdicao] = useState(false);
  const [renomeacoes, setRenomeacoes] = useState<Map<string, string>>(new Map());
  const [exclusoes, setExclusoes] = useState<Set<string>>(new Set());

  const mostraEmComum = (emComum ?? []).length > 0 || (nivelFamilia >= NIVEL_CRIAR && todas.length > 1);

  useEffect(() => {
    if (pessoas.length === 0) return;
    if (pessoaAtualId === EM_COMUM || pessoas.some((p) => p.id === pessoaAtualId)) return;
    setPessoaAtualId(pessoas[0].id);
  }, [pessoas, pessoaAtualId]);

  function renomearPendente(p: PessoaDocumentos, nome: string) {
    setRenomeacoes((atual) => {
      const novo = new Map(atual);
      if (nome === p.nome) novo.delete(p.id);
      else novo.set(p.id, nome);
      return novo;
    });
  }
  function marcarExclusaoPessoa(p: PessoaDocumentos) {
    setExclusoes((atual) => new Set(atual).add(p.id));
  }
  function desfazerExclusaoPessoa(p: PessoaDocumentos) {
    setExclusoes((atual) => {
      const novo = new Set(atual);
      novo.delete(p.id);
      return novo;
    });
  }
  async function confirmarPessoas(): Promise<boolean> {
    if (exclusoes.size === 0) return true;
    return confirmar({
      titulo: `Excluir ${exclusoes.size} pessoa(s)?`,
      mensagem: 'Isso apaga também os documentos, vistos e anexos dessas pessoas. Os documentos em comum continuam com quem mais participa deles. Essa ação não pode ser desfeita.',
      confirmarRotulo: 'Excluir e salvar',
      perigoso: true,
    });
  }
  async function aplicarPessoas() {
    for (const [id, nome] of renomeacoes) {
      if (exclusoes.has(id)) continue;
      await renomearPessoa.mutateAsync({ id, nome });
    }
    for (const id of exclusoes) {
      await excluirPessoa.mutateAsync(id);
    }
  }
  function descartarPessoas() {
    setRenomeacoes(new Map());
    setExclusoes(new Set());
  }

  const pessoaAtual = pessoas.find((p) => p.id === pessoaAtualId) ?? null;
  const nivelNoDocumento = (d: Documento): Nivel => {
    if (d.participantes) return nivelEmComum(d.participantes);
    const dono = todas.find((p) => p.id === d.pessoa_id);
    return dono ? nivelDe(dono) : 0;
  };

  return (
    <div>
      <ResumoVencimentos pessoas={todas} onSelecionar={setPessoaAtualId} />
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p className="hierarquia-vazio">Não foi possível carregar as pessoas. Tente de novo.</p>
      ) : (
        <AbasPessoas
          pessoas={pessoas}
          mostraEmComum={mostraEmComum}
          podeCriar={nivelFamilia >= NIVEL_CRIAR}
          podeRenomear={(p) => podeEditarCadastro(p, todas, quem)}
          podeExcluir={(p) => podeExcluirCadastro(p, todas, quem)}
          pessoaAtualId={pessoaAtualId}
          modoEdicao={modoEdicao}
          renomeacoes={renomeacoes}
          exclusoes={exclusoes}
          onSelecionar={setPessoaAtualId}
          onCriar={() => setCriandoPessoa(true)}
          onRenomear={renomearPendente}
          onMarcarExclusao={marcarExclusaoPessoa}
          onDesfazerExclusao={desfazerExclusaoPessoa}
        />
      )}
      {(pessoaAtual || (pessoaAtualId === EM_COMUM && !isLoading && !isError)) && (
        <ListaDocumentosPessoa
          key={pessoaAtual?.id ?? EM_COMUM}
          pessoa={pessoaAtual}
          pessoas={todas}
          nivelPessoa={pessoaAtual ? nivelDe(pessoaAtual) : nivelFamilia}
          nivelFamilia={nivelFamilia}
          nivelEmComum={nivelEmComum}
          abrirDocumentoId={pessoaAtualId === pessoaDoLink ? documentoDoLink : null}
          modoEdicao={modoEdicao}
          onModoEdicao={setModoEdicao}
          pessoasPendentes={renomeacoes.size > 0 || exclusoes.size > 0}
          confirmarPessoas={confirmarPessoas}
          aplicarPessoas={aplicarPessoas}
          descartarPessoas={descartarPessoas}
        />
      )}
      {!isLoading && !isError && pessoas.length === 0 && <p className="hierarquia-vazio">Nenhuma pessoa para mostrar ainda.</p>}
      {criandoPessoa && (
        <AdicionarPessoaModal
          pessoas={todas}
          onCriada={(pessoa, documentos) => {
            setCriandoPessoa(false);
            setPessoaAtualId(pessoa.id);
            setPreenchendo(documentos);
          }}
          onFechar={() => setCriandoPessoa(false)}
        />
      )}
      {preenchendo.length > 0 && <PreencherDocumentos documentos={preenchendo} pessoas={todas} nivelDe={nivelNoDocumento} onFim={() => setPreenchendo([])} />}
    </div>
  );
}
