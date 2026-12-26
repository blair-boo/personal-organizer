import { describe, expect, it } from 'vitest';
import {
  chaveDoResponsavel,
  colunaDoResponsavel,
  juntarNomes,
  opcoesDeResponsavel,
  participantesDasTarefas,
  pessoasDasTarefas,
  pessoasPadraoDaExecucao,
  responsavelDaColuna,
  semResponsavel,
  SEM_RESPONSAVEL,
  tarefaDaPessoa,
  textoDoResponsavel,
} from './responsaveis';
import type { PessoaDocumentos } from '../types';

const pessoa = (id: string, nome: string, participa_tarefas = true): PessoaDocumentos => ({ id, nome, ordem: 0, tipo: 'pessoa', usuario_id: null, papel: null, nivel_acesso: 'ver', participa_tarefas });
const pessoas = [pessoa('e', 'Eduardo'), pessoa('m', 'Mariana'), pessoa('l', 'Lia', false)];
const participantes = participantesDasTarefas(pessoas);
const nomes = new Map([['e', 'Eduardo'], ['m', 'Mariana']]);

const pessoaM = { responsavel_tipo: 'pessoa' as const, responsavel_pessoa_id: 'm' };
const qualquer = { responsavel_tipo: 'qualquer' as const, responsavel_pessoa_id: null };
const juntos = { responsavel_tipo: 'juntos' as const, responsavel_pessoa_id: null };

describe('opcoesDeResponsavel', () => {
  it('nenhuma, cada participante, Qualquer um e Juntos; quem não participa fica de fora', () => {
    expect(opcoesDeResponsavel(pessoas).map((o) => o.rotulo)).toEqual(['Nenhuma (atribuir depois)', 'Eduardo', 'Mariana', 'Qualquer um', 'Juntos']);
  });

  it('com um participante só não há Qualquer um nem Juntos', () => {
    expect(opcoesDeResponsavel([pessoas[0], pessoas[2]]).map((o) => o.rotulo)).toEqual(['Nenhuma (atribuir depois)', 'Eduardo']);
  });

  it('a pessoa já atribuída continua na lista mesmo sem participar', () => {
    expect(opcoesDeResponsavel(pessoas, { responsavel_tipo: 'pessoa', responsavel_pessoa_id: 'l' }).map((o) => o.rotulo)).toContain('Lia');
  });

  it('a chave da escolha volta ao responsável da tarefa', () => {
    for (const o of opcoesDeResponsavel(pessoas)) expect(chaveDoResponsavel(o)).toBe(o.chave);
  });
});

describe('pessoasDasTarefas', () => {
  it('quem participa e quem ainda tem tarefa', () => {
    expect(pessoasDasTarefas(pessoas, []).map((p) => p.id)).toEqual(['e', 'm']);
    expect(pessoasDasTarefas(pessoas, [{ responsavel_pessoa_id: 'l' }]).map((p) => p.id)).toEqual(['e', 'm', 'l']);
  });
});

describe('juntarNomes', () => {
  it('uma, duas e três pessoas', () => {
    expect(juntarNomes(['Ana'])).toBe('Ana');
    expect(juntarNomes(['Ana', 'Bia'])).toBe('Ana e Bia');
    expect(juntarNomes(['Ana', 'Bia', 'Caio'], 'ou')).toBe('Ana, Bia ou Caio');
  });
});

describe('textoDoResponsavel', () => {
  it('escreve a pessoa, o qualquer um e o juntos', () => {
    expect(textoDoResponsavel(pessoaM, participantes, nomes)).toBe('Mariana');
    expect(textoDoResponsavel(qualquer, participantes, nomes)).toBe('Qualquer um (Eduardo ou Mariana)');
    expect(textoDoResponsavel(juntos, participantes, nomes)).toBe('Juntos (Eduardo e Mariana)');
    expect(textoDoResponsavel(SEM_RESPONSAVEL, participantes, nomes)).toBe('');
  });
});

describe('pessoasPadraoDaExecucao', () => {
  it('juntos: os dois', () => {
    expect(pessoasPadraoDaExecucao(juntos, participantes, 'm')).toEqual(['e', 'm']);
  });

  it('qualquer um: quem está usando o app, se participar; senão todos', () => {
    expect(pessoasPadraoDaExecucao(qualquer, participantes, 'm')).toEqual(['m']);
    expect(pessoasPadraoDaExecucao(qualquer, participantes, 'outra')).toEqual(['e', 'm']);
    expect(pessoasPadraoDaExecucao(qualquer, participantes, null)).toEqual(['e', 'm']);
  });

  it('uma pessoa: ela; sem responsável: quem está usando o app', () => {
    expect(pessoasPadraoDaExecucao({ ...pessoaM, responsavel_pessoa_id: 'e' }, participantes, 'm')).toEqual(['e']);
    expect(pessoasPadraoDaExecucao(SEM_RESPONSAVEL, participantes, 'm')).toEqual(['m']);
    expect(pessoasPadraoDaExecucao(SEM_RESPONSAVEL, participantes, null)).toEqual([]);
  });
});

describe('tarefaDaPessoa e semResponsavel', () => {
  it('a tarefa dividida é de cada participante', () => {
    expect(tarefaDaPessoa(qualquer, 'e', participantes)).toBe(true);
    expect(tarefaDaPessoa(juntos, 'm', participantes)).toBe(true);
    expect(tarefaDaPessoa(pessoaM, 'e', participantes)).toBe(false);
    expect(tarefaDaPessoa(pessoaM, 'm', participantes)).toBe(true);
  });

  it('sem participantes, a tarefa dividida fica sem responsável', () => {
    expect(semResponsavel(SEM_RESPONSAVEL, participantes)).toBe(true);
    expect(semResponsavel(qualquer, [])).toBe(true);
    expect(semResponsavel(pessoaM, participantes)).toBe(false);
  });
});

describe('kanban por pessoa', () => {
  it('coloca a tarefa na coluna certa', () => {
    expect(colunaDoResponsavel(pessoaM, participantes)).toBe('pessoa:m');
    expect(colunaDoResponsavel(qualquer, participantes)).toBe('qualquer');
    expect(colunaDoResponsavel(juntos, participantes)).toBe('juntos');
    expect(colunaDoResponsavel(SEM_RESPONSAVEL, participantes)).toBe('sem');
  });

  it('soltar numa coluna gera o responsável; qualquer um e juntos precisam de duas pessoas', () => {
    expect(responsavelDaColuna('pessoa:e', participantes)).toEqual({ responsavel_tipo: 'pessoa', responsavel_pessoa_id: 'e' });
    expect(responsavelDaColuna('juntos', participantes)).toEqual(juntos);
    expect(responsavelDaColuna('juntos', ['e'])).toBeNull();
    expect(responsavelDaColuna('sem', [])).toEqual(SEM_RESPONSAVEL);
  });
});
