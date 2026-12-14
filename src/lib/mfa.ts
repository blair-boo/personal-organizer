/**
 * Verificação em duas etapas (MFA) com app autenticador (TOTP), pelo Supabase Auth.
 * Regras de tela; o banco exige o código (aal2) de quem já tem autenticador (migration 0038).
 */

/** Até dois autenticadores por login (ex.: celular e iPad), para não ficar trancado ao perder um. */
export const MAXIMO_AUTENTICADORES = 2;

export interface NivelMfa {
  currentLevel: string | null;
  nextLevel: string | null;
}

/** Já entrou com senha, tem autenticador e ainda não digitou o código nesta sessão. */
export function precisaDeCodigo(nivel: NivelMfa | null): boolean {
  return !!nivel && nivel.nextLevel === 'aal2' && nivel.currentLevel !== 'aal2';
}

/** Admin sem nenhum autenticador confirmado precisa cadastrar um antes de usar o app. */
export function precisaCadastrarAutenticador(admin: boolean, confirmados: number): boolean {
  return admin && confirmados === 0;
}

/** Código de 6 dígitos do app autenticador (espaços ignorados). */
export function normalizarCodigo(texto: string): string {
  return texto.replace(/\s+/g, '');
}

export function codigoValido(texto: string): boolean {
  return /^\d{6}$/.test(normalizarCodigo(texto));
}
