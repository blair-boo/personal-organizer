/**
 * Regras puras de "Aparelhos" (Settings > App): como cada aparelho é descrito e até quando o login vale.
 * O banco é quem decide se o login ainda vale (migration 0042).
 */

/** Espelha validade_do_login() da migration 0042. */
export const VALIDADE_DO_LOGIN_DIAS = 90;
const DIA_MS = 24 * 60 * 60 * 1000;

export interface AmbienteDoAparelho {
  userAgent: string;
  /** O iPad se apresenta como Mac: só a tela de toque denuncia. */
  pontosDeToque: number;
  /** Aberto pelo ícone na tela de início (ou instalado no computador). */
  instalado: boolean;
}

function modelo({ userAgent, pontosDeToque }: AmbienteDoAparelho): string {
  if (/iPhone/.test(userAgent)) return 'iPhone';
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && pontosDeToque > 1)) return 'iPad';
  if (/Android/.test(userAgent)) return /Mobile/.test(userAgent) ? 'Celular Android' : 'Tablet Android';
  if (/Macintosh/.test(userAgent)) return 'Mac';
  if (/Windows/.test(userAgent)) return 'Computador Windows';
  if (/Linux|CrOS/.test(userAgent)) return 'Computador';
  return 'Aparelho';
}

function navegador(userAgent: string): string {
  if (/Edg(e|A|iOS)?\//.test(userAgent)) return 'Edge';
  if (/Firefox\/|FxiOS\//.test(userAgent)) return 'Firefox';
  if (/OPR\//.test(userAgent)) return 'Opera';
  if (/SamsungBrowser\//.test(userAgent)) return 'Samsung Internet';
  if (/Chrome\/|CriOS\//.test(userAgent)) return 'Chrome';
  if (/Safari\//.test(userAgent)) return 'Safari';
  return 'navegador';
}

/** Ex.: "iPhone, app na tela de início", "Mac, Safari". */
export function descreverAparelho(ambiente: AmbienteDoAparelho): string {
  const onde = ambiente.instalado ? (/^(iP|Celular|Tablet)/.test(modelo(ambiente)) ? 'app na tela de início' : 'app instalado') : navegador(ambiente.userAgent);
  return `${modelo(ambiente)}, ${onde}`;
}

/**
 * Quando a senha foi digitada, lido do token (`amr` guarda a hora de cada etapa do login).
 * O token renovado mantém essa hora, então ela serve para contar os 90 dias.
 */
export function inicioDoLogin(accessToken: string): Date | null {
  try {
    const corpo = accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { amr } = JSON.parse(atob(corpo)) as { amr?: { timestamp?: number }[] };
    const horas = (amr ?? []).map((etapa) => etapa.timestamp).filter((hora): hora is number => typeof hora === 'number');
    return horas.length > 0 ? new Date(Math.min(...horas) * 1000) : null;
  } catch {
    return null;
  }
}

export function vencimentoDoLogin(entrouEm: Date): Date {
  return new Date(entrouEm.getTime() + VALIDADE_DO_LOGIN_DIAS * DIA_MS);
}

/** "hoje, 15:13" ou "20/12/2026, 21:40". */
export function formatarUltimoUso(data: Date, agora = new Date()): string {
  const hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return data.toDateString() === agora.toDateString() ? `hoje, ${hora}` : `${data.toLocaleDateString('pt-BR')}, ${hora}`;
}

interface SituacaoDosDados {
  logado: boolean;
  lembrado: boolean;
  dados_apagados_em: string | null;
}

/** O que se sabe dos dados guardados em um aparelho. Logado: nada a dizer. */
export function textoDosDadosGuardados({ logado, lembrado, dados_apagados_em }: SituacaoDosDados, agora = new Date()): string | null {
  if (logado) return null;
  if (dados_apagados_em) return `Dados guardados nele: apagados (${formatarUltimoUso(new Date(dados_apagados_em), agora)}).`;
  if (!lembrado) return 'Não guardava dados nele.';
  return 'Dados guardados nele: serão apagados quando ele abrir o app com internet.';
}
