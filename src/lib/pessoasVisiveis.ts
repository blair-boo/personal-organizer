import type { CasalMembro, PessoaDocumentos } from '../types';

/**
 * Pessoas de Documentos > Pessoais que este login enxerga. Espelha `ve_pessoa_de` da migration 0037
 * (o banco já não devolve os documentos das outras; aqui é só para a tela não mostrar abas vazias):
 *  - a própria pessoa (ligada ao login);
 *  - os casais de que a própria pessoa faz parte;
 *  - para o admin, também as pessoas sem login, e os casais sem nenhum membro com outro login.
 */
export function pessoasVisiveis(
  pessoas: PessoaDocumentos[],
  membros: CasalMembro[],
  usuarioId: string | undefined,
  admin: boolean
): PessoaDocumentos[] {
  if (!usuarioId) return [];
  const porId = new Map(pessoas.map((p) => [p.id, p]));
  const loginsDoCasal = (casalId: string) =>
    membros.filter((m) => m.casal_id === casalId).map((m) => porId.get(m.pessoa_id)?.usuario_id ?? null);
  return pessoas.filter((p) => {
    if (p.usuario_id === usuarioId) return true;
    const logins = loginsDoCasal(p.id);
    if (logins.includes(usuarioId)) return true;
    return admin && p.usuario_id === null && logins.every((login) => login === null || login === usuarioId);
  });
}
