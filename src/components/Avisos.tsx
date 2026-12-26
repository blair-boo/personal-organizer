import { useNavigate } from 'react-router-dom';
import { useAvisos } from '../hooks/useAvisos';
import { pedirEnvioDaFila, usePendentes } from '../lib/offline/fila';
import { useOffline } from './OfflineContext';

function formatarHora(data: Date): string {
  return data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** Ponto de conexão e hora da última atualização dos dados; clicar atualiza (e guarda tudo para uso offline). */
export function IndicadorConexao() {
  const { online, sincronizando, ultimaSincronizacao, sincronizarAgora } = useOffline();
  const texto = sincronizando
    ? 'Atualizando…'
    : !online
      ? ultimaSincronizacao
        ? `Sem conexão · dados de ${formatarHora(ultimaSincronizacao)}`
        : 'Sem conexão'
      : ultimaSincronizacao
        ? `Atualizado às ${formatarHora(ultimaSincronizacao)}`
        : 'Atualizar';
  return (
    <button
      type="button"
      className="indicador-conexao"
      onClick={() => void sincronizarAgora()}
      disabled={sincronizando || !online}
      title="Atualizar os dados e guardar os arquivos para uso sem internet"
      aria-label={`${texto}. Atualizar os dados e guardar os arquivos para uso sem internet`}
    >
      <span className={`conexao-ponto ${online ? 'conexao-online' : 'conexao-offline'}`} aria-hidden="true" />
      <span>{texto}</span>
    </button>
  );
}

/** Quantas tarefas estão atrasadas; tocar leva a Tarefas já filtrada. Some quando não há nenhuma. */
export function IndicadorAtrasadas() {
  const { atrasadas: quantidade } = useAvisos();
  const navigate = useNavigate();
  if (quantidade === 0) return null;
  const texto = quantidade === 1 ? '1 atrasada' : `${quantidade} atrasadas`;
  return (
    <button
      type="button"
      className="indicador-conexao"
      onClick={() => navigate('/apartamento/tarefas?filtro=atrasadas')}
      title={`${texto}: ver as tarefas atrasadas`}
      aria-label={`${texto}: ver as tarefas atrasadas`}
    >
      <span className="conexao-ponto conexao-offline" aria-hidden="true" />
      <span>{texto}</span>
    </button>
  );
}

/** Quantas vacinas e vermífugos dos gatos estão vencidos; tocar leva à aba Gatos. Some quando não há nenhum. */
export function IndicadorGatosVencidos() {
  const { gatosVencidos: quantidade } = useAvisos();
  const navigate = useNavigate();
  if (quantidade === 0) return null;
  const texto = quantidade === 1 ? '1 vencida (gatos)' : `${quantidade} vencidas (gatos)`;
  return (
    <button
      type="button"
      className="indicador-conexao"
      onClick={() => navigate('/documentos/gatos')}
      title={`${texto}: ver as vacinas e vermífugos dos gatos`}
      aria-label={`${texto}: ver as vacinas e vermífugos dos gatos`}
    >
      <span className="conexao-ponto conexao-offline" aria-hidden="true" />
      <span>{texto}</span>
    </button>
  );
}

/** Quantas parcelas do IPTU estão vencidas; tocar leva aos documentos do apartamento. Some quando não há nenhuma. */
export function IndicadorIptuVencido() {
  const { parcelasVencidas: quantidade } = useAvisos();
  const navigate = useNavigate();
  if (quantidade === 0) return null;
  const texto = quantidade === 1 ? '1 parcela vencida (IPTU)' : `${quantidade} parcelas vencidas (IPTU)`;
  return (
    <button type="button" className="indicador-conexao" onClick={() => navigate('/apartamento/documentos')} title={`${texto}: ver os documentos do apartamento`} aria-label={`${texto}: ver os documentos do apartamento`}>
      <span className="conexao-ponto conexao-offline" aria-hidden="true" />
      <span>{texto}</span>
    </button>
  );
}

/** Quantas alterações feitas sem internet esperam para ser enviadas; tocar tenta enviar. */
export function IndicadorPendentes() {
  const pendentes = usePendentes();
  const { online } = useOffline();
  if (pendentes === 0) return null;
  const texto = pendentes === 1 ? '1 alteração pendente' : `${pendentes} alterações pendentes`;
  return (
    <button
      type="button"
      className="indicador-conexao"
      onClick={pedirEnvioDaFila}
      disabled={!online}
      title={online ? `${texto}: enviar agora` : `${texto}: serão enviadas quando houver internet`}
      aria-label={online ? `${texto}: enviar agora` : `${texto}: serão enviadas quando houver internet`}
    >
      <span className="conexao-ponto conexao-offline" aria-hidden="true" />
      <span>{texto}</span>
    </button>
  );
}
