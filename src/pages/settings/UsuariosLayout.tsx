import { Outlet } from 'react-router-dom';
import { NavAbas } from '../../components/NavAbas';

/** Settings > Usuários: os logins do app e a família, em sub-abas. */
export function UsuariosLayout() {
  return (
    <div>
      <NavAbas grupo="usuarios" className="app-subnav" rota={(chave) => `/settings/usuarios/${chave.split(':')[1]}`} />
      <div className="app-subnav-conteudo">
        <Outlet />
      </div>
    </div>
  );
}
