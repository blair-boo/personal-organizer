import type { Documento, DocumentosAcesso, NivelAcessoDocumentos, PapelFamilia, PessoaDocumentos } from '../types';

/**
 * Quem vê e edita o quê em Documentos > Pessoais. Espelha as funções nivel_* da migration 0041 (o banco é
 * quem manda; aqui é só para a tela não mostrar abas vazias nem botões que seriam recusados):
 *  - a própria pessoa: tudo;
 *  - quem não tem login: o nível de quem está usando o app (o admin tem sempre tudo);
 *  - outra pessoa com login: só o que ela liberou, nem o admin vê;
 *  - documento em comum: quem participa, ou todos se algum participante não tem login, com o próprio nível.
 */

/** 0 nada, 1 só ver, 2 criar e editar sem excluir, 3 editar tudo. */
export type Nivel = 0 | 1 | 2 | 3;
export const NIVEL_VER = 1;
export const NIVEL_CRIAR = 2;
export const NIVEL_EXCLUIR = 3;

const NUMERO: Record<NivelAcessoDocumentos, Nivel> = { ver: 1, criar: 2, editar: 3 };

export const NIVEIS_ACESSO: { valor: NivelAcessoDocumentos; rotulo: string; resumo: string; explicacao: string }[] = [
  { valor: 'ver', rotulo: 'Só ver', resumo: 'só vê', explicacao: 'Abre, copia e baixa. Não muda nada.' },
  { valor: 'criar', rotulo: 'Criar e editar, sem excluir', resumo: 'cria e edita', explicacao: 'Adiciona pessoas, documentos e anexos e corrige campos. Não apaga o que já existe.' },
  { valor: 'editar', rotulo: 'Editar tudo', resumo: 'edita tudo', explicacao: 'Também exclui pessoas sem login, documentos, vistos e anexos.' },
];

export const PAPEIS_FAMILIA: { valor: PapelFamilia | null; rotulo: string }[] = [
  { valor: 'parceiro', rotulo: 'Parceiro(a)' },
  { valor: 'filho', rotulo: 'Filho(a)' },
  { valor: 'pai_mae', rotulo: 'Pai ou mãe' },
  { valor: 'irmao', rotulo: 'Irmão ou irmã' },
  { valor: 'outro', rotulo: 'Outro parente' },
  { valor: null, rotulo: 'Nenhum por enquanto' },
];

export function rotuloDoPapelNaFamilia(papel: PapelFamilia | null): string | null {
  return papel ? (PAPEIS_FAMILIA.find((p) => p.valor === papel)?.rotulo ?? null) : null;
}

export interface QuemUsa {
  usuarioId: string | undefined;
  admin: boolean;
  /** Pode editar a aba Documentos > Pessoais? Sem isso, o máximo é ver. */
  editaAba: boolean;
}

const limitar = (nivel: Nivel, quem: QuemUsa): Nivel => (quem.admin || quem.editaAba ? nivel : (Math.min(nivel, NIVEL_VER) as Nivel));

/** Nível de quem está usando o app nos documentos da família (de quem não tem login e em comum). */
export function nivelNaFamilia(pessoas: PessoaDocumentos[], quem: QuemUsa): Nivel {
  if (!quem.usuarioId) return 0;
  if (quem.admin) return 3;
  const eu = pessoas.find((p) => p.tipo === 'pessoa' && p.usuario_id === quem.usuarioId);
  return eu ? limitar(NUMERO[eu.nivel_acesso], quem) : 0;
}

export function nivelNaPessoa(pessoa: PessoaDocumentos, pessoas: PessoaDocumentos[], acessos: DocumentosAcesso[], quem: QuemUsa): Nivel {
  if (!quem.usuarioId || pessoa.tipo !== 'pessoa') return 0;
  if (pessoa.usuario_id === quem.usuarioId) return limitar(3, quem);
  if (pessoa.usuario_id === null) return nivelNaFamilia(pessoas, quem);
  const liberado = acessos.find((a) => a.dono_id === pessoa.usuario_id && a.convidado_id === quem.usuarioId);
  return liberado ? limitar(NUMERO[liberado.nivel], quem) : 0;
}

/** Nível num documento em comum das pessoas em `participantes`. */
export function nivelEmComum(participantes: string[], pessoas: PessoaDocumentos[], quem: QuemUsa): Nivel {
  const alcanca = pessoas.some((p) => participantes.includes(p.id) && p.tipo === 'pessoa' && (p.usuario_id === null || p.usuario_id === quem.usuarioId));
  return alcanca ? nivelNaFamilia(pessoas, quem) : 0;
}

export function nivelNoDocumento(documento: Pick<Documento, 'pessoa_id' | 'participantes'>, pessoas: PessoaDocumentos[], acessos: DocumentosAcesso[], quem: QuemUsa): Nivel {
  if (documento.participantes) return nivelEmComum(documento.participantes, pessoas, quem);
  const dono = pessoas.find((p) => p.id === documento.pessoa_id);
  return dono ? nivelNaPessoa(dono, pessoas, acessos, quem) : 0;
}

/** Pessoas cujos documentos este login enxerga. */
export function pessoasVisiveis(pessoas: PessoaDocumentos[], acessos: DocumentosAcesso[], quem: QuemUsa): PessoaDocumentos[] {
  return pessoas.filter((p) => nivelNaPessoa(p, pessoas, acessos, quem) >= NIVEL_VER);
}

/** Pode renomear, trocar o papel e as tarefas desta pessoa? Quem tem login cuida do próprio cadastro. */
export function podeEditarCadastro(pessoa: PessoaDocumentos, pessoas: PessoaDocumentos[], quem: QuemUsa): boolean {
  if (!quem.usuarioId) return false;
  if (quem.admin || pessoa.usuario_id === quem.usuarioId) return true;
  return pessoa.usuario_id === null && nivelNaFamilia(pessoas, quem) >= NIVEL_CRIAR;
}

export function podeExcluirCadastro(pessoa: PessoaDocumentos, pessoas: PessoaDocumentos[], quem: QuemUsa): boolean {
  if (!quem.usuarioId) return false;
  return quem.admin || (pessoa.usuario_id === null && nivelNaFamilia(pessoas, quem) >= NIVEL_EXCLUIR);
}
