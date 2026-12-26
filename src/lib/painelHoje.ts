import { coberturaPorItem } from './garantias';
import { tarefaAtrasada } from './historicoTarefa';
import { proximaExecucao } from './manutencao';
import { semResponsavel, tarefaDaPessoa } from './responsaveis';
import type { BlocoHoje, ChaveAssuntoHoje, Conta, HistoricoPessoa, HistoricoTarefa, Item, ItemGarantia, Lancamento, ModoBlocoHoje, PessoaDocumentos, Projeto, TarefaManutencao } from '../types';

export interface TarefasDeUmaPessoa {
  /** Id da pessoa, ou 'sem' para as tarefas sem responsável. */
  chave: string;
  nome: string;
  atrasadas: TarefaManutencao[];
  /** A próxima execução é hoje (as atrasadas não repetem aqui). */
  paraHoje: TarefaManutencao[];
  /** Feitas hoje (não entram nas atrasadas nem nas de hoje). */
  concluidas: TarefaManutencao[];
}

/**
 * Tarefas atrasadas e de hoje, por pessoa. A dividida (qualquer um ou juntos) aparece
 * para cada participante; a sem responsável vai para o grupo "Sem responsável" (só aparece
 * se tiver alguma). Pessoas sem nada pendente também aparecem, com listas vazias.
 * As feitas hoje (`feitasHoje`, ids) vão para `concluidas`, nunca para as pendentes.
 */
export function tarefasPorPessoa(
  tarefas: TarefaManutencao[],
  pessoas: PessoaDocumentos[],
  participantes: string[],
  hoje: string,
  feitasHoje: ReadonlySet<string> = new Set()
): TarefasDeUmaPessoa[] {
  const ativas = tarefas.filter((t) => t.ativo);
  const porNome = (a: TarefaManutencao, b: TarefaManutencao) => proximaExecucao(a).localeCompare(proximaExecucao(b)) || a.nome.localeCompare(b.nome, 'pt-BR');
  const dividir = (lista: TarefaManutencao[]) => {
    const pendentes = lista.filter((t) => !feitasHoje.has(t.id));
    return {
      atrasadas: pendentes.filter((t) => tarefaAtrasada(t, hoje)).sort(porNome),
      paraHoje: pendentes.filter((t) => !tarefaAtrasada(t, hoje) && proximaExecucao(t) === hoje).sort(porNome),
      concluidas: lista.filter((t) => feitasHoje.has(t.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    };
  };
  const grupos: TarefasDeUmaPessoa[] = pessoas.map((p) => ({ chave: p.id, nome: p.nome, ...dividir(ativas.filter((t) => tarefaDaPessoa(t, p.id, participantes))) }));
  const sem = dividir(ativas.filter((t) => semResponsavel(t, participantes)));
  if (sem.atrasadas.length > 0 || sem.paraHoje.length > 0 || sem.concluidas.length > 0) grupos.push({ chave: 'sem', nome: 'Sem responsável', ...sem });
  return grupos;
}

/** Ids das tarefas com execução registrada no dia `hoje`. */
export function idsFeitasNoDia(historico: Pick<HistoricoTarefa, 'tarefa_id' | 'data_execucao'>[], hoje: string): Set<string> {
  return new Set(historico.filter((h) => h.data_execucao === hoje).map((h) => h.tarefa_id));
}

export interface EquilibrioDaPessoa {
  pessoaId: string;
  nome: string;
  /** Execuções em que só ela fez. */
  sozinha: number;
  /** Execuções feitas junto com outra pessoa. */
  junto: number;
  total: number;
}

export interface EquilibrioDoMes {
  /** Execuções do mês (cada uma conta uma vez, mesmo feita por duas pessoas). */
  execucoes: number;
  /** Execuções do mês sem ninguém marcado como quem fez. */
  semRegistro: number;
  pessoas: EquilibrioDaPessoa[];
}

/** Quem fez quantas tarefas num mês ("AAAA-MM"): sozinha, junto (conta para cada um) e as sem registro. */
export function equilibrioDoMes(
  historico: HistoricoTarefa[],
  historicoPessoas: HistoricoPessoa[],
  pessoas: PessoaDocumentos[],
  mes: string
): EquilibrioDoMes {
  const quemFez = new Map<string, string[]>();
  for (const h of historicoPessoas) quemFez.set(h.historico_id, [...(quemFez.get(h.historico_id) ?? []), h.pessoa_id]);
  const doMes = historico.filter((h) => h.data_execucao.slice(0, 7) === mes);
  const contagem = new Map(pessoas.map((p) => [p.id, { sozinha: 0, junto: 0 }]));
  let semRegistro = 0;
  for (const execucao of doMes) {
    const ids = (quemFez.get(execucao.id) ?? []).filter((id) => contagem.has(id));
    if (ids.length === 0) semRegistro++;
    for (const id of ids) {
      const c = contagem.get(id);
      if (!c) continue;
      if (ids.length === 1) c.sozinha++;
      else c.junto++;
    }
  }
  return {
    execucoes: doMes.length,
    semRegistro,
    pessoas: pessoas.map((p) => {
      const c = contagem.get(p.id) ?? { sozinha: 0, junto: 0 };
      return { pessoaId: p.id, nome: p.nome, sozinha: c.sozinha, junto: c.junto, total: c.sozinha + c.junto };
    }),
  };
}


// ---------------------------------------------------------------------------
// Personalização do Hoje (o que aparece, como e em que ordem), por login.
// ---------------------------------------------------------------------------

export interface AssuntoHoje {
  chave: ChaveAssuntoHoje;
  rotulo: string;
  /** Aba de onde vem o ícone e a permissão de ver. */
  aba: string;
  modoPadrao: ModoBlocoHoje;
}

/** Ordem e modo padrão. Os que já existiam continuam como estavam; os novos nascem escondidos. */
export const ASSUNTOS_HOJE: AssuntoHoje[] = [
  { chave: 'tarefas', rotulo: 'Tarefas', aba: 'apartamento:tarefas', modoPadrao: 'ambos' },
  { chave: 'gatos', rotulo: 'Gatos', aba: 'documentos:gatos', modoPadrao: 'ambos' },
  { chave: 'documentos_pessoais', rotulo: 'Documentos pessoais', aba: 'documentos:pessoais', modoPadrao: 'ambos' },
  { chave: 'documentos_apartamento', rotulo: 'Documentos do apartamento', aba: 'documentos:apartamento', modoPadrao: 'ambos' },
  { chave: 'iptu', rotulo: 'Parcelas do IPTU', aba: 'documentos:apartamento', modoPadrao: 'ambos' },
  { chave: 'alteracoes_pendentes', rotulo: 'Alterações pendentes', aba: 'principal:hoje', modoPadrao: 'secao' },
  { chave: 'quem_fez', rotulo: 'Quem fez o quê', aba: 'apartamento:tarefas', modoPadrao: 'secao' },
  { chave: 'saldo_mes', rotulo: 'Saldo do mês', aba: 'financas:resumo', modoPadrao: 'oculto' },
  { chave: 'fatura_cartao', rotulo: 'Fatura do cartão', aba: 'financas:cartao-credito', modoPadrao: 'oculto' },
  { chave: 'parcelamentos', rotulo: 'Parcelamentos', aba: 'financas:parcelamentos', modoPadrao: 'oculto' },
  { chave: 'acerto_conjunto', rotulo: 'Acerto do Conjunto', aba: 'financas:resumo', modoPadrao: 'oculto' },
  { chave: 'proximos_7_dias', rotulo: 'Próximos 7 dias', aba: 'principal:hoje', modoPadrao: 'oculto' },
  { chave: 'garantias', rotulo: 'Garantias vencendo', aba: 'apartamento:itens', modoPadrao: 'oculto' },
  { chave: 'projetos', rotulo: 'Projetos em andamento', aba: 'apartamento:projetos', modoPadrao: 'oculto' },
  { chave: 'backup', rotulo: 'Backup', aba: 'settings:backup', modoPadrao: 'oculto' },
];

export const ROTULO_MODO_HOJE: Record<ModoBlocoHoje, string> = {
  cartao: 'Cartão',
  secao: 'Seção',
  ambos: 'Os dois',
  oculto: 'Esconder',
};

const MODOS_VALIDOS = new Set<string>(Object.keys(ROTULO_MODO_HOJE));
const ASSUNTO_POR_CHAVE = new Map(ASSUNTOS_HOJE.map((a) => [a.chave, a]));

export function assuntoHoje(chave: ChaveAssuntoHoje): AssuntoHoje {
  return ASSUNTO_POR_CHAVE.get(chave)!;
}

export function blocosPadraoHoje(): BlocoHoje[] {
  return ASSUNTOS_HOJE.map((a) => ({ chave: a.chave, modo: a.modoPadrao }));
}

/**
 * Junta o que a pessoa salvou com o padrão: mantém a ordem e o modo salvos (ignorando
 * entradas inválidas ou repetidas) e acrescenta no fim, com o modo padrão, os assuntos
 * que ainda não estavam salvos (ex.: assunto novo criado depois).
 */
export function mesclarBlocosHoje(salvos: unknown): BlocoHoje[] {
  const resultado: BlocoHoje[] = [];
  const vistos = new Set<string>();
  if (Array.isArray(salvos)) {
    for (const s of salvos) {
      if (!s || typeof s !== 'object') continue;
      const { chave, modo } = s as { chave?: unknown; modo?: unknown };
      if (typeof chave !== 'string' || typeof modo !== 'string') continue;
      if (!ASSUNTO_POR_CHAVE.has(chave as ChaveAssuntoHoje) || !MODOS_VALIDOS.has(modo) || vistos.has(chave)) continue;
      vistos.add(chave);
      resultado.push({ chave: chave as ChaveAssuntoHoje, modo: modo as ModoBlocoHoje });
    }
  }
  for (const a of ASSUNTOS_HOJE) if (!vistos.has(a.chave)) resultado.push({ chave: a.chave, modo: a.modoPadrao });
  return resultado;
}

/** O assunto só aparece (no Hoje e na lista de arrumação) para quem pode ver a aba de onde ele vem. */
export function assuntoVisivel(chave: ChaveAssuntoHoje, podeVer: (aba: string) => boolean): boolean {
  if (chave === 'alteracoes_pendentes') return true;
  if (chave === 'proximos_7_dias') return ['apartamento:tarefas', 'documentos:gatos', 'documentos:pessoais', 'documentos:apartamento'].some(podeVer);
  return podeVer(assuntoHoje(chave).aba);
}

export function mostraCartao(modo: ModoBlocoHoje): boolean {
  return modo === 'cartao' || modo === 'ambos';
}

export function mostraSecao(modo: ModoBlocoHoje): boolean {
  return modo === 'secao' || modo === 'ambos';
}

export function blocosIguais(a: BlocoHoje[], b: BlocoHoje[]): boolean {
  return a.length === b.length && a.every((x, i) => x.chave === b[i].chave && x.modo === b[i].modo);
}

// ---------------------------------------------------------------------------
// Cálculos dos assuntos novos
// ---------------------------------------------------------------------------

export interface CompraParcelada {
  descricao: string;
  valorParcela: number;
  parcelaTotal: number;
  ultimaParcelaVista: number;
  ultimaData: string;
}

/**
 * Agrupa lançamentos parcelados por compra (mesma descrição, valor e total de parcelas)
 * e devolve as que ainda não chegaram à última parcela, da mais recente para a mais antiga.
 */
export function comprasParceladasEmAndamento(lancamentos: Lancamento[]): CompraParcelada[] {
  const mapa = new Map<string, CompraParcelada>();
  for (const l of lancamentos) {
    if (!l.parcela_total) continue;
    const chave = `${l.descricao_normalizada}:${l.valor}:${l.parcela_total}`;
    const atual = mapa.get(chave);
    if (!atual || (l.parcela_atual ?? 0) > atual.ultimaParcelaVista) {
      mapa.set(chave, {
        descricao: l.descricao_original,
        valorParcela: l.valor,
        parcelaTotal: l.parcela_total,
        ultimaParcelaVista: l.parcela_atual ?? 0,
        ultimaData: l.data,
      });
    }
  }
  return [...mapa.values()].filter((c) => c.ultimaParcelaVista < c.parcelaTotal).sort((a, b) => b.ultimaData.localeCompare(a.ultimaData));
}

/** Compras que terminam em breve: faltam no máximo `maxRestantes` parcelas. As mais perto do fim primeiro. */
export function comprasTerminandoEmBreve(compras: CompraParcelada[], maxRestantes = 2): CompraParcelada[] {
  return compras
    .filter((c) => c.parcelaTotal - c.ultimaParcelaVista <= maxRestantes)
    .sort((a, b) => a.parcelaTotal - a.ultimaParcelaVista - (b.parcelaTotal - b.ultimaParcelaVista) || a.descricao.localeCompare(b.descricao, 'pt-BR'));
}

export interface SaldoDoMes {
  entradas: number;
  saidas: number;
  saldo: number;
  /** Maiores categorias de despesa do mês, da maior para a menor. */
  maioresCategorias: { categoriaId: string | null; total: number }[];
}

export function saldoDoMes(lancamentos: Lancamento[], quantasCategorias = 3): SaldoDoMes {
  let entradas = 0;
  let saidas = 0;
  const porCategoria = new Map<string | null, number>();
  for (const l of lancamentos) {
    if (l.tipo === 'entrada') {
      entradas += l.valor;
      continue;
    }
    saidas += l.valor;
    porCategoria.set(l.categoria_id, (porCategoria.get(l.categoria_id) ?? 0) + l.valor);
  }
  const maioresCategorias = [...porCategoria.entries()]
    .map(([categoriaId, total]) => ({ categoriaId, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, quantasCategorias);
  return { entradas, saidas, saldo: entradas - saidas, maioresCategorias };
}

export interface FaturaDoCartao {
  contaId: string;
  /** Saídas menos entradas (estornos, pagamentos) do cartão no mês. */
  total: number;
}

/** Valor do mês por cartão de crédito (só os cartões com lançamento no mês), do maior para o menor. */
export function faturasDoMes(lancamentos: Lancamento[], contas: Conta[]): FaturaDoCartao[] {
  const cartoes = new Set(contas.filter((c) => c.tipo === 'cartao_credito').map((c) => c.id));
  const porConta = new Map<string, number>();
  for (const l of lancamentos) {
    if (!cartoes.has(l.conta_id)) continue;
    porConta.set(l.conta_id, (porConta.get(l.conta_id) ?? 0) + (l.tipo === 'saida' ? l.valor : -l.valor));
  }
  return [...porConta.entries()].map(([contaId, total]) => ({ contaId, total: Math.round(total * 100) / 100 })).sort((a, b) => b.total - a.total);
}

export type TipoEventoProximo = 'tarefa' | 'gato' | 'documento';

export interface EventoProximo {
  data: string;
  tipo: TipoEventoProximo;
  titulo: string;
  /** Para onde o item leva ao tocar. */
  para: string;
}

export interface DiaComEventos {
  data: string;
  eventos: EventoProximo[];
}

/** Agrupa por dia os eventos de amanhã até `hoje + dias` (inclusive). O que já venceu fica nas outras seções. */
export function proximosDias(eventos: EventoProximo[], hoje: string, ate: string): DiaComEventos[] {
  const porDia = new Map<string, EventoProximo[]>();
  for (const e of eventos) {
    if (e.data <= hoje || e.data > ate) continue;
    porDia.set(e.data, [...(porDia.get(e.data) ?? []), e]);
  }
  return [...porDia.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([data, lista]) => ({ data, eventos: lista.sort((a, b) => a.tipo.localeCompare(b.tipo) || a.titulo.localeCompare(b.titulo, 'pt-BR')) }));
}

/** Dias à frente para avisar de garantia terminando. */
export const DIAS_GARANTIA = 60;

export interface GarantiaVencendo {
  item: Pick<Item, 'id' | 'nome'>;
  ate: string;
}

/**
 * Itens que ficam sem nenhuma garantia entre hoje e `ate` (inclusive), do mais próximo para o mais distante.
 * Garantia que acaba com outra (a estendida) ainda valendo não entra.
 */
export function garantiasVencendo(itens: Pick<Item, 'id' | 'nome'>[], garantias: Pick<ItemGarantia, 'item_id' | 'fim'>[], hoje: string, ate: string): GarantiaVencendo[] {
  const cobertura = coberturaPorItem(garantias);
  return itens
    .flatMap((item) => {
      const fim = cobertura.get(item.id);
      return fim && fim >= hoje && fim <= ate ? [{ item, ate: fim }] : [];
    })
    .sort((a, b) => a.ate.localeCompare(b.ate) || a.item.nome.localeCompare(b.item.nome, 'pt-BR'));
}

/** Projetos com status "em andamento", do mais antigo (data de início) para o mais novo; sem data no fim. */
export function projetosEmAndamento(projetos: Projeto[]): Projeto[] {
  return projetos
    .filter((p) => p.status === 'andamento')
    .sort((a, b) => (a.data_inicio ?? '9999').localeCompare(b.data_inicio ?? '9999') || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Dias inteiros desde o último backup (0 = hoje). */
export function diasDesdeBackup(atualizadoEm: string, agora: Date): number {
  return Math.max(0, Math.floor((agora.getTime() - new Date(atualizadoEm).getTime()) / (24 * 60 * 60 * 1000)));
}
