import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAbasDoGrupo } from './AbasEdicao';
import { IndicadorAtrasadas, IndicadorConexao, IndicadorGatosVencidos, IndicadorIptuVencido, IndicadorPendentes } from './Avisos';
import { IconeFuncao, IconeUso } from './IconeUso';
import { ModalBase } from './ModalBase';
import { useAvisos } from '../hooks/useAvisos';
import { useMeuPerfil } from '../hooks/usePermissoes';
import { abaPrincipalDaRota } from '../lib/abas';

/** Título grande da aba atual, com o ícone dela, e o círculo com a inicial e a contagem de avisos. Só no celular. */
export function CabecalhoMovel() {
  const { pathname } = useLocation();
  const principais = useAbasDoGrupo('principal');
  const { data: perfil } = useMeuPerfil();
  const avisos = useAvisos();
  const [avisosAbertos, setAvisosAbertos] = useState(false);

  const chave = abaPrincipalDaRota(pathname);
  const aba = chave ? principais.find((a) => a.chave === chave) : undefined;
  const titulo = aba ? aba.nome || aba.rotulo : 'Mais';
  const inicial = (perfil?.email ?? '?').charAt(0).toUpperCase();
  const textoAvisos = avisos.total === 0 ? 'Nenhum aviso' : avisos.total === 1 ? '1 aviso' : `${avisos.total} avisos`;

  return (
    <div className="cabecalho-movel">
      <h1 className="cabecalho-movel-titulo">
        {aba ? <IconeUso alvoTipo="aba" alvoId={aba.chave} rotulo={aba.rotulo} tamanhoBase={34} /> : <IconeFuncao funcao="mais_abas" tamanho={34} />}
        <span>{titulo}</span>
      </h1>
      <button
        type="button"
        className="cabecalho-movel-avatar"
        onClick={() => setAvisosAbertos(true)}
        title={`${textoAvisos}: ver os avisos`}
        aria-label={`${textoAvisos}: ver os avisos`}
      >
        {inicial}
        {avisos.total > 0 && (
          <span className="cabecalho-movel-contagem" aria-hidden="true">
            {avisos.total}
          </span>
        )}
      </button>
      <ModalBase aberto={avisosAbertos} rotulo="Avisos" titulo="Avisos" onFechar={() => setAvisosAbertos(false)} perguntarAoDescartar={false}>
        <div className="avisos-lista" onClick={(e) => (e.target as HTMLElement).closest('button') && setAvisosAbertos(false)}>
          <IndicadorPendentes />
          <IndicadorAtrasadas />
          <IndicadorGatosVencidos />
          <IndicadorIptuVencido />
          {avisos.total === 0 && <p className="hierarquia-vazio">Nenhum aviso agora.</p>}
          <IndicadorConexao />
        </div>
      </ModalBase>
    </div>
  );
}
