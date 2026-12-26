import type { PessoaDocumentos, ResponsavelTipo, TarefaManutencao } from '../types';

/**
 * Responsáveis das tarefas: nenhum (atribuir depois), uma pessoa, ou quem participa das tarefas
 * (marcado em Settings > Usuários > Família), que pode ser "qualquer um" deles ou todos "juntos".
 * `participantes` são os ids de quem participa.
 */

type DadosDoResponsavel = Pick<TarefaManutencao, 'responsavel_tipo' | 'responsavel_pessoa_id'>;

export const SEM_RESPONSAVEL: DadosDoResponsavel = { responsavel_tipo: 'nenhum', responsavel_pessoa_id: null };

/** "Qualquer um" e "Juntos" só fazem sentido com pelo menos duas pessoas. */
const MINIMO_PARA_DIVIDIR = 2;

/** Pessoas de verdade, sem o cadastro antigo de casal. */
export function pessoasIndividuais(pessoas: PessoaDocumentos[]): PessoaDocumentos[] {
  return pessoas.filter((p) => p.tipo === 'pessoa');
}

/** Ids de quem participa das tarefas. */
export function participantesDasTarefas(pessoas: PessoaDocumentos[]): string[] {
  return pessoasIndividuais(pessoas)
    .filter((p) => p.participa_tarefas)
    .map((p) => p.id);
}

/** Pessoas que aparecem nas telas de tarefas: quem participa e quem ainda tem alguma tarefa atribuída. */
export function pessoasDasTarefas(pessoas: PessoaDocumentos[], tarefas: Pick<TarefaManutencao, 'responsavel_pessoa_id'>[]): PessoaDocumentos[] {
  const comTarefa = new Set(tarefas.map((t) => t.responsavel_pessoa_id));
  return pessoasIndividuais(pessoas).filter((p) => p.participa_tarefas || comTarefa.has(p.id));
}

export function daParaDividir(participantes: string[]): boolean {
  return participantes.length >= MINIMO_PARA_DIVIDIR;
}

export interface OpcaoResponsavel extends DadosDoResponsavel {
  /** Valor estável para o campo de escolha. */
  chave: string;
  rotulo: string;
}

/** Escolhas ao atribuir: nenhuma, cada participante e, se houver dois ou mais, "Qualquer um" e "Juntos". A pessoa já escolhida continua na lista mesmo se deixou de participar. */
export function opcoesDeResponsavel(pessoas: PessoaDocumentos[], atual?: DadosDoResponsavel): OpcaoResponsavel[] {
  const participantes = participantesDasTarefas(pessoas);
  const naLista = pessoasIndividuais(pessoas).filter((p) => participantes.includes(p.id) || p.id === atual?.responsavel_pessoa_id);
  return [
    { chave: 'nenhum', rotulo: 'Nenhuma (atribuir depois)', ...SEM_RESPONSAVEL },
    ...naLista.map((p): OpcaoResponsavel => ({ chave: `pessoa:${p.id}`, rotulo: p.nome, responsavel_tipo: 'pessoa', responsavel_pessoa_id: p.id })),
    ...(daParaDividir(participantes)
      ? [
          { chave: 'qualquer', rotulo: 'Qualquer um', responsavel_tipo: 'qualquer' as const, responsavel_pessoa_id: null },
          { chave: 'juntos', rotulo: 'Juntos', responsavel_tipo: 'juntos' as const, responsavel_pessoa_id: null },
        ]
      : []),
  ];
}

/** A chave da escolha que corresponde ao responsável atual da tarefa. */
export function chaveDoResponsavel(r: DadosDoResponsavel): string {
  if (r.responsavel_tipo === 'pessoa' && r.responsavel_pessoa_id) return `pessoa:${r.responsavel_pessoa_id}`;
  if (r.responsavel_tipo === 'qualquer' || r.responsavel_tipo === 'juntos') return r.responsavel_tipo;
  return 'nenhum';
}

/** Pessoas ligadas à tarefa: a própria pessoa, ou todos os que participam. */
export function pessoasDoResponsavel(r: DadosDoResponsavel, participantes: string[]): string[] {
  if (r.responsavel_tipo === 'pessoa' && r.responsavel_pessoa_id) return [r.responsavel_pessoa_id];
  if (r.responsavel_tipo === 'qualquer' || r.responsavel_tipo === 'juntos') return participantes;
  return [];
}

/** "Ana", "Ana e Bia", "Ana, Bia e Caio" (ou com "ou"). */
export function juntarNomes(nomes: string[], conjuncao: 'e' | 'ou' = 'e'): string {
  if (nomes.length < 2) return nomes[0] ?? '';
  return `${nomes.slice(0, -1).join(', ')} ${conjuncao} ${nomes[nomes.length - 1]}`;
}

/** Texto curto do responsável: "Mariana", "Qualquer um (Eduardo ou Mariana)", "Juntos (Eduardo e Mariana)". Vazio se não há. */
export function textoDoResponsavel(r: DadosDoResponsavel, participantes: string[], nomePorId: Map<string, string>): string {
  const nomes = pessoasDoResponsavel(r, participantes).map((id) => nomePorId.get(id)).filter((n): n is string => !!n);
  if (r.responsavel_tipo === 'pessoa') return nomes[0] ?? '';
  if (r.responsavel_tipo === 'qualquer' && nomes.length > 0) return `Qualquer um (${juntarNomes(nomes, 'ou')})`;
  if (r.responsavel_tipo === 'juntos' && nomes.length > 0) return `Juntos (${juntarNomes(nomes)})`;
  return '';
}

/**
 * Quem já vem marcado em "Feita hoje". Juntos: todos os que participam. Qualquer um: quem está
 * usando o app, se participar, senão todos. Uma pessoa: ela. Sem responsável:
 * quem está usando o app, se participar.
 */
export function pessoasPadraoDaExecucao(r: DadosDoResponsavel, participantes: string[], pessoaLogadaId: string | null): string[] {
  const doResponsavel = pessoasDoResponsavel(r, participantes);
  switch (r.responsavel_tipo as ResponsavelTipo) {
    case 'pessoa':
      return doResponsavel;
    case 'juntos':
      return doResponsavel;
    case 'qualquer':
      return pessoaLogadaId && doResponsavel.includes(pessoaLogadaId) ? [pessoaLogadaId] : doResponsavel;
    default:
      return pessoaLogadaId && participantes.includes(pessoaLogadaId) ? [pessoaLogadaId] : [];
  }
}

/** A tarefa é dessa pessoa: atribuída a ela, ou dividida entre os participantes (qualquer um ou juntos) sendo ela um deles. */
export function tarefaDaPessoa(r: DadosDoResponsavel, pessoaId: string, participantes: string[]): boolean {
  return pessoasDoResponsavel(r, participantes).includes(pessoaId);
}

/** Sem responsável de verdade (inclui a dividida quando ninguém participa). */
export function semResponsavel(r: DadosDoResponsavel, participantes: string[]): boolean {
  return pessoasDoResponsavel(r, participantes).length === 0;
}

/** Em que coluna do kanban por pessoa a tarefa cai. */
export function colunaDoResponsavel(r: DadosDoResponsavel, participantes: string[]): string {
  if (semResponsavel(r, participantes)) return 'sem';
  if (r.responsavel_tipo === 'pessoa') return `pessoa:${r.responsavel_pessoa_id}`;
  return r.responsavel_tipo;
}

/** O que gravar na tarefa quando o cartão é solto numa coluna do kanban por pessoa. */
export function responsavelDaColuna(coluna: string, participantes: string[]): DadosDoResponsavel | null {
  if (coluna === 'sem') return SEM_RESPONSAVEL;
  if (coluna.startsWith('pessoa:')) return { responsavel_tipo: 'pessoa', responsavel_pessoa_id: coluna.slice('pessoa:'.length) };
  if ((coluna === 'qualquer' || coluna === 'juntos') && daParaDividir(participantes)) return { responsavel_tipo: coluna, responsavel_pessoa_id: null };
  return null;
}
