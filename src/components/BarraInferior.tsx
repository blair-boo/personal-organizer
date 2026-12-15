import { NavLink, useLocation } from 'react-router-dom';
import { useAbasDoGrupo } from './AbasEdicao';
import { IconeFuncao, IconeUso } from './IconeUso';
import { usePermissoes } from '../hooks/usePermissoes';
import { ABAS_BARRA_INFERIOR, abaPrincipalDaRota, ROTA_PRINCIPAL } from '../lib/abas';

/**
 * Barra de abas fixa embaixo, só no celular (o CSS esconde no computador). Mostra as abas de
 * ABAS_BARRA_INFERIOR, na ordem configurada, e "Mais", que reúne as outras abas, o tema e o Sair.
 */
export function BarraInferior() {
  const { podeVer } = usePermissoes();
  const { pathname } = useLocation();
  const abas = useAbasDoGrupo('principal').filter((aba) => ABAS_BARRA_INFERIOR.includes(aba.chave) && podeVer(aba.chave));
  const atual = abaPrincipalDaRota(pathname);
  // Storage e Settings não têm lugar na barra: quem está nelas vê "Mais" marcado.
  const maisAtivo = pathname.startsWith('/mais') || (atual !== null && !ABAS_BARRA_INFERIOR.includes(atual));

  return (
    <nav className="barra-inferior" aria-label="Abas principais">
      {abas.map((aba) => {
        const nome = aba.nome || aba.rotulo;
        return (
          <NavLink key={aba.chave} to={ROTA_PRINCIPAL[aba.chave]} className="barra-inferior-aba" title={nome} aria-label={nome}>
            <span className="barra-inferior-icone">
              <IconeUso alvoTipo="aba" alvoId={aba.chave} rotulo={aba.rotulo} tamanhoBase={26} />
            </span>
            <span className="barra-inferior-nome">{nome}</span>
          </NavLink>
        );
      })}
      <NavLink to="/mais" className={`barra-inferior-aba${maisAtivo ? ' active' : ''}`} title="Mais" aria-label="Mais">
        <span className="barra-inferior-icone">
          <IconeFuncao funcao="mais_abas" tamanho={26} />
        </span>
        <span className="barra-inferior-nome">Mais</span>
      </NavLink>
    </nav>
  );
}
