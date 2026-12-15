/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cssDosEsquemasPersonalizados, ESQUEMAS_CORES, esquemaValido, normalizarCores, TOKENS_CORES } from './esquemasCores';

// Lidos como texto (o import de CSS no Vitest não traz o conteúdo).
const css = readFileSync(new URL('../styles/esquemas.css', import.meta.url), 'utf8');
const base = readFileSync(new URL('../styles/base.css', import.meta.url), 'utf8');


/** Valor de um token dentro do bloco que começa no seletor dado. */
function valorNoBloco(texto: string, seletor: string, token: string): string | undefined {
  const inicio = texto.indexOf(seletor);
  if (inicio < 0) return undefined;
  const bloco = texto.slice(inicio, texto.indexOf('}', inicio));
  return bloco.match(new RegExp(`--${token}:\\s*([^;]+);`))?.[1].trim();
}

describe('esquemas padrão', () => {
  it('as cores do código batem com esquemas.css', () => {
    for (const e of ESQUEMAS_CORES.filter((x) => x.chave !== 'original')) {
      for (const { token } of TOKENS_CORES.filter((t) => !['ok', 'warn', 'info'].includes(t.token))) {
        expect(valorNoBloco(css, `:root[data-esquema='${e.chave}'],`, token), `${e.chave} claro ${token}`).toBe(e.claro[token]);
        expect(valorNoBloco(css, `:root[data-esquema='${e.chave}'][data-theme='dark']`, token), `${e.chave} escuro ${token}`).toBe(e.escuro[token]);
      }
    }
  });

  it('o Original bate com base.css nas cores principais', () => {
    const original = ESQUEMAS_CORES[0];
    for (const token of ['bg', 'text-h', 'danger', 'primario'] as const) expect(base).toContain(`--${token}: ${original.claro[token]};`);
  });
});

describe('normalizarCores', () => {
  it('completa com o Original, recusa o que não é hex e recalcula o destaque', () => {
    const r = normalizarCores({ bg: '#112233', text: 'red; background: url(x)', accent: '#ABCDEF' }, 'claro');
    expect(r.bg).toBe('#112233');
    expect(r.text).toBe(ESQUEMAS_CORES[0].claro.text);
    expect(r.accent).toBe('#abcdef');
    expect(r['accent-bg']).toBe('#abcdef14');
    expect(r['accent-border']).toBe('#abcdef66');
    expect(normalizarCores({ accent: '#abcdef' }, 'escuro')['accent-bg']).toBe('#abcdef29');
  });
});

describe('cssDosEsquemasPersonalizados', () => {
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  it('gera claro, escuro do sistema, escuro escolhido e as prévias', () => {
    const saida = cssDosEsquemasPersonalizados([{ id, claro: normalizarCores({ primario: '#123456' }, 'claro'), escuro: normalizarCores({}, 'escuro') }]);
    expect(saida).toContain(`:root[data-esquema='u-${id}'],`);
    expect(saida).toContain(`[data-esquema-previa='u-${id}'][data-tema-previa='dark']`);
    expect(saida).toContain('prefers-color-scheme: dark');
    expect(saida).toContain('--primario: #123456;');
  });

  it('ignora id que não é uuid', () => {
    expect(cssDosEsquemasPersonalizados([{ id: "x'] { } body {", claro: normalizarCores({}, 'claro'), escuro: normalizarCores({}, 'escuro') }])).toBe('');
  });
});

describe('esquemaValido', () => {
  it('aceita padrão e criado, recusa o resto', () => {
    expect(esquemaValido('salvia')).toBe(true);
    expect(esquemaValido('u-0f8fad5b-d9cb-469f-a165-70867728950e')).toBe(true);
    expect(esquemaValido('u-abc')).toBe(false);
    expect(esquemaValido(null)).toBe(false);
  });
});
