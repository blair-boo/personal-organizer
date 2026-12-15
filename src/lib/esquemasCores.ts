/**
 * Esquemas de cores do app (Settings > App). Cada um tem o claro e o escuro.
 * Os padrão estão aqui e em src/styles/esquemas.css (o Original é o de base.css); um teste confere que
 * os dois batem. Os criados por cada login ficam na tabela esquemas_cores_usuario e viram CSS na hora
 * (`cssDosEsquemasPersonalizados`). A escolha vale só neste aparelho, como o tema.
 */

export const TOKENS_CORES = [
  { token: 'bg', rotulo: 'Fundo da tela' },
  { token: 'bg-raised', rotulo: 'Fundo de caixas e campos' },
  { token: 'card', rotulo: 'Cartões, listas e barra de abas' },
  { token: 'border', rotulo: 'Bordas e divisões' },
  { token: 'text', rotulo: 'Texto' },
  { token: 'text-h', rotulo: 'Títulos' },
  { token: 'primario', rotulo: 'Botão principal, pílula ativa, saldo, abertura' },
  { token: 'primario-texto', rotulo: 'Texto sobre o principal' },
  { token: 'accent', rotulo: 'Destaque (aba ativa, avatar)' },
  { token: 'accent-bg', rotulo: 'Fundo do destaque (transparente)' },
  { token: 'accent-border', rotulo: 'Borda do destaque (transparente)' },
  { token: 'danger', rotulo: 'Erro, atrasado, excluir' },
  { token: 'ok', rotulo: 'Feito, online' },
  { token: 'warn', rotulo: 'Atenção' },
  { token: 'info', rotulo: 'Informação' },
] as const;

export type TokenCor = (typeof TOKENS_CORES)[number]['token'];
export type CoresDoTema = Record<TokenCor, string>;

/** Fundo e borda do destaque são o destaque com transparência: calculados, não escolhidos. */
export const TOKENS_CALCULADOS: TokenCor[] = ['accent-bg', 'accent-border'];
const ALFA_DESTAQUE = { claro: { 'accent-bg': '14', 'accent-border': '66' }, escuro: { 'accent-bg': '29', 'accent-border': '80' } } as const;

export const ESQUEMAS_CORES = [
  { chave: 'original', nome: 'Original', claro: { 'bg': '#ede8e5', 'bg-raised': '#ece1d6', 'card': '#f8f4f0', 'border': '#f5f3ef', 'text': '#1f1a24', 'text-h': '#0f2865', 'primario': '#0f2865', 'primario-texto': '#ffffff', 'accent': '#eab74a', 'accent-bg': '#eab74a14', 'accent-border': '#eab74a66', 'danger': '#911514', 'ok': '#5dac8e', 'warn': '#f9d266', 'info': '#5d7cab' }, escuro: { 'bg': '#243452', 'bg-raised': '#2a3b58', 'card': '#2a3b58', 'border': '#413e36', 'text': '#f3f4f6', 'text-h': '#998872', 'primario': '#5d7cab', 'primario-texto': '#ffffff', 'accent': '#ab977f', 'accent-bg': '#ab977f29', 'accent-border': '#ab977f80', 'danger': '#e57373', 'ok': '#5dac8e', 'warn': '#eab74a', 'info': '#5d7cab' } },
  { chave: 'salvia', nome: 'Sálvia', claro: { 'bg': '#eef1ec', 'bg-raised': '#e2e8de', 'card': '#f9fbf7', 'border': '#f6f8f4', 'text': '#1e2620', 'text-h': '#2f4a3a', 'primario': '#3e6b50', 'primario-texto': '#ffffff', 'accent': '#c98b4f', 'accent-bg': '#c98b4f14', 'accent-border': '#c98b4f66', 'danger': '#a3312a', 'ok': '#5dac8e', 'warn': '#f9d266', 'info': '#5d7cab' }, escuro: { 'bg': '#1c2620', 'bg-raised': '#25332b', 'card': '#25332b', 'border': '#34443a', 'text': '#eef2ee', 'text-h': '#b9d3c0', 'primario': '#5f9a76', 'primario-texto': '#ffffff', 'accent': '#d9a46a', 'accent-bg': '#d9a46a29', 'accent-border': '#d9a46a80', 'danger': '#e57d73', 'ok': '#5dac8e', 'warn': '#eab74a', 'info': '#5d7cab' } },
  { chave: 'lavanda', nome: 'Lavanda', claro: { 'bg': '#efedf5', 'bg-raised': '#e4e0ef', 'card': '#fbfafe', 'border': '#f7f6fb', 'text': '#221d33', 'text-h': '#3d2f6b', 'primario': '#5b4a9e', 'primario-texto': '#ffffff', 'accent': '#e08aa0', 'accent-bg': '#e08aa014', 'accent-border': '#e08aa066', 'danger': '#a12d47', 'ok': '#5dac8e', 'warn': '#f9d266', 'info': '#5d7cab' }, escuro: { 'bg': '#201c30', 'bg-raised': '#2b2640', 'card': '#2b2640', 'border': '#3a3452', 'text': '#f1eff8', 'text-h': '#cbbff0', 'primario': '#8a78d0', 'primario-texto': '#ffffff', 'accent': '#e89ab0', 'accent-bg': '#e89ab029', 'accent-border': '#e89ab080', 'danger': '#ef8aa0', 'ok': '#5dac8e', 'warn': '#eab74a', 'info': '#5d7cab' } },
  { chave: 'terracota', nome: 'Terracota', claro: { 'bg': '#f4ece6', 'bg-raised': '#eadcd1', 'card': '#fcf7f3', 'border': '#f8f2ee', 'text': '#2a1d17', 'text-h': '#7a3b24', 'primario': '#b5532e', 'primario-texto': '#ffffff', 'accent': '#d9822b', 'accent-bg': '#d9822b14', 'accent-border': '#d9822b66', 'danger': '#9b1c1c', 'ok': '#5dac8e', 'warn': '#f9d266', 'info': '#5d7cab' }, escuro: { 'bg': '#271d19', 'bg-raised': '#352721', 'card': '#352721', 'border': '#46352d', 'text': '#f6eee9', 'text-h': '#e8b79a', 'primario': '#c96a45', 'primario-texto': '#ffffff', 'accent': '#e0a05a', 'accent-bg': '#e0a05a29', 'accent-border': '#e0a05a80', 'danger': '#f08a7a', 'ok': '#5dac8e', 'warn': '#eab74a', 'info': '#5d7cab' } },
  { chave: 'oceano', nome: 'Oceano', claro: { 'bg': '#eaf1f4', 'bg-raised': '#dce8ee', 'card': '#f8fbfc', 'border': '#f3f8fa', 'text': '#13232a', 'text-h': '#0f4c5c', 'primario': '#1b6f85', 'primario-texto': '#ffffff', 'accent': '#f2a65a', 'accent-bg': '#f2a65a14', 'accent-border': '#f2a65a66', 'danger': '#a12a2a', 'ok': '#5dac8e', 'warn': '#f9d266', 'info': '#5d7cab' }, escuro: { 'bg': '#11242c', 'bg-raised': '#19323d', 'card': '#19323d', 'border': '#27434f', 'text': '#ecf4f7', 'text-h': '#9fd3e0', 'primario': '#3a95ab', 'primario-texto': '#ffffff', 'accent': '#f2b277', 'accent-bg': '#f2b27729', 'accent-border': '#f2b27780', 'danger': '#f08a80', 'ok': '#5dac8e', 'warn': '#eab74a', 'info': '#5d7cab' } },
  { chave: 'grafite', nome: 'Grafite', claro: { 'bg': '#f0f0f1', 'bg-raised': '#e5e5e7', 'card': '#ffffff', 'border': '#fafafa', 'text': '#1b1b1f', 'text-h': '#1b1b1f', 'primario': '#3a3a44', 'primario-texto': '#ffffff', 'accent': '#7c8cff', 'accent-bg': '#7c8cff14', 'accent-border': '#7c8cff66', 'danger': '#b42318', 'ok': '#5dac8e', 'warn': '#f9d266', 'info': '#5d7cab' }, escuro: { 'bg': '#17171a', 'bg-raised': '#232328', 'card': '#232328', 'border': '#33333a', 'text': '#ededf0', 'text-h': '#ffffff', 'primario': '#5b67e8', 'primario-texto': '#ffffff', 'accent': '#8f9cff', 'accent-bg': '#8f9cff29', 'accent-border': '#8f9cff80', 'danger': '#f27a6f', 'ok': '#5dac8e', 'warn': '#eab74a', 'info': '#5d7cab' } },
] as const;

export type EsquemaPadrao = (typeof ESQUEMAS_CORES)[number]['chave'];
/** Padrão ('original', 'salvia'...) ou criado por um login ('u-<id>'). */
export type EsquemaCores = EsquemaPadrao | `u-${string}`;

const CHAVE_ESQUEMA = 'esquema';
/** CSS dos esquemas criados por quem está logado, para o index.html aplicar antes do 1º paint. */
export const CHAVE_CSS_PERSONALIZADOS = 'esquemas-css';
const ID_ESTILO = 'esquemas-personalizados';
const HEX = /^#[0-9a-f]{6}$/i;
const HEX_COM_ALFA = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

export function hexValido(valor: string): boolean {
  return HEX.test(valor);
}

export function ehPadrao(valor: string | null): valor is EsquemaPadrao {
  return ESQUEMAS_CORES.some((e) => e.chave === valor);
}

export function chavePersonalizado(id: string): EsquemaCores {
  return `u-${id}`;
}

export function idDoPersonalizado(chave: string): string | null {
  return chave.startsWith('u-') ? chave.slice(2) : null;
}

export function esquemaValido(valor: string | null): valor is EsquemaCores {
  return ehPadrao(valor) || (!!valor && /^u-[0-9a-f-]{36}$/i.test(valor));
}

export function lerEsquemaSalvo(): EsquemaCores {
  const salvo = localStorage.getItem(CHAVE_ESQUEMA);
  return esquemaValido(salvo) ? salvo : 'original';
}

export function coresDoPadrao(chave: EsquemaPadrao): { claro: CoresDoTema; escuro: CoresDoTema } {
  const e = ESQUEMAS_CORES.find((x) => x.chave === chave)!;
  return { claro: { ...e.claro }, escuro: { ...e.escuro } };
}

/**
 * Completa e limpa as cores de um tema: o que faltar ou não for hex vem do Original, e o fundo e a
 * borda do destaque são recalculados a partir do destaque.
 */
export function normalizarCores(cores: Partial<Record<string, unknown>> | null | undefined, modo: 'claro' | 'escuro'): CoresDoTema {
  const base = coresDoPadrao('original')[modo];
  const resultado = { ...base };
  for (const { token } of TOKENS_CORES) {
    const v = cores?.[token];
    if (typeof v === 'string' && HEX_COM_ALFA.test(v)) resultado[token] = v.toLowerCase();
  }
  const destaque = resultado.accent.slice(0, 7);
  resultado.accent = destaque;
  resultado['accent-bg'] = destaque + ALFA_DESTAQUE[modo]['accent-bg'];
  resultado['accent-border'] = destaque + ALFA_DESTAQUE[modo]['accent-border'];
  return resultado;
}

export interface EsquemaParaCss {
  id: string;
  claro: CoresDoTema;
  escuro: CoresDoTema;
}

function bloco(cores: CoresDoTema, recuo = '  '): string {
  return TOKENS_CORES.map(({ token }) => `${recuo}--${token}: ${cores[token]};`).join('\n');
}

/** CSS dos esquemas criados (mesmo formato de esquemas.css). Só entra valor hex: nada do banco vira CSS solto. */
export function cssDosEsquemasPersonalizados(esquemas: EsquemaParaCss[]): string {
  return esquemas
    .filter((e) => /^[0-9a-f-]{36}$/i.test(e.id))
    .map((e) => {
      const k = chavePersonalizado(e.id);
      const claro = normalizarCores(e.claro, 'claro');
      const escuro = normalizarCores(e.escuro, 'escuro');
      return [
        `:root[data-esquema='${k}'],\n[data-esquema-previa='${k}'][data-tema-previa='light'] {\n${bloco(claro)}\n}`,
        `@media (prefers-color-scheme: dark) {\n  :root[data-esquema='${k}']:not([data-theme]) {\n${bloco(escuro, '    ')}\n  }\n}`,
        `:root[data-esquema='${k}'][data-theme='dark'],\n[data-esquema-previa='${k}'][data-tema-previa='dark'] {\n${bloco(escuro)}\n}`,
      ].join('\n\n');
    })
    .join('\n\n');
}

/** Põe na página (e guarda para a próxima abertura) o CSS dos esquemas criados por quem está logado. */
export function instalarEsquemasPersonalizados(css: string) {
  let estilo = document.getElementById(ID_ESTILO);
  if (!estilo) {
    estilo = document.createElement('style');
    estilo.id = ID_ESTILO;
    document.head.appendChild(estilo);
  }
  if (estilo.textContent !== css) estilo.textContent = css;
  try {
    if (css) localStorage.setItem(CHAVE_CSS_PERSONALIZADOS, css);
    else localStorage.removeItem(CHAVE_CSS_PERSONALIZADOS);
  } catch {
    // armazenamento cheio ou bloqueado: só perde a aplicação antes do 1º paint
  }
}

/**
 * Cor da barra de status do celular: a principal no claro, o fundo no escuro, lidas do CSS já
 * aplicado. Fica guardada para o script do index.html pintar a barra antes do 1º paint.
 */
export function atualizarCorDaBarra(escuro: boolean) {
  const estilo = getComputedStyle(document.documentElement);
  const cor = estilo.getPropertyValue(escuro ? '--bg' : '--primario').trim();
  if (!cor) return;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cor);
  localStorage.setItem(escuro ? 'cor-barra-escuro' : 'cor-barra-claro', cor);
}

export function aplicarEsquema(esquema: EsquemaCores) {
  const raiz = document.documentElement;
  if (esquema === 'original') raiz.removeAttribute('data-esquema');
  else raiz.setAttribute('data-esquema', esquema);
}

export function salvarEsquema(esquema: EsquemaCores) {
  localStorage.setItem(CHAVE_ESQUEMA, esquema);
  aplicarEsquema(esquema);
}

/** Ao sair da conta: os esquemas criados são do login, então saem do aparelho e volta o Original se era um deles. */
export function esquecerEsquemasPersonalizados() {
  instalarEsquemasPersonalizados('');
  if (idDoPersonalizado(lerEsquemaSalvo())) salvarEsquema('original');
}
