import { describe, expect, it } from 'vitest';
import { estaVencido, motivoPendencia, pendenciasApartamento, pendenciasPessoais, semPreenchimento, type DocumentoParaPendencia } from './documentosPendentes';
import type { PessoaDocumentos, Visto } from '../types';

const HOJE = '2026-11-26';

const vazio = { numero: null, numero_espelho: null, emissao: null, vencimento_tipo: null, vencimento_data: null, vencimento_calculada: null, qtdCamposPreenchidos: 0 };

function doc(id: string, pessoa: string | null, extra: Partial<DocumentoParaPendencia> = {}): DocumentoParaPendencia {
  return { id, area: 'pessoais', pessoa_id: pessoa, participantes: null, titulo: id, ordem: 0, qtdCamposVazios: 0, ...vazio, ...extra };
}

const pessoa = (id: string, nome: string): PessoaDocumentos => ({ id, nome, tipo: 'pessoa', ordem: 0, usuario_id: null, papel: null, nivel_acesso: 'ver', participa_tarefas: false });
const visto = (id: string, pessoa_id: string, validade: string | null) => ({ id, pessoa_id, pais: 'Canadá', tipo: null, validade }) as Visto;

describe('semPreenchimento', () => {
  it('é verdade só quando número, espelho, emissão, tipo de vencimento e campos estão vazios', () => {
    expect(semPreenchimento(vazio)).toBe(true);
    expect(semPreenchimento({ ...vazio, numero: '123' })).toBe(false);
    expect(semPreenchimento({ ...vazio, vencimento_tipo: 'indeterminado' })).toBe(false);
    expect(semPreenchimento({ ...vazio, qtdCamposPreenchidos: 1 })).toBe(false);
  });
});

describe('estaVencido', () => {
  it('vence quando a data calculada ficou para trás', () => {
    expect(estaVencido({ vencimento_tipo: 'data', vencimento_data: '2026-11-01', vencimento_calculada: '2026-11-01' }, HOJE)).toBe(true);
  });
  it('não vence no próprio dia nem depois', () => {
    expect(estaVencido({ vencimento_tipo: 'data', vencimento_data: HOJE, vencimento_calculada: HOJE }, HOJE)).toBe(false);
    expect(estaVencido({ vencimento_tipo: 'prazo', vencimento_data: null, vencimento_calculada: '2027-01-01' }, HOJE)).toBe(false);
  });
  it('indeterminado nunca vence, mesmo com data antiga guardada', () => {
    expect(estaVencido({ vencimento_tipo: 'indeterminado', vencimento_data: '2020-01-01', vencimento_calculada: '2020-01-01' }, HOJE)).toBe(false);
  });
  it('usa a data informada quando a calculada não foi guardada', () => {
    expect(estaVencido({ vencimento_tipo: 'data', vencimento_data: '2026-01-01', vencimento_calculada: null }, HOJE)).toBe(true);
  });
  it('sem tipo de vencimento não vence', () => {
    expect(estaVencido({ vencimento_tipo: null, vencimento_data: null, vencimento_calculada: null }, HOJE)).toBe(false);
  });
});

describe('motivoPendencia', () => {
  it('sem preenchimento, vencido ou em dia', () => {
    expect(motivoPendencia(vazio, HOJE)).toBe('sem_preenchimento');
    expect(motivoPendencia({ ...vazio, numero: '1', vencimento_tipo: 'data', vencimento_data: '2026-01-01', vencimento_calculada: '2026-01-01' }, HOJE)).toBe('vencido');
    expect(motivoPendencia({ ...vazio, numero: '1', vencimento_tipo: 'indeterminado' }, HOJE)).toBeNull();
  });
  it('a pendência volta quando o documento vence e some ao renovar', () => {
    const emDia = { ...vazio, numero: '1', vencimento_tipo: 'data' as const, vencimento_data: '2026-12-31', vencimento_calculada: '2026-12-31' };
    expect(motivoPendencia(emDia, '2026-12-01')).toBeNull();
    expect(motivoPendencia(emDia, '2027-01-02')).toBe('vencido');
    expect(motivoPendencia({ ...emDia, vencimento_data: '2031-12-31', vencimento_calculada: '2031-12-31' }, '2027-01-02')).toBeNull();
  });
});

describe('pendenciasPessoais', () => {
  const pessoas = [pessoa('m', 'Mariana'), pessoa('e', 'Eduardo')];
  const documentos = [
    doc('rg-m', 'm'),
    doc('cpf-m', 'm', { numero: '1', vencimento_tipo: 'indeterminado' }),
    doc('cnh-e', 'e', { numero: '2', vencimento_tipo: 'data', vencimento_data: '2026-01-01', vencimento_calculada: '2026-01-01' }),
    doc('certidao', null, { participantes: ['m', 'e'] }),
    doc('de-apartamento', null, { area: 'apartamento' }),
  ];

  it('agrupa por pessoa, com os vistos vencidos, e os em comum no fim, só com os pendentes', () => {
    const grupos = pendenciasPessoais(documentos, pessoas, [visto('v1', 'e', '2026-05-02'), visto('v2', 'e', '2030-01-01')], HOJE);
    expect(grupos.map((g) => [g.nome, g.itens.map((i) => [i.id, i.motivo])])).toEqual([
      ['Mariana', [['rg-m', 'sem_preenchimento']]],
      ['Eduardo', [['cnh-e', 'vencido'], ['v1', 'vencido']]],
      ['Em comum', [['certidao', 'sem_preenchimento']]],
    ]);
    expect(grupos[2].itens[0].titulo).toBe('certidao (Mariana e Eduardo)');
    expect(grupos[1].itens[1]).toMatchObject({ titulo: 'Visto Canadá', abrir: 'passaporte' });
  });

  it('pessoa sem pendência continua no resultado, com lista vazia', () => {
    const grupos = pendenciasPessoais([doc('ok', 'm', { numero: '1', vencimento_tipo: 'indeterminado' })], [pessoa('m', 'Mariana')], [], HOJE);
    expect(grupos).toEqual([{ aba: 'm', nome: 'Mariana', itens: [] }]);
  });
});

describe('pendenciasApartamento', () => {
  it('lista só os de apartamento com campo criado e sem conteúdo', () => {
    const itens = pendenciasApartamento([
      doc('campo-vazio', null, { area: 'apartamento', qtdCamposVazios: 2 }),
      doc('tudo-preenchido', null, { area: 'apartamento', qtdCamposVazios: 0 }),
      doc('pessoal', 'm', { qtdCamposVazios: 1 }),
    ]);
    expect(itens).toEqual([{ id: 'campo-vazio', titulo: 'campo-vazio', motivo: 'sem_preenchimento' }]);
  });
});
