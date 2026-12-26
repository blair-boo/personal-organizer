import { useState, type FormEvent } from 'react';
import { BotaoSalvarModal, ModalBase } from '../../components/ModalBase';
import { IconeFuncao } from '../../components/IconeUso';
import { useDialogos } from '../../components/Dialogo';
import { useToast } from '../../components/Toast';
import { mensagemDeErro } from '../../lib/erros';
import { copiarConteudo } from '../../lib/clipboard';
import {
  useAtualizarPessoasFeed,
  useCalendarioFeeds,
  useCriarCalendarioFeed,
  useExcluirCalendarioFeed,
  useGerarNovoTokenFeed,
  useRenomearCalendarioFeed,
  urlFeedCalendario,
} from '../../hooks/useCalendarioDocumentos';
import { useAcessoFamilia } from '../../hooks/useDocumentos';
import type { CalendarioFeed, PessoaDocumentos } from '../../types';

function nomesPessoas(feed: CalendarioFeed): string {
  const quem = feed.pessoas.length === 0 ? 'Todas as pessoas' : feed.pessoas.map((p) => p.nome).join(', ');
  const extras = [feed.incluir_gatos ? 'gatos' : '', feed.incluir_tarefas ? 'tarefas' : '', feed.incluir_iptu ? 'IPTU' : ''].filter(Boolean);
  return extras.length > 0 ? `${quem} + ${extras.join(' + ')}` : quem;
}

function FormularioFeed({
  inicial,
  pessoas,
  onSalvar,
  salvando,
}: {
  inicial: { nome: string; pessoaIds: string[]; incluirGatos: boolean; incluirTarefas: boolean; incluirIptu: boolean };
  pessoas: PessoaDocumentos[];
  onSalvar: (dados: { nome: string; pessoaIds: string[]; incluirGatos: boolean; incluirTarefas: boolean; incluirIptu: boolean }) => void;
  salvando: boolean;
}) {
  const [nome, setNome] = useState(inicial.nome);
  const [todas, setTodas] = useState(inicial.pessoaIds.length === 0);
  const [incluirGatos, setIncluirGatos] = useState(inicial.incluirGatos);
  const [incluirTarefas, setIncluirTarefas] = useState(inicial.incluirTarefas);
  const [incluirIptu, setIncluirIptu] = useState(inicial.incluirIptu);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set(inicial.pessoaIds));

  function alternarPessoa(id: string) {
    setSelecionadas((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (salvando || !nome.trim() || (!todas && selecionadas.size === 0 && !incluirGatos && !incluirTarefas && !incluirIptu)) return;
    onSalvar({ nome: nome.trim(), pessoaIds: todas ? [] : [...selecionadas], incluirGatos, incluirTarefas, incluirIptu });
  }

  return (
    <form id="form-modal" onSubmit={handleSubmit}>
      <label>
        Nome
        <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} data-autofocus required />
      </label>
      <label className="calendario-checkbox-linha">
        <input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} />
        Todas as pessoas
      </label>
      {!todas && (
        <div className="calendario-pessoas-lista">
          {pessoas.map((p) => (
            <label key={p.id} className="calendario-checkbox-linha">
              <input type="checkbox" checked={selecionadas.has(p.id)} onChange={() => alternarPessoa(p.id)} />
              {p.nome}
            </label>
          ))}
          {pessoas.length === 0 && <p className="hierarquia-vazio">Nenhuma pessoa cadastrada em Documentos ainda.</p>}
        </div>
      )}
      <label className="calendario-checkbox-linha">
        <input type="checkbox" checked={incluirGatos} onChange={(e) => setIncluirGatos(e.target.checked)} />
        Incluir as próximas vacinas e vermífugos dos gatos
      </label>
      <label className="calendario-checkbox-linha">
        <input type="checkbox" checked={incluirTarefas} onChange={(e) => setIncluirTarefas(e.target.checked)} />
        Incluir as próximas tarefas (menos as diárias e semanais)
      </label>
      <label className="calendario-checkbox-linha">
        <input type="checkbox" checked={incluirIptu} onChange={(e) => setIncluirIptu(e.target.checked)} />
        Incluir IPTU (parcelas em aberto)
      </label>
    </form>
  );
}

export function CalendarioPage() {
  const { data: feeds, isLoading } = useCalendarioFeeds();
  // Só as pessoas que este login enxerga: o link nunca mostra documentos de outra (calendario_escopo no banco).
  const { visiveis: pessoas } = useAcessoFamilia();
  const criar = useCriarCalendarioFeed();
  const atualizarPessoas = useAtualizarPessoasFeed();
  const renomear = useRenomearCalendarioFeed();
  const gerarNovoToken = useGerarNovoTokenFeed();
  const excluir = useExcluirCalendarioFeed();
  const { confirmar } = useDialogos();
  const { mostrarToast } = useToast();

  const [modalAberto, setModalAberto] = useState(false);
  const [feedEditando, setFeedEditando] = useState<CalendarioFeed | null>(null);
  const [salvando, setSalvando] = useState(false);

  function abrirNovo() {
    setFeedEditando(null);
    setModalAberto(true);
  }

  function abrirEdicao(feed: CalendarioFeed) {
    setFeedEditando(feed);
    setModalAberto(true);
  }

  async function salvar(dados: { nome: string; pessoaIds: string[]; incluirGatos: boolean; incluirTarefas: boolean; incluirIptu: boolean }) {
    setSalvando(true);
    try {
      if (feedEditando) {
        if (dados.nome !== feedEditando.nome) {
          await renomear.mutateAsync({ id: feedEditando.id, nome: dados.nome });
        }
        await atualizarPessoas.mutateAsync({ feedId: feedEditando.id, pessoaIds: dados.pessoaIds, incluirGatos: dados.incluirGatos, incluirTarefas: dados.incluirTarefas, incluirIptu: dados.incluirIptu });
      } else {
        await criar.mutateAsync(dados);
      }
      mostrarToast('Link salvo.');
      setModalAberto(false);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    } finally {
      setSalvando(false);
    }
  }

  async function copiarLink(feed: CalendarioFeed) {
    await copiarConteudo(urlFeedCalendario(feed.token), mostrarToast, `link de ${feed.nome}`);
  }

  async function handleGerarNovoToken(feed: CalendarioFeed) {
    const ok = await confirmar({
      titulo: `Gerar nova URL pra "${feed.nome}"?`,
      mensagem: 'O link atual desse link para de funcionar. Quem já assinou precisa assinar de novo com a URL nova.',
      confirmarRotulo: 'Gerar nova URL',
      perigoso: true,
    });
    if (!ok) return;
    try {
      await gerarNovoToken.mutateAsync(feed.id);
      mostrarToast('Nova URL gerada.');
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  async function handleExcluir(feed: CalendarioFeed) {
    const ok = await confirmar({
      titulo: `Excluir o link "${feed.nome}"?`,
      mensagem: 'Quem já assinou esse link para de receber atualizações dele. Essa ação não pode ser desfeita.',
      confirmarRotulo: 'Excluir',
      perigoso: true,
    });
    if (!ok) return;
    try {
      await excluir.mutateAsync(feed.id);
      mostrarToast('Link excluído.');
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <div className="settings-secao">
      <h2>Calendário</h2>
      <p className="settings-secao-ajuda">
        Links de assinatura (.ics) com os vencimentos de Documentos Pessoais, as próximas vacinas e vermífugos dos gatos, as próximas tarefas e as parcelas do IPTU, pro Calendário do iPhone ou Google
        Calendar. Cada link pode trazer todo mundo ou só pessoas específicas, e dá pra mudar quem está incluído
        depois sem trocar a URL, ou gerar uma URL nova se precisar invalidar a antiga.
      </p>
      <div className="hierarquia-topo">
        <button type="button" onClick={abrirNovo}>
          + Novo link
        </button>
      </div>
      {isLoading ? (
        <p>Carregando…</p>
      ) : (
        <ul className="lista-contas">
          {(feeds ?? []).map((feed) => (
            <li key={feed.id}>
              <div>
                <strong>{feed.nome}</strong>
                <span className="conta-detalhe">{nomesPessoas(feed)}</span>
              </div>
              <div className="hierarquia-item-acoes">
                <button type="button" onClick={() => copiarLink(feed)}>
                  Copiar link
                </button>
                <button type="button" onClick={() => abrirEdicao(feed)}>
                  Editar
                </button>
                <button type="button" onClick={() => handleGerarNovoToken(feed)}>
                  Gerar nova URL
                </button>
                <button
                  type="button"
                  className="btn-icone btn-icone-perigo"
                  onClick={() => handleExcluir(feed)}
                  title={`Excluir ${feed.nome}`}
                  aria-label={`Excluir ${feed.nome}`}
                >
                  <IconeFuncao funcao="excluir" />
                </button>
              </div>
            </li>
          ))}
          {feeds?.length === 0 && <p className="hierarquia-vazio">Nenhum link criado ainda.</p>}
        </ul>
      )}
      <ModalBase
        aberto={modalAberto}
        rotulo={feedEditando ? feedEditando.nome : 'Novo link'}
        onFechar={() => setModalAberto(false)}
        classe="modal-edicao"
      titulo={feedEditando ? 'Editar link' : 'Novo link'}
      rodape={
        <>
          <BotaoSalvarModal form="form-modal" salvando={salvando} />
        </>
      }
    >
        <FormularioFeed
          key={feedEditando?.id ?? 'novo'}
          inicial={
            feedEditando
              ? { nome: feedEditando.nome, pessoaIds: feedEditando.pessoas.map((p) => p.id), incluirGatos: feedEditando.incluir_gatos, incluirTarefas: feedEditando.incluir_tarefas, incluirIptu: feedEditando.incluir_iptu }
              : { nome: '', pessoaIds: [], incluirGatos: true, incluirTarefas: false, incluirIptu: false }
          }
          pessoas={pessoas ?? []}
          onSalvar={salvar}
          salvando={salvando}
        />
      </ModalBase>
    </div>
  );
}
