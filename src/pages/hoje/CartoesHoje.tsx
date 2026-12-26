import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { IconeUso } from '../../components/IconeUso';
import { useBackupStatus } from '../../hooks/useBackupStatus';
import { useDocumentosPendentes, useDocumentosPessoas } from '../../hooks/useDocumentos';
import { useVistos } from '../../hooks/useVistos';
import { useItens } from '../../hooks/useItens';
import { useItensGarantias } from '../../hooks/useItensGarantias';
import { useAvisosParcelas } from '../../hooks/useParcelas';
import { useNomesUsuarios } from '../../hooks/useNomesUsuarios';
import { useProjetos } from '../../hooks/useProjetos';
import { useProximasDatasGatos } from '../../hooks/useProximasDatasGatos';
import { backupAtrasado } from '../../lib/backup';
import { formatarMoeda, hojeIso, somarDias } from '../../lib/datas';
import { pendenciasApartamento, pendenciasPessoais } from '../../lib/documentosPendentes';
import { calcularAcerto, comEscopo } from '../../lib/financas';
import { usePendentes } from '../../lib/offline/fila';
import { assuntoHoje, DIAS_GARANTIA, diasDesdeBackup, faturasDoMes, garantiasVencendo, projetosEmAndamento, saldoDoMes } from '../../lib/painelHoje';
import type { ChaveAssuntoHoje } from '../../types';
import { useFeitasNoMes, useLancamentosDoMesHoje, useParcelamentosHoje, useProximosSeteDias, useTarefasDoHoje } from './dadosHoje';

const ESCOPO_EU = { tipo: 'eu' } as const;
const ESCOPO_CONJUNTO = { tipo: 'conjunto' } as const;

/** Cartão de resumo do topo: valor grande, o que ele conta e o ícone da aba de onde vem. Tocar leva até lá. */
function CartaoResumo({ valor, texto, para, aba, rotuloAba, alerta }: { valor: ReactNode; texto: string; para?: string; aba: string; rotuloAba: string; alerta: boolean }) {
  const classe = `hoje-resumo-cartao${alerta ? ' hoje-resumo-alerta' : ''}`;
  const conteudo = (
    <>
      <IconeUso alvoTipo="aba" alvoId={aba} rotulo={rotuloAba} tamanhoBase={30} />
      <span>
        <strong>{valor}</strong>
        <span>{texto}</span>
      </span>
    </>
  );
  return para ? (
    <Link to={para} className={classe}>
      {conteudo}
    </Link>
  ) : (
    <div className={classe}>{conteudo}</div>
  );
}

function plural(n: number, singular: string, varios: string): string {
  return n === 1 ? singular : varios;
}

function CartaoTarefas() {
  const { totalAtrasadas, totalParaHoje, carregando } = useTarefasDoHoje();
  const a = assuntoHoje('tarefas');
  if (carregando) return <CartaoResumo valor="…" texto="tarefas" aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
  return (
    <>
      <CartaoResumo valor={totalAtrasadas} texto={plural(totalAtrasadas, 'tarefa atrasada', 'tarefas atrasadas')} para="/apartamento/tarefas?filtro=atrasadas" aba={a.aba} rotuloAba={a.rotulo} alerta={totalAtrasadas > 0} />
      <CartaoResumo valor={totalParaHoje} texto="para hoje" para="/apartamento/tarefas" aba={a.aba} rotuloAba={a.rotulo} alerta={false} />
    </>
  );
}

function CartaoGatos() {
  const vencidas = useProximasDatasGatos().filter((p) => p.vencida).length;
  const a = assuntoHoje('gatos');
  return <CartaoResumo valor={vencidas} texto={plural(vencidas, 'vencida (gatos)', 'vencidas (gatos)')} para="/documentos/gatos" aba={a.aba} rotuloAba={a.rotulo} alerta={vencidas > 0} />;
}

function CartaoDocumentosPessoais() {
  const { data: documentos } = useDocumentosPendentes();
  const { data: pessoas } = useDocumentosPessoas();
  const { data: vistos } = useVistos();
  const total = pendenciasPessoais(documentos ?? [], pessoas ?? [], vistos ?? [], hojeIso()).reduce((n, g) => n + g.itens.length, 0);
  const a = assuntoHoje('documentos_pessoais');
  return <CartaoResumo valor={total} texto={plural(total, 'documento pessoal pendente', 'documentos pessoais pendentes')} para="/documentos/pessoais" aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
}

function CartaoDocumentosApartamento() {
  const { data: documentos } = useDocumentosPendentes();
  const total = pendenciasApartamento(documentos ?? []).length;
  const a = assuntoHoje('documentos_apartamento');
  return <CartaoResumo valor={total} texto={plural(total, 'documento do apartamento pendente', 'documentos do apartamento pendentes')} para="/documentos/apartamento" aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
}

function CartaoAlteracoesPendentes() {
  const pendentes = usePendentes();
  const a = assuntoHoje('alteracoes_pendentes');
  return <CartaoResumo valor={pendentes} texto={plural(pendentes, 'alteração esperando internet', 'alterações esperando internet')} aba={a.aba} rotuloAba={a.rotulo} alerta={pendentes > 0} />;
}

function CartaoQuemFez() {
  const feitas = useFeitasNoMes();
  const a = assuntoHoje('quem_fez');
  return <CartaoResumo valor={feitas} texto={plural(feitas, 'tarefa feita no mês', 'tarefas feitas no mês')} para="/apartamento/tarefas" aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
}

function CartaoSaldo() {
  const { lancamentos, mes, carregando } = useLancamentosDoMesHoje(ESCOPO_EU);
  const { saldo } = saldoDoMes(lancamentos);
  const a = assuntoHoje('saldo_mes');
  return <CartaoResumo valor={carregando ? '…' : formatarMoeda(saldo)} texto="saldo do mês" para={`/financas/${mes}/resumo`} aba={a.aba} rotuloAba={a.rotulo} alerta={saldo < 0} />;
}

function CartaoFatura() {
  const { lancamentos, contas, mes, carregando } = useLancamentosDoMesHoje(ESCOPO_EU);
  const total = faturasDoMes(lancamentos, contas).reduce((soma, f) => soma + f.total, 0);
  const a = assuntoHoje('fatura_cartao');
  return <CartaoResumo valor={carregando ? '…' : formatarMoeda(total)} texto="no cartão este mês" para={`/financas/${mes}/cartao-credito`} aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
}

function CartaoParcelamentos() {
  const { totalNoMes, carregando } = useParcelamentosHoje();
  const a = assuntoHoje('parcelamentos');
  return <CartaoResumo valor={carregando ? '…' : formatarMoeda(totalNoMes)} texto="em parcelas no mês" para="/financas/parcelamentos" aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
}

function CartaoAcerto() {
  const { lancamentos, meuId, mes, carregando } = useLancamentosDoMesHoje(ESCOPO_CONJUNTO);
  const nomeDe = useNomesUsuarios();
  const a = assuntoHoje('acerto_conjunto');
  const para = comEscopo(`/financas/${mes}/resumo`, ESCOPO_CONJUNTO);
  if (carregando) return <CartaoResumo valor="…" texto="acerto do Conjunto" para={para} aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
  const acertos = calcularAcerto(lancamentos);
  const meu = acertos.find((x) => x.devedorId === meuId || x.credorId === meuId);
  if (!meu) return <CartaoResumo valor="Em dia" texto="nada a acertar no Conjunto" para={para} aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
  const texto = meu.devedorId === meuId ? `você deve a ${nomeDe(meu.credorId)}` : `${nomeDe(meu.devedorId)} deve a você`;
  return <CartaoResumo valor={formatarMoeda(meu.valor)} texto={texto} para={para} aba={a.aba} rotuloAba={a.rotulo} alerta={meu.devedorId === meuId} />;
}

function CartaoProximos() {
  const { total, carregando } = useProximosSeteDias();
  const a = assuntoHoje('proximos_7_dias');
  return <CartaoResumo valor={carregando ? '…' : total} texto="nos próximos 7 dias" aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
}

/** Só aparece quando há parcela vencida ou dentro do prazo de aviso. */
function CartaoIptu() {
  const { avisos } = useAvisosParcelas();
  const a = assuntoHoje('iptu');
  if (avisos.length === 0) return null;
  return (
    <CartaoResumo
      valor={avisos.length}
      texto={plural(avisos.length, 'parcela do IPTU para pagar', 'parcelas do IPTU para pagar')}
      para="/apartamento/documentos"
      aba={a.aba}
      rotuloAba={a.rotulo}
      alerta={avisos.some((p) => p.vencida)}
    />
  );
}

function CartaoGarantias() {
  const itens = useItens();
  const garantias = useItensGarantias();
  const isLoading = itens.isLoading || garantias.isLoading;
  const hoje = hojeIso();
  const total = garantiasVencendo(itens.data ?? [], garantias.data ?? [], hoje, somarDias(hoje, DIAS_GARANTIA)).length;
  const a = assuntoHoje('garantias');
  return <CartaoResumo valor={isLoading ? '…' : total} texto={plural(total, 'garantia vencendo em 60 dias', 'garantias vencendo em 60 dias')} para="/apartamento/itens" aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
}

function CartaoProjetos() {
  const { data: projetos, isLoading } = useProjetos();
  const total = projetosEmAndamento(projetos ?? []).length;
  const a = assuntoHoje('projetos');
  return <CartaoResumo valor={isLoading ? '…' : total} texto={plural(total, 'projeto em andamento', 'projetos em andamento')} para="/apartamento/projetos" aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
}

function CartaoBackup() {
  const { data: status, isLoading, isError } = useBackupStatus();
  const a = assuntoHoje('backup');
  const agora = new Date();
  if (isLoading) return <CartaoResumo valor="…" texto="último backup" para="/settings/backup" aba={a.aba} rotuloAba={a.rotulo} alerta={false} />;
  if (isError || !status) return <CartaoResumo valor="Sem dados" texto="último backup" para="/settings/backup" aba={a.aba} rotuloAba={a.rotulo} alerta />;
  const dias = diasDesdeBackup(status.atualizado_em, agora);
  return (
    <CartaoResumo
      valor={dias === 0 ? 'Hoje' : `${dias} ${plural(dias, 'dia', 'dias')}`}
      texto={dias === 0 ? 'último backup' : 'desde o último backup'}
      para="/settings/backup"
      aba={a.aba}
      rotuloAba={a.rotulo}
      alerta={backupAtrasado(status.atualizado_em, agora)}
    />
  );
}

/** O(s) cartão(ões) pequeno(s) de um assunto do Hoje. */
export function CartaoDoAssunto({ chave }: { chave: ChaveAssuntoHoje }) {
  switch (chave) {
    case 'tarefas':
      return <CartaoTarefas />;
    case 'gatos':
      return <CartaoGatos />;
    case 'documentos_pessoais':
      return <CartaoDocumentosPessoais />;
    case 'documentos_apartamento':
      return <CartaoDocumentosApartamento />;
    case 'alteracoes_pendentes':
      return <CartaoAlteracoesPendentes />;
    case 'quem_fez':
      return <CartaoQuemFez />;
    case 'saldo_mes':
      return <CartaoSaldo />;
    case 'fatura_cartao':
      return <CartaoFatura />;
    case 'parcelamentos':
      return <CartaoParcelamentos />;
    case 'acerto_conjunto':
      return <CartaoAcerto />;
    case 'proximos_7_dias':
      return <CartaoProximos />;
    case 'iptu':
      return <CartaoIptu />;
    case 'garantias':
      return <CartaoGarantias />;
    case 'projetos':
      return <CartaoProjetos />;
    case 'backup':
      return <CartaoBackup />;
  }
}
