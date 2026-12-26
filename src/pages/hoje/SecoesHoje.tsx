import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { IconePng } from '../../components/IconeSupabase';
import { useBackupStatus } from '../../hooks/useBackupStatus';
import { useMostrarConcluidas } from '../../hooks/useMostrarConcluidas';
import { useCategorias } from '../../hooks/useCategorias';
import { useDocumentosPendentes, useDocumentosPessoas } from '../../hooks/useDocumentos';
import { useVistos } from '../../hooks/useVistos';
import { useItens } from '../../hooks/useItens';
import { useItensGarantias } from '../../hooks/useItensGarantias';
import { useAvisosParcelas } from '../../hooks/useParcelas';
import { useNomesUsuarios } from '../../hooks/useNomesUsuarios';
import { useProjetos } from '../../hooks/useProjetos';
import { useProximasDatasGatos } from '../../hooks/useProximasDatasGatos';
import { useHistoricoPessoas, useHistoricoTarefas } from '../../hooks/useTarefasHistorico';
import { backupAtrasado, formatarBytes } from '../../lib/backup';
import { rotuloConta } from '../../lib/contas';
import { competenciaAtual, formatarCompetenciaExtenso, formatarData, formatarMoeda, hojeIso, somarDias, somarMeses } from '../../lib/datas';
import { pendenciasApartamento, pendenciasPessoais, ROTULO_PENDENCIA, type ItemPendente } from '../../lib/documentosPendentes';
import { calcularAcerto, comEscopo } from '../../lib/financas';
import { textoDeDias, diasEntre } from '../../lib/gatos';
import { rotuloHierarquico } from '../../lib/hierarquia';
import { usePendentes } from '../../lib/offline/fila';
import {
  comprasTerminandoEmBreve,
  DIAS_GARANTIA,
  diasDesdeBackup,
  equilibrioDoMes,
  faturasDoMes,
  garantiasVencendo,
  projetosEmAndamento,
  saldoDoMes,
  type TipoEventoProximo,
} from '../../lib/painelHoje';
import type { ChaveAssuntoHoje, TarefaManutencao } from '../../types';
import { useLancamentosDoMesHoje, useParcelamentosHoje, useProximosSeteDias, useTarefasDoHoje } from './dadosHoje';

const ICONE_PENDENCIA = 'Warnings/UI_Img_DataSnake_Enemy_Mark.png';
const ESCOPO_EU = { tipo: 'eu' } as const;
const ESCOPO_CONJUNTO = { tipo: 'conjunto' } as const;

function textoQuantidade(n: number, singular: string, plural: string): string {
  return n === 1 ? `1 ${singular}` : `${n} ${plural}`;
}

function Secao({ titulo, rotulo, children, abrir }: { titulo: string; rotulo?: string; children: ReactNode; abrir?: { para: string; texto: string } }) {
  return (
    <section className="hoje-cartao" aria-label={rotulo ?? titulo}>
      <h3>{titulo}</h3>
      {children}
      {abrir && (
        <p>
          <Link to={abrir.para}>{abrir.texto}</Link>
        </p>
      )}
    </section>
  );
}

function LinhaPendente({ item, para }: { item: ItemPendente; para: string }) {
  return (
    <li className={`hoje-pendencia${item.motivo === 'vencido' ? ' hoje-atrasada' : ''}`}>
      <IconePng arquivo={ICONE_PENDENCIA} tamanho={16} />
      <Link to={para}>{item.titulo}</Link>
      <span className="storage-codigo">({ROTULO_PENDENCIA[item.motivo]})</span>
    </li>
  );
}

/** Tarefa na lista do Hoje: círculo para marcar como feita (quem pode editar Tarefas) e o nome. */
function LinhaTarefaConcluida({ tarefa }: { tarefa: TarefaManutencao }) {
  return (
    <li className="hoje-tarefa hoje-tarefa-concluida">
      <span className="hoje-tarefa-marcar hoje-tarefa-marcada" role="img" aria-label="Feita hoje" title="Feita hoje" />
      <span className="hoje-tarefa-nome">{tarefa.nome}</span>
    </li>
  );
}

function LinhaTarefa({ tarefa, atrasada, onFeita }: { tarefa: TarefaManutencao; atrasada: boolean; onFeita?: (t: TarefaManutencao) => void }) {
  return (
    <li className={`hoje-tarefa${atrasada ? ' hoje-atrasada' : ''}`}>
      {onFeita && (
        <button
          type="button"
          className="hoje-tarefa-marcar"
          onClick={() => onFeita(tarefa)}
          title={`Marcar ${tarefa.nome} como feita hoje`}
          aria-label={`Marcar ${tarefa.nome} como feita hoje`}
        />
      )}
      <span className="hoje-tarefa-nome">{tarefa.nome}</span>
      {atrasada && <span className="hoje-selo hoje-selo-perigo">atrasada</span>}
    </li>
  );
}

function SecaoTarefas({ onFeita }: { onFeita?: (t: TarefaManutencao) => void }) {
  const { grupos, totalConcluidas, carregando, erro } = useTarefasDoHoje();
  const [mostrarConcluidas, alternarConcluidas] = useMostrarConcluidas('hoje');
  const visiveis = (g: (typeof grupos)[number]) => g.atrasadas.length + g.paraHoje.length + (mostrarConcluidas ? g.concluidas.length : 0);
  return (
    <Secao titulo="Tarefas" abrir={{ para: '/apartamento/tarefas', texto: 'Abrir Tarefas' }}>
      {carregando ? (
        <p>Carregando…</p>
      ) : erro ? (
        <p role="alert">Não foi possível carregar as tarefas.</p>
      ) : grupos.every((g) => visiveis(g) === 0) ? (
        <p className="hierarquia-vazio">Nenhuma tarefa atrasada ou para hoje.</p>
      ) : (
        grupos
          .filter((g) => g.chave !== 'sem' || visiveis(g) > 0)
          .map((g) => (
            <div key={g.chave} className="hoje-grupo">
              <h4>{g.nome}</h4>
              {visiveis(g) === 0 ? (
                <p className="hierarquia-vazio">Tudo em dia.</p>
              ) : (
                <ul className="hoje-lista hoje-lista-tarefas">
                  {g.atrasadas.map((t) => (
                    <LinhaTarefa key={t.id} tarefa={t} atrasada onFeita={onFeita} />
                  ))}
                  {g.paraHoje.map((t) => (
                    <LinhaTarefa key={t.id} tarefa={t} atrasada={false} onFeita={onFeita} />
                  ))}
                  {mostrarConcluidas && g.concluidas.map((t) => <LinhaTarefaConcluida key={t.id} tarefa={t} />)}
                </ul>
              )}
              {g.atrasadas.length > 0 && g.chave !== 'sem' && (
                <Link to={`/apartamento/tarefas?filtro=atrasadas&pessoa=${g.chave}`}>
                  Ver {textoQuantidade(g.atrasadas.length, 'atrasada', 'atrasadas')} de {g.nome}
                </Link>
              )}
            </div>
          ))
      )}
      {!carregando && !erro && totalConcluidas > 0 && (
        <button type="button" className="hoje-botao-concluidas" onClick={alternarConcluidas} aria-pressed={mostrarConcluidas}>
          {mostrarConcluidas ? 'Ocultar concluídas' : `Mostrar concluídas (${totalConcluidas})`}
        </button>
      )}
    </Secao>
  );
}

function SecaoDocumentosPessoais() {
  const { data: documentos, isLoading, isError } = useDocumentosPendentes();
  const { data: pessoas } = useDocumentosPessoas();
  const { data: vistos } = useVistos();
  const grupos = useMemo(() => pendenciasPessoais(documentos ?? [], pessoas ?? [], vistos ?? [], hojeIso()), [documentos, pessoas, vistos]);
  return (
    <Secao titulo="Documentos pessoais pendentes" abrir={{ para: '/documentos/pessoais', texto: 'Abrir Documentos pessoais' }}>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar os documentos.</p>
      ) : grupos.every((g) => g.itens.length === 0) ? (
        <p className="hierarquia-vazio">Nenhum documento pessoal pendente.</p>
      ) : (
        grupos
          .filter((g) => g.itens.length > 0)
          .map((g) => (
            <div key={g.aba} className="hoje-grupo">
              <h4>{g.nome}</h4>
              <ul className="hoje-lista hoje-lista-pendencias">
                {g.itens.map((item) => (
                  <LinhaPendente key={item.id} item={item} para={`/documentos/pessoais?pessoa=${g.aba}&doc=${item.abrir}`} />
                ))}
              </ul>
            </div>
          ))
      )}
    </Secao>
  );
}

function SecaoDocumentosApartamento() {
  const { data: documentos, isLoading, isError } = useDocumentosPendentes();
  const pendentes = useMemo(() => pendenciasApartamento(documentos ?? []), [documentos]);
  return (
    <Secao titulo="Documentos do apartamento pendentes" abrir={{ para: '/documentos/apartamento', texto: 'Abrir Documentos do apartamento' }}>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar os documentos.</p>
      ) : pendentes.length === 0 ? (
        <p className="hierarquia-vazio">Nenhum documento do apartamento com campo sem preenchimento.</p>
      ) : (
        <ul className="hoje-lista hoje-lista-pendencias">
          {pendentes.map((item) => (
            <LinhaPendente key={item.id} item={item} para="/documentos/apartamento" />
          ))}
        </ul>
      )}
    </Secao>
  );
}

function SecaoGatos() {
  const avisos = useProximasDatasGatos().filter((p) => p.vencida || p.emBreve);
  return (
    <Secao titulo="Gatos" abrir={{ para: '/documentos/gatos', texto: 'Abrir Gatos' }}>
      {avisos.length === 0 ? (
        <p className="hierarquia-vazio">Nenhuma vacina ou vermífugo vencido ou vencendo em 30 dias.</p>
      ) : (
        <ul className="hoje-lista">
          {avisos.map((p) => (
            <li key={`${p.gatoId}-${p.tipo}-${p.titulo}`} className={p.vencida ? 'hoje-atrasada' : undefined}>
              {p.gatoNome}: {p.titulo} em {formatarData(p.data)} ({textoDeDias(p.dias)}){p.vencida ? ' · vencida' : ''}
            </li>
          ))}
        </ul>
      )}
    </Secao>
  );
}

/** Só aparece quando há alteração feita sem internet esperando envio. */
function SecaoAlteracoesPendentes() {
  const pendentes = usePendentes();
  if (pendentes === 0) return null;
  return (
    <Secao titulo="Alterações pendentes">
      <p>
        {textoQuantidade(pendentes, 'alteração feita sem internet espera', 'alterações feitas sem internet esperam')} para ser enviada{pendentes === 1 ? '' : 's'}.
      </p>
    </Secao>
  );
}

function SecaoQuemFez() {
  const { individuais } = useTarefasDoHoje();
  const { data: historico } = useHistoricoTarefas();
  const { data: historicoPessoas } = useHistoricoPessoas();
  const [mes, setMes] = useState(competenciaAtual);
  const equilibrio = useMemo(() => equilibrioDoMes(historico ?? [], historicoPessoas ?? [], individuais, mes), [historico, historicoPessoas, individuais, mes]);
  return (
    <Secao titulo="Quem fez o quê" rotulo="Equilíbrio do mês">
      <div className="calendario-cabecalho-mes">
        <button type="button" onClick={() => setMes((m) => somarMeses(m, -1))} aria-label="Mês anterior">
          ‹
        </button>
        <strong>{formatarCompetenciaExtenso(mes)}</strong>
        <button type="button" onClick={() => setMes((m) => somarMeses(m, 1))} aria-label="Próximo mês">
          ›
        </button>
      </div>
      {equilibrio.execucoes === 0 ? (
        <p className="hierarquia-vazio">Nenhuma tarefa feita neste mês.</p>
      ) : (
        <>
          <table className="hoje-tabela">
            <thead>
              <tr>
                <th>Pessoa</th>
                <th>Sozinha</th>
                <th>Junto</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {equilibrio.pessoas.map((p) => (
                <tr key={p.pessoaId}>
                  <td>{p.nome}</td>
                  <td>{p.sozinha}</td>
                  <td>{p.junto}</td>
                  <td>{p.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hierarquia-vazio">
            {textoQuantidade(equilibrio.execucoes, 'tarefa feita', 'tarefas feitas')} no mês
            {equilibrio.semRegistro > 0 ? `, ${equilibrio.semRegistro} sem registro de quem fez` : ''}. As feitas juntas contam para cada um.
          </p>
        </>
      )}
    </Secao>
  );
}

function SecaoSaldo() {
  const { lancamentos, mes, carregando, erro } = useLancamentosDoMesHoje(ESCOPO_EU);
  const { data: categorias } = useCategorias('despesa');
  const resumo = useMemo(() => saldoDoMes(lancamentos), [lancamentos]);
  return (
    <Secao titulo={`Saldo de ${formatarCompetenciaExtenso(mes)}`} rotulo="Saldo do mês" abrir={{ para: `/financas/${mes}/resumo`, texto: 'Abrir Resumo do mês' }}>
      {carregando ? (
        <p>Carregando…</p>
      ) : erro ? (
        <p role="alert">Não foi possível carregar os lançamentos.</p>
      ) : lancamentos.length === 0 ? (
        <p className="hierarquia-vazio">Nenhum lançamento neste mês ainda.</p>
      ) : (
        <>
          <dl className="hoje-valores">
            <dt>Entradas</dt>
            <dd className="valor-entrada">{formatarMoeda(resumo.entradas)}</dd>
            <dt>Saídas</dt>
            <dd className="valor-saida">{formatarMoeda(resumo.saidas)}</dd>
            <dt>Saldo</dt>
            <dd className={resumo.saldo < 0 ? 'hoje-atrasada' : undefined}>{formatarMoeda(resumo.saldo)}</dd>
          </dl>
          {resumo.maioresCategorias.length > 0 && (
            <>
              <h4>Maiores gastos</h4>
              <ul className="hoje-lista hoje-lista-valores">
                {resumo.maioresCategorias.map((c) => (
                  <li key={c.categoriaId ?? 'sem'}>
                    <span>{rotuloHierarquico(categorias, c.categoriaId) ?? 'Sem categoria'}</span>
                    <span className="valor-saida">{formatarMoeda(c.total)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </Secao>
  );
}

function SecaoFatura() {
  const { lancamentos, contas, mes, carregando, erro } = useLancamentosDoMesHoje(ESCOPO_EU);
  const faturas = useMemo(() => faturasDoMes(lancamentos, contas), [lancamentos, contas]);
  const contaPorId = useMemo(() => new Map(contas.map((c) => [c.id, c])), [contas]);
  const total = faturas.reduce((soma, f) => soma + f.total, 0);
  return (
    <Secao titulo="Fatura do cartão" abrir={{ para: `/financas/${mes}/cartao-credito`, texto: 'Abrir Cartão de crédito' }}>
      {carregando ? (
        <p>Carregando…</p>
      ) : erro ? (
        <p role="alert">Não foi possível carregar os lançamentos.</p>
      ) : faturas.length === 0 ? (
        <p className="hierarquia-vazio">Nenhum lançamento de cartão neste mês ainda.</p>
      ) : (
        <ul className="hoje-lista hoje-lista-valores">
          {faturas.map((f) => {
            const conta = contaPorId.get(f.contaId);
            return (
              <li key={f.contaId}>
                <span>{conta ? rotuloConta(conta) : 'Cartão'}</span>
                <span className="valor-saida">{formatarMoeda(f.total)}</span>
              </li>
            );
          })}
          {faturas.length > 1 && (
            <li className="hoje-lista-total">
              <span>Total</span>
              <span className="valor-saida">{formatarMoeda(total)}</span>
            </li>
          )}
        </ul>
      )}
    </Secao>
  );
}

function SecaoParcelamentos() {
  const { compras, totalNoMes, carregando, erro } = useParcelamentosHoje();
  const terminando = useMemo(() => comprasTerminandoEmBreve(compras), [compras]);
  return (
    <Secao titulo="Parcelamentos" abrir={{ para: '/financas/parcelamentos', texto: 'Abrir Parcelamentos' }}>
      {carregando ? (
        <p>Carregando…</p>
      ) : erro ? (
        <p role="alert">Não foi possível carregar os parcelamentos.</p>
      ) : (
        <>
          <p>
            {formatarMoeda(totalNoMes)} em parcelas neste mês, {textoQuantidade(compras.length, 'compra parcelada em andamento', 'compras parceladas em andamento')}.
          </p>
          <h4>Terminam em breve</h4>
          {terminando.length === 0 ? (
            <p className="hierarquia-vazio">Nenhuma compra a duas parcelas ou menos do fim.</p>
          ) : (
            <ul className="hoje-lista hoje-lista-valores">
              {terminando.map((c) => {
                const faltam = c.parcelaTotal - c.ultimaParcelaVista;
                return (
                  <li key={`${c.descricao}-${c.valorParcela}-${c.parcelaTotal}`}>
                    <span>
                      {c.descricao} <span className="storage-codigo">(parcela {c.ultimaParcelaVista}/{c.parcelaTotal}, {faltam === 1 ? 'falta 1' : `faltam ${faltam}`})</span>
                    </span>
                    <span className="valor-saida">{formatarMoeda(c.valorParcela)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Secao>
  );
}

function SecaoAcerto() {
  const { lancamentos, meuId, mes, carregando, erro } = useLancamentosDoMesHoje(ESCOPO_CONJUNTO);
  const nomeDe = useNomesUsuarios();
  const acertos = useMemo(() => calcularAcerto(lancamentos), [lancamentos]);
  const quem = (id: string) => (id === meuId ? 'você' : nomeDe(id));
  return (
    <Secao titulo="Acerto do Conjunto" abrir={{ para: comEscopo(`/financas/${mes}/resumo`, ESCOPO_CONJUNTO), texto: 'Abrir Resumo do Conjunto' }}>
      {carregando ? (
        <p>Carregando…</p>
      ) : erro ? (
        <p role="alert">Não foi possível carregar os lançamentos.</p>
      ) : acertos.length === 0 ? (
        <p className="hierarquia-vazio">Nenhum acerto pendente neste mês.</p>
      ) : (
        <ul className="hoje-lista hoje-lista-valores">
          {acertos.map((a) => (
            <li key={`${a.devedorId}-${a.credorId}`}>
              <span>
                {a.devedorId === meuId ? 'Você deve' : `${nomeDe(a.devedorId)} deve`} a {quem(a.credorId)}
              </span>
              <span className="valor-saida">{formatarMoeda(a.valor)}</span>
            </li>
          ))}
        </ul>
      )}
    </Secao>
  );
}

const ROTULO_EVENTO: Record<TipoEventoProximo, string> = { tarefa: 'Tarefa', gato: 'Gatos', documento: 'Documento' };

function SecaoProximos() {
  const { dias, carregando, erro } = useProximosSeteDias();
  return (
    <Secao titulo="Próximos 7 dias">
      {carregando ? (
        <p>Carregando…</p>
      ) : erro ? (
        <p role="alert">Não foi possível carregar os próximos dias.</p>
      ) : dias.length === 0 ? (
        <p className="hierarquia-vazio">Nada marcado para os próximos 7 dias.</p>
      ) : (
        dias.map((d) => (
          <div key={d.data} className="hoje-grupo">
            <h4>{formatarData(d.data)}</h4>
            <ul className="hoje-lista hoje-lista-pendencias">
              {d.eventos.map((e, i) => (
                <li key={`${e.tipo}-${e.titulo}-${i}`} className="hoje-pendencia">
                  <span className="hoje-selo">{ROTULO_EVENTO[e.tipo]}</span>
                  <Link to={e.para}>{e.titulo}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </Secao>
  );
}

function SecaoGarantias() {
  const itens = useItens();
  const garantias = useItensGarantias();
  const hoje = hojeIso();
  const lista = useMemo(() => garantiasVencendo(itens.data ?? [], garantias.data ?? [], hoje, somarDias(hoje, DIAS_GARANTIA)), [itens.data, garantias.data, hoje]);
  return (
    <Secao titulo="Garantias vencendo" abrir={{ para: '/apartamento/itens', texto: 'Abrir Itens' }}>
      {itens.isLoading || garantias.isLoading ? (
        <p>Carregando…</p>
      ) : itens.isError || garantias.isError ? (
        <p role="alert">Não foi possível carregar as garantias.</p>
      ) : lista.length === 0 ? (
        <p className="hierarquia-vazio">Nenhuma garantia termina nos próximos 60 dias.</p>
      ) : (
        <ul className="hoje-lista">
          {lista.map(({ item, ate }) => (
            <li key={item.id}>
              {item.nome}: coberto até {formatarData(ate)} ({textoDeDias(diasEntre(hoje, ate))})
            </li>
          ))}
        </ul>
      )}
    </Secao>
  );
}

/** Só aparece quando há parcela vencida ou dentro do prazo de aviso. */
function SecaoIptu() {
  const { avisos } = useAvisosParcelas();
  const hoje = hojeIso();
  if (avisos.length === 0) return null;
  return (
    <Secao titulo="Parcelas do IPTU" abrir={{ para: '/apartamento/documentos', texto: 'Abrir Documentos do apartamento' }}>
      <ul className="hoje-lista">
        {avisos.map(({ parcela, titulo, vencida }) => (
          <li key={parcela.id} className={vencida ? 'hoje-atrasada' : undefined}>
            {titulo}
            {parcela.valor !== null ? `, ${formatarMoeda(parcela.valor)}` : ''}, {vencida ? 'venceu' : 'vence'} em {formatarData(parcela.vencimento)} ({textoDeDias(diasEntre(hoje, parcela.vencimento))})
          </li>
        ))}
      </ul>
    </Secao>
  );
}

function SecaoProjetos() {
  const { data: projetos, isLoading, isError } = useProjetos();
  const lista = useMemo(() => projetosEmAndamento(projetos ?? []), [projetos]);
  return (
    <Secao titulo="Projetos em andamento" abrir={{ para: '/apartamento/projetos', texto: 'Abrir Projetos' }}>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar os projetos.</p>
      ) : lista.length === 0 ? (
        <p className="hierarquia-vazio">Nenhum projeto em andamento.</p>
      ) : (
        <ul className="hoje-lista">
          {lista.map((p) => (
            <li key={p.id}>
              {p.nome}
              {p.data_inicio ? ` (desde ${formatarData(p.data_inicio)})` : ''}
            </li>
          ))}
        </ul>
      )}
    </Secao>
  );
}

function SecaoBackup() {
  const { data: status, isLoading, isError } = useBackupStatus();
  const agora = new Date();
  return (
    <Secao titulo="Backup" abrir={{ para: '/settings/backup', texto: 'Abrir Backup' }}>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar o backup.</p>
      ) : !status ? (
        <p className="hierarquia-vazio">Nenhum backup registrado ainda.</p>
      ) : (
        <>
          <dl className="hoje-valores">
            <dt>Último backup</dt>
            <dd className={backupAtrasado(status.atualizado_em, agora) ? 'hoje-atrasada' : undefined}>
              {formatarData(status.atualizado_em.slice(0, 10))} ({textoDeDias(-diasDesdeBackup(status.atualizado_em, agora))})
            </dd>
            <dt>Tamanho</dt>
            <dd>{formatarBytes(status.tamanho_total_bytes)}</dd>
          </dl>
          {backupAtrasado(status.atualizado_em, agora) && <p className="hoje-atrasada">O backup está atrasado. Confira em Settings, Backup.</p>}
        </>
      )}
    </Secao>
  );
}

/** A seção com detalhes de um assunto do Hoje. */
export function SecaoDoAssunto({ chave, onFeita }: { chave: ChaveAssuntoHoje; onFeita?: (t: TarefaManutencao) => void }) {
  switch (chave) {
    case 'tarefas':
      return <SecaoTarefas onFeita={onFeita} />;
    case 'gatos':
      return <SecaoGatos />;
    case 'documentos_pessoais':
      return <SecaoDocumentosPessoais />;
    case 'documentos_apartamento':
      return <SecaoDocumentosApartamento />;
    case 'alteracoes_pendentes':
      return <SecaoAlteracoesPendentes />;
    case 'quem_fez':
      return <SecaoQuemFez />;
    case 'saldo_mes':
      return <SecaoSaldo />;
    case 'fatura_cartao':
      return <SecaoFatura />;
    case 'parcelamentos':
      return <SecaoParcelamentos />;
    case 'acerto_conjunto':
      return <SecaoAcerto />;
    case 'proximos_7_dias':
      return <SecaoProximos />;
    case 'iptu':
      return <SecaoIptu />;
    case 'garantias':
      return <SecaoGarantias />;
    case 'projetos':
      return <SecaoProjetos />;
    case 'backup':
      return <SecaoBackup />;
  }
}
