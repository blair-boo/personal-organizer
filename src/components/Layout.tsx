import { EsquemasPersonalizados } from './EsquemasPersonalizados';
import type { ReactNode } from 'react';
import { useTema, type TemaPref } from '../hooks/useTema';
import { APP_NAME } from '../config';
import { ROTA_PRINCIPAL } from '../lib/abas';
import { DialogosProvider } from './Dialogo';
import { AbasEdicaoProvider, useAbasEdicaoOpcional } from './AbasEdicao';
import { IndicadorAtrasadas, IndicadorConexao, IndicadorGatosVencidos, IndicadorIptuVencido, IndicadorPendentes } from './Avisos';
import { BarraInferior } from './BarraInferior';
import { CabecalhoMovel } from './CabecalhoMovel';
import { IconeFuncao } from './IconeUso';
import { NavAbas } from './NavAbas';
import { PainelEdicaoAbas } from './PainelEdicaoAbas';
import { useSair } from './Sair';

const TEMA_INFO: Record<TemaPref, { titulo: string }> = {
  light: { titulo: 'Tema: claro (clique para escuro)' },
  dark: { titulo: 'Tema: escuro (clique para sistema)' },
  system: { titulo: 'Tema: sistema (clique para claro)' },
};

export function Layout({ children }: { children: ReactNode }) {
  return (
    <DialogosProvider>
      <AbasEdicaoProvider>
        <LayoutInterno>{children}</LayoutInterno>
      </AbasEdicaoProvider>
    </DialogosProvider>
  );
}

/**
 * No computador: cabeçalho com nome do app, avisos e abas no topo. No celular (até 640px) o CSS
 * troca isso pelo cabeçalho com título grande (CabecalhoMovel) e pela barra de abas embaixo.
 */
function LayoutInterno({ children }: { children: ReactNode }) {
  const sair = useSair();
  const { tema, ciclarTema } = useTema();
  const edicao = useAbasEdicaoOpcional();
  const editando = edicao?.editando ?? false;

  return (
    <div className="app-layout">
      <EsquemasPersonalizados />
      <header className="app-header">
        <div className="app-header-top">
          <h1 className="app-title">{APP_NAME}</h1>
          <IndicadorPendentes />
          <IndicadorAtrasadas />
          <IndicadorGatosVencidos />
          <IndicadorIptuVencido />
          <IndicadorConexao />
          <button type="button" onClick={ciclarTema} className="tema-toggle" title={TEMA_INFO[tema].titulo} aria-label={TEMA_INFO[tema].titulo}>
            <IconeFuncao funcao={tema === 'light' ? 'tema_claro' : tema === 'dark' ? 'tema_escuro' : 'tema_sistema'} />
          </button>
          <button type="button" onClick={() => void sair()} className="logout-button">
            Sair
          </button>
        </div>
        <CabecalhoMovel />
        <NavAbas grupo="principal" className="app-nav" rota={(chave) => ROTA_PRINCIPAL[chave]} />
        {editando && <PainelEdicaoAbas />}
      </header>
      <main className="app-main">{children}</main>
      <BarraInferior />
    </div>
  );
}
