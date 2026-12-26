import { useMemo } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { EM_COMUM, useDocumentosPendentes, useDocumentosPessoas } from '../../hooks/useDocumentos';
import { useAvisosParcelas } from '../../hooks/useParcelas';
import { useVistos } from '../../hooks/useVistos';
import { useContas } from '../../hooks/useContas';
import { useLancamentosParcelados, useLancamentosPeriodo } from '../../hooks/useResumoFinanceiro';
import { useHistoricoTarefas } from '../../hooks/useTarefasHistorico';
import { useTarefasManutencao } from '../../hooks/useTarefasManutencao';
import { usePermissoes } from '../../hooks/usePermissoes';
import { useProximasDatasGatos } from '../../hooks/useProximasDatasGatos';
import { competenciaAtual, competenciaParaData, hojeIso, somarDias, ultimoDiaDaCompetencia } from '../../lib/datas';
import { DOC_PASSAPORTE } from '../../lib/documentosPendentes';
import { lancamentosDoEscopo, type EscopoFinancas } from '../../lib/financas';
import { tarefaAtrasada } from '../../lib/historicoTarefa';
import { proximaExecucao } from '../../lib/manutencao';
import { comprasParceladasEmAndamento, idsFeitasNoDia, proximosDias, tarefasPorPessoa, type EventoProximo } from '../../lib/painelHoje';
import { tituloDoVisto } from '../../lib/vencimentos';
import { participantesDasTarefas, pessoasDasTarefas } from '../../lib/responsaveis';

/** Tarefas do Hoje por pessoa, com os totais dos cartões. Usado pelo cartão e pela seção de Tarefas. */
export function useTarefasDoHoje() {
  const tarefas = useTarefasManutencao();
  const { data: pessoas } = useDocumentosPessoas();
  const hoje = hojeIso();
  const individuais = useMemo(() => pessoasDasTarefas(pessoas ?? [], tarefas.data ?? []), [pessoas, tarefas.data]);
  const participantes = useMemo(() => participantesDasTarefas(pessoas ?? []), [pessoas]);
  const { data: historico } = useHistoricoTarefas();
  const feitasHoje = useMemo(() => idsFeitasNoDia(historico ?? [], hoje), [historico, hoje]);
  const grupos = useMemo(() => tarefasPorPessoa(tarefas.data ?? [], individuais, participantes, hoje, feitasHoje), [tarefas.data, individuais, participantes, hoje, feitasHoje]);
  const totalAtrasadas = useMemo(() => (tarefas.data ?? []).filter((t) => t.ativo && !feitasHoje.has(t.id) && tarefaAtrasada(t, hoje)).length, [tarefas.data, hoje, feitasHoje]);
  const totalConcluidas = useMemo(() => new Set(grupos.flatMap((g) => g.concluidas.map((t) => t.id))).size, [grupos]);
  const totalParaHoje = useMemo(() => new Set(grupos.flatMap((g) => g.paraHoje.map((t) => t.id))).size, [grupos]);
  return { grupos, individuais, participantes, totalAtrasadas, totalParaHoje, totalConcluidas, carregando: tarefas.isLoading, erro: tarefas.isError };
}

/** Tarefas feitas no mês atual (cada execução conta uma vez). */
export function useFeitasNoMes(): number {
  const { data: historico } = useHistoricoTarefas();
  const mes = competenciaAtual();
  return (historico ?? []).filter((h) => h.data_execucao.slice(0, 7) === mes).length;
}

/** Lançamentos do mês atual no escopo pedido (eu ou Conjunto), já filtrados como nas telas de Finanças. */
export function useLancamentosDoMesHoje(escopo: EscopoFinancas) {
  const meuId = useAuth().session?.user.id;
  const mes = competenciaAtual();
  const consulta = useLancamentosPeriodo(competenciaParaData(mes), ultimoDiaDaCompetencia(mes));
  const { data: contas } = useContas();
  const lancamentos = useMemo(() => lancamentosDoEscopo(consulta.data ?? [], contas ?? [], escopo, meuId), [consulta.data, contas, escopo, meuId]);
  return { lancamentos, contas: contas ?? [], meuId, mes, carregando: consulta.isLoading, erro: consulta.isError };
}

/** Parcelamentos de quem está logado: compras em andamento e quanto as parcelas somam no mês atual. */
export function useParcelamentosHoje() {
  const meuId = useAuth().session?.user.id;
  const consulta = useLancamentosParcelados();
  const { data: contas } = useContas();
  const mes = competenciaAtual();
  return useMemo(() => {
    const meus = lancamentosDoEscopo(consulta.data ?? [], contas ?? [], { tipo: 'eu' }, meuId);
    const totalNoMes = meus.filter((l) => !!l.parcela_total && l.data.slice(0, 7) === mes).reduce((soma, l) => soma + (l.tipo === 'saida' ? l.valor : -l.valor), 0);
    return { compras: comprasParceladasEmAndamento(meus), totalNoMes, mes, carregando: consulta.isLoading, erro: consulta.isError };
  }, [consulta.data, consulta.isLoading, consulta.isError, contas, meuId, mes]);
}

const DIAS_A_FRENTE = 7;

/** Tarefas, vacinas e vermífugos dos gatos e vencimentos de documentos e de parcelas do IPTU de amanhã até daqui a 7 dias, por dia (só do que a pessoa pode ver). */
export function useProximosSeteDias() {
  const { podeVer } = usePermissoes();
  const tarefas = useTarefasManutencao();
  const gatos = useProximasDatasGatos();
  const documentos = useDocumentosPendentes();
  const { data: vistos } = useVistos();
  const { emAberto: parcelas } = useAvisosParcelas();
  const hoje = hojeIso();
  const ate = somarDias(hoje, DIAS_A_FRENTE);
  const veTarefas = podeVer('apartamento:tarefas');
  const veGatos = podeVer('documentos:gatos');
  const vePessoais = podeVer('documentos:pessoais');
  const veApartamento = podeVer('documentos:apartamento');
  const dias = useMemo(() => {
    const eventos: EventoProximo[] = [];
    if (veTarefas) {
      for (const t of tarefas.data ?? []) if (t.ativo) eventos.push({ data: proximaExecucao(t), tipo: 'tarefa', titulo: t.nome, para: '/apartamento/tarefas' });
    }
    if (veGatos) for (const g of gatos) eventos.push({ data: g.data, tipo: 'gato', titulo: `${g.gatoNome}: ${g.titulo}`, para: '/documentos/gatos' });
    for (const d of documentos.data ?? []) {
      if (!d.vencimento_calculada) continue;
      if (d.area === 'pessoais' && vePessoais) {
        eventos.push({ data: d.vencimento_calculada, tipo: 'documento', titulo: `${d.titulo} vence`, para: `/documentos/pessoais?pessoa=${d.pessoa_id ?? EM_COMUM}&doc=${d.id}` });
      } else if (d.area === 'apartamento' && veApartamento) {
        eventos.push({ data: d.vencimento_calculada, tipo: 'documento', titulo: `${d.titulo} vence`, para: '/apartamento/documentos' });
      }
    }
    for (const p of parcelas) eventos.push({ data: p.parcela.vencimento, tipo: 'documento', titulo: `${p.titulo} vence`, para: '/apartamento/documentos' });
    if (vePessoais) {
      for (const v of vistos ?? []) {
        if (v.validade) eventos.push({ data: v.validade, tipo: 'documento', titulo: `Visto ${tituloDoVisto(v)} vence`, para: `/documentos/pessoais?pessoa=${v.pessoa_id}&doc=${DOC_PASSAPORTE}` });
      }
    }
    return proximosDias(eventos, hoje, ate);
  }, [veTarefas, veGatos, vePessoais, veApartamento, tarefas.data, gatos, documentos.data, vistos, parcelas, hoje, ate]);
  return { dias, total: dias.reduce((n, d) => n + d.eventos.length, 0), carregando: tarefas.isLoading || documentos.isLoading, erro: tarefas.isError || documentos.isError };
}
