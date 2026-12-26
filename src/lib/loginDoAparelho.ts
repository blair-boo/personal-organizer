import { descreverAparelho } from './aparelhos';

/**
 * O que este aparelho sabe do próprio login: se ele é lembrado, de quem é e desde quando vale.
 *
 * "Lembrar deste aparelho" marcado (o padrão): a sessão fica no localStorage e continua depois de fechar o app.
 * Desmarcado: fica no sessionStorage, que o navegador apaga ao fechar, e nada é guardado para uso offline.
 */

const CHAVE_TEMPORARIO = 'po-login-temporario';
const CHAVE_APARELHO = 'po-aparelho-id';
const CHAVE_MARCA = 'po-login-marca';
const CHAVE_LIMPEZA = 'po-limpeza-pendente';
const CHAVE_DONO_ANTERIOR = 'po-dono-anterior';

function tentar<T>(acao: () => T, seFalhar: T): T {
  try {
    return acao();
  } catch {
    return seFalhar; // armazenamento bloqueado
  }
}

/** true = "Lembrar deste aparelho" está desmarcado: nada pode ser guardado no aparelho. */
export function loginTemporario(): boolean {
  return tentar(() => sessionStorage.getItem(CHAVE_TEMPORARIO) === 'sim', false);
}

/** Onde o supabase-js guarda a sessão. Segue a escolha de "Lembrar deste aparelho". */
export const armazenamentoDaSessao = {
  getItem: (chave: string): string | null => tentar(() => (loginTemporario() ? sessionStorage : localStorage).getItem(chave), null),
  setItem: (chave: string, valor: string): void => tentar(() => (loginTemporario() ? sessionStorage : localStorage).setItem(chave, valor), undefined),
  removeItem: (chave: string): void => tentar(() => (loginTemporario() ? sessionStorage : localStorage).removeItem(chave), undefined),
};

/** Troca a escolha e leva junto a sessão que já está aberta. */
export function definirLembrar(lembrar: boolean, chaveDaSessao: string): void {
  if (lembrar === !loginTemporario()) return;
  const chaves = [chaveDaSessao, CHAVE_MARCA];
  const valores = chaves.map((chave) => armazenamentoDaSessao.getItem(chave));
  chaves.forEach((chave) => armazenamentoDaSessao.removeItem(chave));
  tentar(() => (lembrar ? sessionStorage.removeItem(CHAVE_TEMPORARIO) : sessionStorage.setItem(CHAVE_TEMPORARIO, 'sim')), undefined);
  chaves.forEach((chave, i) => {
    const valor = valores[i];
    if (valor !== null) armazenamentoDaSessao.setItem(chave, valor);
  });
}

/** Depois de sair, o próximo login volta ao padrão (lembrar). */
export function esquecerEscolhaDeLembrar(): void {
  tentar(() => sessionStorage.removeItem(CHAVE_TEMPORARIO), undefined);
}

/** Id sorteado neste aparelho, que liga o login à linha dele em Settings > App. Não identifica a pessoa. */
export function idDoAparelho(): string {
  const guardado = tentar(() => localStorage.getItem(CHAVE_APARELHO), null);
  if (guardado) return guardado;
  const novo = crypto.randomUUID();
  tentar(() => localStorage.setItem(CHAVE_APARELHO, novo), undefined);
  return novo;
}

export function descricaoDesteAparelho(): string {
  const instalado = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return descreverAparelho({ userAgent: navigator.userAgent, pontosDeToque: navigator.maxTouchPoints, instalado });
}

/**
 * Marca de que há um login aberto aqui. Só é tirada quando o login termina pelo app. Se ela continua e a sessão
 * sumiu, o login foi encerrado de fora (deslogado à distância ou vencido) e os dados guardados precisam ser apagados.
 */
export interface MarcaDoLogin {
  usuarioId: string;
  entrouEm: string | null;
}

export function lerMarcaDoLogin(): MarcaDoLogin | null {
  return tentar(() => JSON.parse(armazenamentoDaSessao.getItem(CHAVE_MARCA) ?? 'null') as MarcaDoLogin | null, null);
}

export function gravarMarcaDoLogin(marca: MarcaDoLogin | null): void {
  if (marca) armazenamentoDaSessao.setItem(CHAVE_MARCA, JSON.stringify(marca));
  else armazenamentoDaSessao.removeItem(CHAVE_MARCA);
}

/** Limpeza começada e não terminada (o app foi fechado no meio): recomeça na próxima abertura. */
export function limpezaPendente(): boolean {
  return tentar(() => localStorage.getItem(CHAVE_LIMPEZA) === 'sim', false);
}

export function marcarLimpezaPendente(pendente: boolean): void {
  tentar(() => (pendente ? localStorage.setItem(CHAVE_LIMPEZA, 'sim') : localStorage.removeItem(CHAVE_LIMPEZA)), undefined);
}

/**
 * Login vencido com alterações sem enviar: elas esperam a mesma pessoa entrar de novo.
 * Se outra pessoa entrar, são apagadas.
 */
export function lerDonoAnterior(): string | null {
  return tentar(() => localStorage.getItem(CHAVE_DONO_ANTERIOR), null);
}

export function gravarDonoAnterior(usuarioId: string | null): void {
  tentar(() => (usuarioId ? localStorage.setItem(CHAVE_DONO_ANTERIOR, usuarioId) : localStorage.removeItem(CHAVE_DONO_ANTERIOR)), undefined);
}
