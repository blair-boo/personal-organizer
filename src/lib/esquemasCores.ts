/**
 * Esquemas de cores do app (Settings > App). Cada um tem o claro e o escuro; as cores ficam em
 * src/styles/esquemas.css (o Original é o de base.css). A escolha vale só neste aparelho, como o tema.
 */
export const ESQUEMAS_CORES = [
  { chave: 'original', nome: 'Original' },
  { chave: 'salvia', nome: 'Sálvia' },
  { chave: 'lavanda', nome: 'Lavanda' },
  { chave: 'terracota', nome: 'Terracota' },
  { chave: 'oceano', nome: 'Oceano' },
  { chave: 'grafite', nome: 'Grafite' },
] as const;

export type EsquemaCores = (typeof ESQUEMAS_CORES)[number]['chave'];

const CHAVE_ESQUEMA = 'esquema';

export function esquemaValido(valor: string | null): valor is EsquemaCores {
  return ESQUEMAS_CORES.some((e) => e.chave === valor);
}

export function lerEsquemaSalvo(): EsquemaCores {
  const salvo = localStorage.getItem(CHAVE_ESQUEMA);
  return esquemaValido(salvo) ? salvo : 'original';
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
