import { beforeEach, describe, expect, it, vi } from 'vitest';
import { armazenamentoDaSessao, definirLembrar, gravarMarcaDoLogin, idDoAparelho, lerMarcaDoLogin, loginTemporario } from './loginDoAparelho';

function armazenamentoFalso() {
  const dados = new Map<string, string>();
  return {
    dados,
    getItem: (c: string) => dados.get(c) ?? null,
    setItem: (c: string, v: string) => void dados.set(c, v),
    removeItem: (c: string) => void dados.delete(c),
  };
}

let local = armazenamentoFalso();
let daAba = armazenamentoFalso();

beforeEach(() => {
  local = armazenamentoFalso();
  daAba = armazenamentoFalso();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', daAba);
});

describe('lembrar deste aparelho', () => {
  it('por padrão a sessão fica guardada depois de fechar o app', () => {
    armazenamentoDaSessao.setItem('sessao', 'x');
    expect(loginTemporario()).toBe(false);
    expect(local.dados.get('sessao')).toBe('x');
  });

  it('desmarcado, a sessão e a marca saem do localStorage', () => {
    armazenamentoDaSessao.setItem('sessao', 'x');
    gravarMarcaDoLogin({ usuarioId: 'u1', entrouEm: null });
    definirLembrar(false, 'sessao');
    expect(loginTemporario()).toBe(true);
    expect([...local.dados.keys()]).toEqual([]);
    expect(armazenamentoDaSessao.getItem('sessao')).toBe('x');
    expect(lerMarcaDoLogin()?.usuarioId).toBe('u1');
  });

  it('marcar de novo devolve a sessão para o localStorage', () => {
    armazenamentoDaSessao.setItem('sessao', 'x');
    definirLembrar(false, 'sessao');
    definirLembrar(true, 'sessao');
    expect(local.dados.get('sessao')).toBe('x');
    expect([...daAba.dados.keys()]).toEqual([]);
  });

  it('o id do aparelho não muda entre logins', () => {
    const id = idDoAparelho();
    definirLembrar(false, 'sessao');
    expect(idDoAparelho()).toBe(id);
  });
});
