import { Link } from 'react-router-dom';
import { useAbasDoGrupo } from '../components/AbasEdicao';
import { IndicadorConexao } from '../components/Avisos';
import { IconeFuncao, IconeUso } from '../components/IconeUso';
import { IconeChevron } from '../components/IconesProvisorios';
import { useSair } from '../components/Sair';
import { useMeuPerfil, usePermissoes } from '../hooks/usePermissoes';
import { useTema, type TemaPref } from '../hooks/useTema';
import { ABAS_BARRA_INFERIOR, ROTA_PRINCIPAL } from '../lib/abas';

const NOME_TEMA: Record<TemaPref, string> = { light: 'Claro', dark: 'Escuro', system: 'Sistema' };

/** Aba "Mais" do celular: as abas que não cabem na barra de baixo, o tema, a atualização dos dados e o Sair. */
export function MaisPage() {
  const { podeVer } = usePermissoes();
  const { data: perfil } = useMeuPerfil();
  const { tema, ciclarTema } = useTema();
  const sair = useSair();
  const outras = useAbasDoGrupo('principal').filter((aba) => !ABAS_BARRA_INFERIOR.includes(aba.chave) && podeVer(aba.chave));
  const email = perfil?.email ?? '';

  return (
    <div className="mais">
      <section className="mais-perfil" aria-label="Sua conta">
        <span className="mais-perfil-avatar" aria-hidden="true">
          {(email || '?').charAt(0).toUpperCase()}
        </span>
        <div className="mais-perfil-texto">
          <strong>{email}</strong>
          <IndicadorConexao />
        </div>
      </section>

      {outras.length > 0 && (
        <ul className="mais-grupo" aria-label="Outras abas">
          {outras.map((aba) => (
            <li key={aba.chave}>
              <Link to={ROTA_PRINCIPAL[aba.chave]} className="mais-linha">
                <IconeUso alvoTipo="aba" alvoId={aba.chave} rotulo={aba.rotulo} tamanhoBase={28} />
                <span className="mais-linha-texto">{aba.nome || aba.rotulo}</span>
                <IconeChevron />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ul className="mais-grupo" aria-label="Preferências">
        <li>
          <button type="button" className="mais-linha" onClick={ciclarTema} title="Trocar o tema" aria-label={`Tema: ${NOME_TEMA[tema]}. Trocar o tema`}>
            <IconeFuncao funcao={tema === 'light' ? 'tema_claro' : tema === 'dark' ? 'tema_escuro' : 'tema_sistema'} tamanho={28} />
            <span className="mais-linha-texto">Tema</span>
            <span className="mais-linha-valor">{NOME_TEMA[tema]}</span>
          </button>
        </li>
      </ul>

      <ul className="mais-grupo" aria-label="Conta">
        <li>
          <button type="button" className="mais-linha mais-linha-perigo" onClick={() => void sair()}>
            <span className="mais-linha-texto">Sair</span>
          </button>
        </li>
      </ul>
    </div>
  );
}
