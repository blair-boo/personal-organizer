import { describe, expect, it } from 'vitest';
import { cobertoAte, coberturaPorItem, fimPeloPrazo, inicioSugerido, problemaDaGarantia } from './garantias';

describe('garantias', () => {
  const lista = [
    { item_id: 'a', fim: '2028-03-12' },
    { item_id: 'a', fim: '2030-03-12' },
    { item_id: 'b', fim: '2027-06-01' },
  ];

  it('a cobertura é a data mais distante', () => {
    expect(cobertoAte(lista)).toBe('2030-03-12');
    expect(cobertoAte([])).toBeNull();
    expect([...coberturaPorItem(lista)]).toEqual([['a', '2030-03-12'], ['b', '2027-06-01']]);
  });

  it('a estendida começa no dia seguinte ao fim da anterior', () => {
    expect(inicioSugerido('estendida', '2027-03-12', [{ fim: '2028-03-31' }])).toBe('2028-04-01');
    expect(inicioSugerido('estendida', '2027-03-12', [])).toBe('2027-03-12');
    expect(inicioSugerido('nota', '2027-03-12', [{ fim: '2028-03-31' }])).toBe('2027-03-12');
  });

  it('o prazo não passa do fim do mês', () => {
    expect(fimPeloPrazo('2027-03-12', 12)).toBe('2028-03-12');
    expect(fimPeloPrazo('2027-01-31', 1)).toBe('2027-02-28');
    expect(fimPeloPrazo(null, 12)).toBeNull();
  });

  it('confere antes de salvar', () => {
    expect(problemaDaGarantia('2027-03-12', null)).toBeTruthy();
    expect(problemaDaGarantia('2027-03-12', '2027-03-11')).toBeTruthy();
    expect(problemaDaGarantia(null, '2027-03-11')).toBeNull();
  });
});
