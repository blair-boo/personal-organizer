import { describe, expect, it } from 'vitest';
import { folha } from './leitorFolhaDeTeste';
import { garantiaTemDados, lerGarantia, prazoDeGarantia } from './leitorGarantia';

describe('prazoDeGarantia', () => {
  it.each([
    ['Este produto tem garantia de 12 (doze) meses a partir da emissão da nota fiscal.', 12],
    ['Prazo de garantia: 2 anos', 24],
    ['Garantia legal de 90 (noventa) dias e garantia contratual de 9 (nove) meses.', 12],
    ['Garantia total de 12 meses, sendo 3 meses de garantia legal e 9 meses de garantia contratual', 12],
    ['O fabricante oferece doze meses de garantia', 12],
    ['Válido para o aparelho 12345', null],
  ])('%s', (texto, meses) => expect(prazoDeGarantia(texto)).toBe(meses));
});

describe('lerGarantia', () => {
  it('lê apólice de garantia estendida', () => {
    const g = lerGarantia(folha(`
EXEMPLO SEGUROS S.A.
Bilhete de seguro de garantia estendida
Nº da apólice          Início da vigência      Fim da vigência        Prêmio total
GE-0042137             14/03/2028              14/03/2030             R$ 189,90
`));
    expect(g).toEqual({ prazo_meses: null, inicio: '2028-03-14', fim: '2030-03-14', empresa: 'EXEMPLO SEGUROS S.A.', numero: 'GE-0042137', valor_pago: 189.9 });
  });

  it('certificado só com prazo', () => {
    expect(lerGarantia(folha('CERTIFICADO DE GARANTIA\nGarantia de 24 meses contra defeitos de fabricação'))).toMatchObject({ prazo_meses: 24, inicio: null, fim: null });
  });

  it('papel sem nada de garantia', () => {
    expect(garantiaTemDados(lerGarantia(folha('bom dia')))).toBe(false);
  });
});
