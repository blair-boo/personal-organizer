import { describe, expect, it } from 'vitest';
import type { Visto } from '../types';
import { nomesDosParticipantes, proximosVencimentos, situacaoDoVisto, textoPrazo } from './vencimentos';

const HOJE = '2026-12-26';
const pessoas = [{ id: 'a', nome: 'Ana' }, { id: 'b', nome: 'Bia' }];
const visto = (extra: Partial<Visto>): Visto => ({
  id: 'v', pessoa_id: 'a', pais: 'Canadá', tipo: 'Visitante', numero: null, numero_controle: null, posto_emissor: null, entradas: null, passaporte_numero: null, emissao: null,
  validade: '2027-01-10', aviso_vencimento: true, aviso_dias: 30, anotacoes: null, arquivo_url: null, nome_arquivo: null, ...extra,
});
const documento = (extra: object) => ({ id: 'd', titulo: 'Passaporte', pessoa_id: 'a', participantes: null, vencimento_calculada: '2026-12-30', aviso_dias: 10, ...extra });

describe('proximosVencimentos', () => {
  it('junta documentos, em comum e vistos, do mais urgente ao menos', () => {
    const r = proximosVencimentos([documento({}), documento({ id: 'c', titulo: 'Contrato', pessoa_id: null, participantes: ['a', 'b'], vencimento_calculada: '2026-12-20' })], [visto({})], pessoas, HOJE);
    expect(r.map((i) => [i.quem, i.titulo, i.aba, i.diasRestantes])).toEqual([
      ['Ana e Bia', 'Contrato', 'em_comum', -6],
      ['Ana', 'Passaporte', 'a', 4],
      ['Ana', 'Visto Canadá · Visitante', 'a', 15],
    ]);
  });

  it('fora do prazo de aviso, sem aviso ou de quem não vejo não aparece', () => {
    expect(proximosVencimentos([documento({ aviso_dias: 1 }), documento({ pessoa_id: 'x' })], [visto({ aviso_vencimento: false }), visto({ aviso_dias: 5 }), visto({ validade: null })], pessoas, HOJE)).toEqual([]);
  });
});

describe('textos', () => {
  it('participantes, prazo e situação do visto', () => {
    expect(nomesDosParticipantes(['b', 'a'], pessoas)).toBe('Ana e Bia');
    expect(textoPrazo(-1, '2026-12-25')).toBe('venceu há 1 dia');
    expect(textoPrazo(0, HOJE)).toBe('vence hoje');
    expect(textoPrazo(4, '2026-12-30')).toBe('vence em 4 dias (30/12/2026)');
    expect(situacaoDoVisto(visto({}), HOJE)).toEqual({ texto: 'Válido até 10/01/2027 · avisar 30 dias antes', vencido: false });
    expect(situacaoDoVisto(visto({ validade: '2026-05-02' }), HOJE)).toEqual({ texto: 'Venceu em 02/05/2026', vencido: true });
  });
});
