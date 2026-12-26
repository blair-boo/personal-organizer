import { describe, expect, it } from 'vitest';
import type { DocumentoParcela } from '../types';
import { avisosDeParcelas, gerarParcelas, parcelasEmAberto, resumoDasParcelas } from './parcelas';

const parcela = (numero: number, vencimento: string, paga_em: string | null = null, documento_id = 'd'): DocumentoParcela => ({ id: `${documento_id}${numero}`, documento_id, numero, vencimento, valor: 184, linha_digitavel: null, paga_em });
const documentos = [{ id: 'd', titulo: 'IPTU 2027', aviso_dias: null }];

describe('gerarParcelas', () => {
  it('uma por mês, sem passar do fim do mês', () => {
    expect(gerarParcelas(3, '2027-01-31', 184).map((p) => [p.numero, p.vencimento])).toEqual([[1, '2027-01-31'], [2, '2027-02-28'], [3, '2027-03-31']]);
  });
});

describe('resumoDasParcelas', () => {
  const lista = [parcela(1, '2027-02-09', '2027-02-08'), parcela(2, '2027-03-09'), parcela(3, '2027-04-09')];
  it('mostra a próxima em aberto', () => {
    expect(resumoDasParcelas(lista, '2027-03-01')).toBe('Próxima: parcela 2 de 3, vence 09/03/2027');
    expect(resumoDasParcelas(lista, '2027-03-09')).toBe('Próxima: parcela 2 de 3, vence hoje');
    expect(resumoDasParcelas(lista, '2027-03-10')).toBe('Parcela 2 de 3 venceu em 09/03/2027');
  });
  it('todas pagas, única e nenhuma', () => {
    expect(resumoDasParcelas([parcela(1, '2027-02-09', '2027-02-08')], '2027-03-01')).toBe('Parcela paga');
    expect(resumoDasParcelas([parcela(1, '2027-02-09')], '2027-02-01')).toBe('Próxima: parcela única, vence 09/02/2027');
    expect(resumoDasParcelas([parcela(3, '2027-04-09')], '2027-02-01')).toBe('Próxima: parcela 3 de 3, vence 09/04/2027');
    expect(resumoDasParcelas([], '2027-02-01')).toBeNull();
  });
});

describe('avisosDeParcelas', () => {
  const lista = [parcela(1, '2027-02-09'), parcela(2, '2027-03-09'), parcela(3, '2027-04-09', '2027-01-02')];
  it('entra 5 dias antes e fica depois de vencer; paga nunca aparece', () => {
    expect(avisosDeParcelas(lista, documentos, '2027-03-03').map((a) => [a.titulo, a.vencida])).toEqual([['IPTU 2027: parcela 1 de 3', true]]);
    expect(avisosDeParcelas(lista, documentos, '2027-03-04').map((a) => a.vencida)).toEqual([true, false]);
  });
  it('respeita os dias de aviso do documento', () => {
    expect(avisosDeParcelas(lista, [{ ...documentos[0], aviso_dias: 30 }], '2027-02-07')).toHaveLength(2);
  });
  it('parcela de documento que a pessoa não vê fica de fora', () => {
    expect(parcelasEmAberto(lista, [], '2027-03-04')).toEqual([]);
  });
});
