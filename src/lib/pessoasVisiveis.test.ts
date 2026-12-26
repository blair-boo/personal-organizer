import { describe, expect, it } from 'vitest';
import type { DocumentosAcesso, NivelAcessoDocumentos, PessoaDocumentos } from '../types';
import { nivelEmComum, nivelNaFamilia, nivelNaPessoa, nivelNoDocumento, pessoasVisiveis, podeEditarCadastro, podeExcluirCadastro, type QuemUsa } from './pessoasVisiveis';

const pessoa = (id: string, usuario_id: string | null, nivel_acesso: NivelAcessoDocumentos = 'ver'): PessoaDocumentos => ({
  id, nome: id, ordem: 0, tipo: 'pessoa', usuario_id, papel: null, nivel_acesso, participa_tarefas: false,
});

const mariana = pessoa('mariana', 'u-mari');
const eduardo = pessoa('eduardo', 'u-edu', 'criar');
const avo = pessoa('avo', 'u-avo', 'ver');
const lia = pessoa('lia', null);
const todas = [mariana, eduardo, avo, lia];
const admin: QuemUsa = { usuarioId: 'u-mari', admin: true, editaAba: true };
const edu: QuemUsa = { usuarioId: 'u-edu', admin: false, editaAba: true };
const quemAvo: QuemUsa = { usuarioId: 'u-avo', admin: false, editaAba: true };
const semAcessos: DocumentosAcesso[] = [];
const ids = (lista: PessoaDocumentos[]) => lista.map((p) => p.id);

describe('quem cada login vê', () => {
  it('a si e quem não tem login; nem o admin vê os de outro login', () => {
    expect(ids(pessoasVisiveis(todas, semAcessos, admin))).toEqual(['mariana', 'lia']);
    expect(ids(pessoasVisiveis(todas, semAcessos, edu))).toEqual(['eduardo', 'lia']);
  });

  it('o que outro login liberou aparece com o nível liberado, só para quem recebeu', () => {
    const acessos: DocumentosAcesso[] = [{ dono_id: 'u-mari', convidado_id: 'u-edu', nivel: 'ver' }];
    expect(nivelNaPessoa(mariana, todas, acessos, edu)).toBe(1);
    expect(nivelNaPessoa(mariana, todas, acessos, quemAvo)).toBe(0);
    expect(nivelNaPessoa(eduardo, todas, acessos, admin)).toBe(0);
  });

  it('sem login, ou login sem pessoa ligada, não vê ninguém', () => {
    expect(pessoasVisiveis(todas, semAcessos, { usuarioId: undefined, admin: true, editaAba: true })).toEqual([]);
    expect(pessoasVisiveis(todas, semAcessos, { usuarioId: 'u-novo', admin: false, editaAba: true })).toEqual([]);
  });
});

describe('níveis', () => {
  it('nos próprios documentos sempre tudo; nos de quem não tem login, o nível na família', () => {
    expect(nivelNaPessoa(avo, todas, semAcessos, quemAvo)).toBe(3);
    expect(nivelNaPessoa(lia, todas, semAcessos, quemAvo)).toBe(1);
    expect(nivelNaPessoa(lia, todas, semAcessos, edu)).toBe(2);
    expect(nivelNaPessoa(lia, todas, semAcessos, admin)).toBe(3);
  });

  it('sem permissão de editar a aba, o máximo é ver', () => {
    const soVe = { ...edu, editaAba: false };
    expect(nivelNaFamilia(todas, soVe)).toBe(1);
    expect(nivelNaPessoa(eduardo, todas, semAcessos, soVe)).toBe(1);
  });

  it('em comum: quem participa, ou todos quando alguém não tem login', () => {
    expect(nivelEmComum(['mariana', 'eduardo'], todas, edu)).toBe(2);
    expect(nivelEmComum(['mariana', 'eduardo'], todas, quemAvo)).toBe(0);
    expect(nivelEmComum(['mariana', 'lia'], todas, quemAvo)).toBe(1);
    expect(nivelNoDocumento({ pessoa_id: null, participantes: ['eduardo', 'avo'] }, todas, semAcessos, admin)).toBe(0);
    expect(nivelNoDocumento({ pessoa_id: 'lia', participantes: null }, todas, semAcessos, edu)).toBe(2);
  });
});

describe('cadastro das pessoas', () => {
  it('criar e editar corrige quem não tem login, mas não exclui; cada um cuida do próprio', () => {
    expect(podeEditarCadastro(lia, todas, edu)).toBe(true);
    expect(podeExcluirCadastro(lia, todas, edu)).toBe(false);
    expect(podeEditarCadastro(mariana, todas, edu)).toBe(false);
    expect(podeEditarCadastro(avo, todas, quemAvo)).toBe(true);
    expect(podeEditarCadastro(lia, todas, quemAvo)).toBe(false);
    expect(podeExcluirCadastro(lia, todas, admin)).toBe(true);
  });
});
