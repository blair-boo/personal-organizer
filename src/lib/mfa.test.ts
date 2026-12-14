import { describe, expect, it } from 'vitest';
import { codigoValido, normalizarCodigo, precisaCadastrarAutenticador, precisaDeCodigo } from './mfa';

describe('verificação em duas etapas', () => {
  it('pede o código só de quem tem autenticador e ainda está no nível 1', () => {
    expect(precisaDeCodigo({ currentLevel: 'aal1', nextLevel: 'aal2' })).toBe(true);
    expect(precisaDeCodigo({ currentLevel: 'aal2', nextLevel: 'aal2' })).toBe(false);
    expect(precisaDeCodigo({ currentLevel: 'aal1', nextLevel: 'aal1' })).toBe(false);
    expect(precisaDeCodigo(null)).toBe(false);
  });

  it('obriga só o admin sem autenticador', () => {
    expect(precisaCadastrarAutenticador(true, 0)).toBe(true);
    expect(precisaCadastrarAutenticador(true, 1)).toBe(false);
    expect(precisaCadastrarAutenticador(false, 0)).toBe(false);
  });

  it('aceita 6 dígitos, com ou sem espaço', () => {
    expect(codigoValido('123456')).toBe(true);
    expect(codigoValido('123 456')).toBe(true);
    expect(normalizarCodigo(' 123 456 ')).toBe('123456');
    expect(codigoValido('12345')).toBe(false);
    expect(codigoValido('abcdef')).toBe(false);
  });
});
