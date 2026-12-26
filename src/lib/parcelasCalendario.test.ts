import { describe, expect, it } from 'vitest';
import { DIAS_DE_AVISO_IPTU, eventosDoIptu } from '../../supabase/functions/documentos-ics/iptu';
import { AVISO_PADRAO_DIAS, parcelasEmAberto } from './parcelas';

const documentos = [{ id: 'd', titulo: 'IPTU 2027', aviso_dias: null }, { id: 'e', titulo: 'IPTU garagem', aviso_dias: 10 }];
const parcela = (id: string, documento_id: string, numero: number, vencimento: string, paga_em: string | null = null) => ({ id, documento_id, numero, vencimento, paga_em, valor: 184, linha_digitavel: null });
const parcelas = [parcela('a', 'd', 1, '2027-02-09', '2027-02-01'), parcela('b', 'd', 2, '2027-03-09'), parcela('c', 'e', 1, '2027-02-20')];

describe('eventosDoIptu', () => {
  it('um evento por parcela em aberto, com o aviso do documento', () => {
    expect(eventosDoIptu(documentos, parcelas)).toEqual([
      { id: 'iptu-b', resumo: 'IPTU 2027: parcela 2 de 2', data: '2027-03-09', avisoDias: 5 },
      { id: 'iptu-c', resumo: 'IPTU garagem: parcela única', data: '2027-02-20', avisoDias: 10 },
    ]);
  });
  it('usa os mesmos títulos e o mesmo prazo padrão do app', () => {
    expect(DIAS_DE_AVISO_IPTU).toBe(AVISO_PADRAO_DIAS);
    expect(eventosDoIptu(documentos, parcelas).map((e) => e.resumo).sort()).toEqual(parcelasEmAberto(parcelas, documentos, '2027-01-01').map((p) => p.titulo).sort());
  });
});
