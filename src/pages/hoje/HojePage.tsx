import { useMemo, useState } from 'react';
import { useDialogos } from '../../components/Dialogo';
import { IconeFuncao } from '../../components/IconeUso';
import { useToast } from '../../components/Toast';
import { useHojePreferencias, useSalvarHojePreferencias } from '../../hooks/useHojePreferencias';
import { usePermissoes } from '../../hooks/usePermissoes';
import { usePessoaLogada } from '../../hooks/usePessoaLogada';
import { useHistoricoTarefas, useRegistrarExecucaoTarefa } from '../../hooks/useTarefasHistorico';
import { formatarData, hojeIso } from '../../lib/datas';
import { mensagemDeErro } from '../../lib/erros';
import { dataPrevistaDaTarefa, tarefaAtrasada } from '../../lib/historicoTarefa';
import { assuntoVisivel, blocosIguais, blocosPadraoHoje, mostraCartao, mostraSecao } from '../../lib/painelHoje';
import { pessoasPadraoDaExecucao } from '../../lib/responsaveis';
import type { BaseProximaExecucao, BlocoHoje, TarefaManutencao } from '../../types';
import { FeitaHojeModal } from '../apartamento/FeitaHojeModal';
import { CartaoDoAssunto } from './CartoesHoje';
import { useTarefasDoHoje } from './dadosHoje';
import { EditorHoje } from './EditorHoje';
import { SecaoDoAssunto } from './SecoesHoje';

/**
 * Painel inicial. Cada login escolhe, pela vassoura, quais assuntos aparecem, em que ordem e
 * como (cartão pequeno no topo, seção com detalhes, os dois ou nada). Sem escolha salva, vale o padrão.
 */
export function HojePage() {
  const preferencias = useHojePreferencias();
  const salvarPreferencias = useSalvarHojePreferencias();
  const { podeVer, podeEditar } = usePermissoes();
  const editaTarefas = podeEditar('apartamento:tarefas');
  const { individuais, participantes } = useTarefasDoHoje();
  const { data: historico } = useHistoricoTarefas();
  const registrarExecucao = useRegistrarExecucaoTarefa();
  const pessoaLogada = usePessoaLogada();
  const { mostrarToast } = useToast();
  const { confirmar } = useDialogos();
  const [feitaHoje, setFeitaHoje] = useState<{ tarefa: TarefaManutencao; dataPrevistaAtrasada: string | null } | null>(null);
  const [rascunho, setRascunho] = useState<BlocoHoje[] | null>(null);
  const [salvando, setSalvando] = useState(false);
  const hoje = hojeIso();

  const salvos = useMemo(() => preferencias.data ?? blocosPadraoHoje(), [preferencias.data]);
  const blocos = rascunho ?? salvos;
  const visiveis = useMemo(() => blocos.filter((b) => assuntoVisivel(b.chave, podeVer)), [blocos, podeVer]);
  const modoEdicao = rascunho !== null;
  const temPendencias = modoEdicao && !blocosIguais(rascunho, salvos);
  const comCartao = visiveis.filter((b) => mostraCartao(b.modo));
  const comSecao = visiveis.filter((b) => mostraSecao(b.modo));

  function alternarModoEdicao() {
    setRascunho((atual) => (atual ? null : salvos));
  }

  async function salvarArrumacao() {
    if (!rascunho || !temPendencias) return;
    const ok = await confirmar({
      titulo: 'Salvar a arrumação do Hoje?',
      mensagem: 'Vale para o seu login, em todos os aparelhos.',
      confirmarRotulo: 'Salvar',
    });
    if (!ok) return;
    setSalvando(true);
    try {
      await salvarPreferencias.mutateAsync(rascunho);
      mostrarToast('Arrumação do Hoje salva.');
      setRascunho(null);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    } finally {
      setSalvando(false);
    }
  }

  /** Atrasada: pergunta de onde conta a próxima. Em dia: pergunta só quem fez. Mesmo fluxo da tela de Tarefas. */
  function tratarMarcarFeita(tarefa: TarefaManutencao) {
    if ((historico ?? []).some((e) => e.tarefa_id === tarefa.id && e.data_execucao === hoje)) {
      mostrarToast('Esta tarefa já foi marcada como feita hoje.', 'info');
      return;
    }
    const prevista = dataPrevistaDaTarefa(tarefa);
    setFeitaHoje({ tarefa, dataPrevistaAtrasada: prevista && tarefaAtrasada(tarefa, hoje) ? prevista : null });
  }

  async function registrarFeita(tarefa: TarefaManutencao, base: BaseProximaExecucao, pessoaIds: string[]) {
    try {
      const resultado = await registrarExecucao.mutateAsync({ tarefaId: tarefa.id, dataExecucao: hoje, dataPrevista: dataPrevistaDaTarefa(tarefa), base, pessoaIds });
      mostrarToast(resultado === 'enfileirada' ? 'Marcada como feita hoje. Será enviada quando houver internet.' : 'Marcada como feita hoje.');
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  if (preferencias.isLoading) return <p>Carregando…</p>;

  return (
    <div className="hoje">
      <div className="hoje-titulo-linha">
        <h2 className="hoje-titulo">Hoje, {formatarData(hoje)}</h2>
        <button
          type="button"
          className={`btn-icone${modoEdicao ? ' categorias-modo-ativo' : ''}`}
          onClick={alternarModoEdicao}
          aria-pressed={modoEdicao}
          title={modoEdicao ? 'Sair da arrumação sem salvar' : 'Arrumar o Hoje (o que aparece e em que ordem)'}
          aria-label={modoEdicao ? 'Sair da arrumação sem salvar' : 'Arrumar o Hoje'}
        >
          <IconeFuncao funcao="editar" />
        </button>
        <button
          type="button"
          className="btn-icone"
          onClick={() => void salvarArrumacao()}
          disabled={!temPendencias || salvando}
          title="Salvar a arrumação do Hoje"
          aria-label="Salvar a arrumação do Hoje"
        >
          <IconeFuncao funcao="salvar" />
        </button>
      </div>

      {preferencias.isError && <p className="hierarquia-vazio">Não foi possível carregar a sua arrumação do Hoje. Mostrando o padrão.</p>}

      {modoEdicao && <EditorHoje blocos={blocos} visiveis={visiveis} onChange={setRascunho} />}

      {comCartao.length > 0 && (
        <div className="hoje-resumo">
          {comCartao.map((b) => (
            <CartaoDoAssunto key={b.chave} chave={b.chave} />
          ))}
        </div>
      )}

      {comSecao.map((b) => (
        <SecaoDoAssunto key={b.chave} chave={b.chave} onFeita={editaTarefas ? tratarMarcarFeita : undefined} />
      ))}

      {comCartao.length === 0 && comSecao.length === 0 && <p className="hierarquia-vazio">Nada escolhido para aparecer aqui. Use a vassoura para arrumar o Hoje.</p>}

      {feitaHoje && (
        <FeitaHojeModal
          tarefa={feitaHoje.tarefa}
          dataPrevistaAtrasada={feitaHoje.dataPrevistaAtrasada}
          hoje={hoje}
          pessoas={individuais}
          padrao={pessoasPadraoDaExecucao(feitaHoje.tarefa, participantes, pessoaLogada?.id ?? null)}
          onCancelar={() => setFeitaHoje(null)}
          onConfirmar={({ base, pessoaIds }) => {
            const { tarefa } = feitaHoje;
            setFeitaHoje(null);
            void registrarFeita(tarefa, base, pessoaIds);
          }}
        />
      )}
    </div>
  );
}
