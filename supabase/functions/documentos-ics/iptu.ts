// Parcelas do IPTU em aberto no calendário. Sem nada do Deno, para o vitest do app testar (src/lib/parcelasCalendario.test.ts).

export interface LinhaDocumentoIptu {
  id: string;
  titulo: string;
  aviso_dias: number | null;
}

export interface LinhaParcelaIptu {
  id: string;
  documento_id: string;
  numero: number;
  vencimento: string;
  paga_em: string | null;
}

export interface EventoIptu {
  id: string;
  resumo: string;
  data: string;
  avisoDias: number;
}

// Mesmo valor do app (AVISO_PADRAO_DIAS em src/lib/parcelas.ts).
export const DIAS_DE_AVISO_IPTU = 5;

/** Um evento por parcela em aberto. Paga não entra. Sem valor nem linha digitável: a URL do feed é mais fácil de vazar. */
export function eventosDoIptu(documentos: LinhaDocumentoIptu[], parcelas: LinhaParcelaIptu[]): EventoIptu[] {
  return documentos.flatMap((d) => {
    const doDocumento = parcelas.filter((p) => p.documento_id === d.id);
    const total = Math.max(doDocumento.length, ...doDocumento.map((p) => p.numero));
    return doDocumento
      .filter((p) => !p.paga_em)
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
      .map((p) => ({
        id: `iptu-${p.id}`,
        resumo: `${d.titulo}: ${total === 1 ? "parcela única" : `parcela ${p.numero} de ${total}`}`,
        data: p.vencimento,
        avisoDias: d.aviso_dias ?? DIAS_DE_AVISO_IPTU,
      }));
  });
}
