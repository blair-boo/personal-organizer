import type { ArquivoLido, Trecho } from './leitorTexto';

/**
 * Só para os testes do leitor: transforma um texto alinhado por colunas (como sai de um PDF) em trechos com
 * posição. Dois espaços ou mais separam colunas. Todos os dados usados nos testes são inventados.
 */
export function folha(texto: string, codigos: string[] = []): ArquivoLido {
  const trechos: Trecho[] = [];
  texto.split('\n').forEach((linha, y) => {
    for (const m of linha.matchAll(/\S+(?: \S+)*/g)) trechos.push({ texto: m[0], x: m.index * 6, y: y * 14, largura: m[0].length * 6, altura: 10, pagina: 1 });
  });
  return { trechos, codigos };
}
