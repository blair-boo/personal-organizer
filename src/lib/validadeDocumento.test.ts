import { describe, expect, it } from 'vitest';
import type { Documento } from '../types';
import { colunasDaValidade, SEM_VALIDADE, textoVencimento, validadeDoDocumento } from './validadeDocumento';

const vazio = { ...SEM_VALIDADE } as Documento;

describe('colunasDaValidade', () => {
  const base = validadeDoDocumento(vazio);

  it('abre pedindo a data e, sem preencher, não grava vencimento', () => {
    expect(base.tipo).toBe('data');
    expect(colunasDaValidade({ ...base, aviso: true, avisoDias: '30' }, null)).toEqual(SEM_VALIDADE);
  });

  it('por data, com aviso e renovação online', () => {
    const colunas = colunasDaValidade({ ...base, data: '2031-03-10', aviso: true, avisoDias: '30', renovarTipo: 'online', siteNome: ' Site ' }, null);
    expect(colunas).toMatchObject({ vencimento_tipo: 'data', vencimento_calculada: '2031-03-10', aviso_vencimento: true, aviso_dias: 30, renovar_site_nome: 'Site' });
  });

  it('por prazo conta a partir da emissão', () => {
    const prazo = { ...base, tipo: 'prazo' as const, quantidade: '10', unidade: 'anos' as const };
    expect(colunasDaValidade(prazo, '2021-03-10').vencimento_calculada).toBe('2031-03-10');
    expect(colunasDaValidade(prazo, null)).toMatchObject({ vencimento_tipo: 'prazo', vencimento_calculada: null });
    expect(colunasDaValidade({ ...prazo, quantidade: '' }, '2021-03-10')).toEqual(SEM_VALIDADE);
  });

  it('indeterminado não guarda aviso', () => {
    expect(colunasDaValidade({ ...base, tipo: 'indeterminado', aviso: true, avisoDias: '5' }, null)).toEqual({ ...SEM_VALIDADE, vencimento_tipo: 'indeterminado' });
  });
});

describe('textoVencimento', () => {
  it('data, prazo e indeterminado', () => {
    expect(textoVencimento(vazio)).toBeNull();
    expect(textoVencimento({ ...vazio, vencimento_tipo: 'data', vencimento_data: '2031-03-10' })).toBe('10/03/2031');
    expect(textoVencimento({ ...vazio, vencimento_tipo: 'prazo', vencimento_quantidade: 1, vencimento_unidade: 'anos', vencimento_calculada: '2031-03-10' })).toBe('1 ano (vence em 10/03/2031)');
    expect(textoVencimento({ ...vazio, vencimento_tipo: 'indeterminado' })).toBe('Indeterminado');
  });
});
