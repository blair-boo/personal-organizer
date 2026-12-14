import { describe, expect, it } from 'vitest';
import type { PessoaDocumentos } from '../types';
import { pessoasVisiveis } from './pessoasVisiveis';

const pessoa = (id: string, usuario_id: string | null, tipo: 'pessoa' | 'casal' = 'pessoa'): PessoaDocumentos => ({ id, nome: id, ordem: 0, tipo, usuario_id });

const mariana = pessoa('mariana', 'u-mari');
const eduardo = pessoa('eduardo', 'u-edu');
const avo = pessoa('avo', null);
const casal = pessoa('casal', null, 'casal');
const casalSemLogin = pessoa('casal-avos', null, 'casal');
const todas = [mariana, eduardo, avo, casal, casalSemLogin];
const membros = [
  { casal_id: 'casal', pessoa_id: 'mariana' },
  { casal_id: 'casal', pessoa_id: 'eduardo' },
  { casal_id: 'casal-avos', pessoa_id: 'avo' },
];
const ids = (lista: PessoaDocumentos[]) => lista.map((p) => p.id);

describe('pessoas visíveis em Documentos > Pessoais', () => {
  it('admin vê a si, o casal dela e quem não tem login, mas não o outro login', () => {
    expect(ids(pessoasVisiveis(todas, membros, 'u-mari', true))).toEqual(['mariana', 'avo', 'casal', 'casal-avos']);
  });

  it('membro vê só a si e o casal de que faz parte', () => {
    expect(ids(pessoasVisiveis(todas, membros, 'u-edu', false))).toEqual(['eduardo', 'casal']);
  });

  it('sem login não vê ninguém', () => {
    expect(pessoasVisiveis(todas, membros, undefined, true)).toEqual([]);
  });
});
