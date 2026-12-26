import { describe, expect, it } from 'vitest';
import { nomeVazioInvalido, resolverAbas } from './abas';

describe('resolverAbas', () => {
  it('mantém a ordem e os nomes padrão sem configuração', () => {
    const abas = resolverAbas('apartamento', []);
    expect(abas.map((a) => a.nome)).toEqual(['Itens', 'Projetos', 'Tarefas', 'Documentos']);
  });

  it('aplica nome e ordem salvos', () => {
    const abas = resolverAbas('apartamento', [
      { chave: 'apartamento:tarefas', nome: 'Reparos', ordem: 0 },
      { chave: 'apartamento:itens', nome: null, ordem: 1 },
      { chave: 'apartamento:projetos', nome: '', ordem: 2 },
    ]);
    expect(abas.map((a) => a.chave)).toEqual(['apartamento:tarefas', 'apartamento:itens', 'apartamento:projetos', 'apartamento:documentos']);
    expect(abas.map((a) => a.nome)).toEqual(['Reparos', 'Itens', '', 'Documentos']);
  });
});

describe('abas principais', () => {
  it('começa por Hoje e põe Storage logo depois de Apartamento', () => {
    const nomes = resolverAbas('principal', []).map((a) => a.nome);
    expect(nomes).toEqual(['Hoje', 'Finanças', 'Apartamento', 'Storage', 'Documentos', 'Settings']);
  });
});

describe('nomeVazioInvalido', () => {
  it('exige nome quando não há ícone', () => {
    expect(nomeVazioInvalido('', false)).toBe(true);
    expect(nomeVazioInvalido('  ', false)).toBe(true);
    expect(nomeVazioInvalido('', true)).toBe(false);
    expect(nomeVazioInvalido('Itens', false)).toBe(false);
  });
});
