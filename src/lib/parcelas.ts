import type { DocumentoParcela } from '../types';
import { formatarData, somarDias, somarMesesNaData } from './datas';

/** Documentos de IPTU (documentos.modelo) e as parcelas deles. */

export const MODELO_IPTU = 'iptu';
export const MODELO_CERTIDAO = 'certidao_debitos';

/** Dias de antecedência do aviso quando o documento não diz outro. Igual ao do calendário (supabase/functions/documentos-ics/iptu.ts). */
export const AVISO_PADRAO_DIAS = 5;

export type DadosParcela = Pick<DocumentoParcela, 'numero' | 'vencimento' | 'valor' | 'linha_digitavel'>;

export function ordenarParcelas<P extends Pick<DocumentoParcela, 'numero' | 'vencimento'>>(parcelas: P[]): P[] {
  return [...parcelas].sort((a, b) => a.numero - b.numero || a.vencimento.localeCompare(b.vencimento));
}

/** Parcelas mensais a partir da primeira data. Dia 31 cai no último dia dos meses menores. */
export function gerarParcelas(quantidade: number, primeira: string, valor: number | null): DadosParcela[] {
  return Array.from({ length: quantidade }, (_, i) => ({ numero: i + 1, vencimento: somarMesesNaData(primeira, i), valor, linha_digitavel: null }));
}

/** "Próxima: parcela 3 de 10, vence 09/04/2027", "Parcela 2 de 10 venceu em 09/03/2027" ou "Todas as parcelas pagas". */
export function resumoDasParcelas(parcelas: DocumentoParcela[], hoje: string): string | null {
  if (parcelas.length === 0) return null;
  const proxima = parcelas.filter((p) => !p.paga_em).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.numero - b.numero)[0];
  if (!proxima) return parcelas.length === 1 ? 'Parcela paga' : 'Todas as parcelas pagas';
  const qual = nomeDaParcela(proxima, totalDeParcelas(parcelas));
  if (proxima.vencimento < hoje) return `${maiuscula(qual)} venceu em ${formatarData(proxima.vencimento)}`;
  return `Próxima: ${qual}, vence ${proxima.vencimento === hoje ? 'hoje' : formatarData(proxima.vencimento)}`;
}

const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** O maior número: com só a 3ª via cadastrada, "parcela 3 de 1" não faria sentido. */
function totalDeParcelas(parcelas: Pick<DocumentoParcela, 'numero'>[]): number {
  return Math.max(parcelas.length, ...parcelas.map((p) => p.numero));
}

function nomeDaParcela(parcela: Pick<DocumentoParcela, 'numero'>, total: number): string {
  return total === 1 ? 'parcela única' : `parcela ${parcela.numero} de ${total}`;
}

export interface AvisoParcela {
  parcela: DocumentoParcela;
  documentoId: string;
  /** "IPTU 2027: parcela 3 de 10". */
  titulo: string;
  vencida: boolean;
}

interface DocumentoComAviso {
  id: string;
  titulo: string;
  aviso_dias: number | null;
}

/** Parcelas em aberto de cada documento, com o título de cada uma, da mais próxima para a mais distante. */
export function parcelasEmAberto(parcelas: DocumentoParcela[], documentos: DocumentoComAviso[], hoje: string): (AvisoParcela & { avisarEm: string })[] {
  return documentos
    .flatMap((d) => {
      const doDocumento = parcelas.filter((p) => p.documento_id === d.id);
      const total = doDocumento.length > 0 ? totalDeParcelas(doDocumento) : 0;
      return doDocumento
        .filter((p) => !p.paga_em)
        .map((parcela) => ({
          parcela,
          documentoId: d.id,
          titulo: `${d.titulo}: ${nomeDaParcela(parcela, total)}`,
          vencida: parcela.vencimento < hoje,
          avisarEm: somarDias(parcela.vencimento, -(d.aviso_dias ?? AVISO_PADRAO_DIAS)),
        }));
    })
    .sort((a, b) => a.parcela.vencimento.localeCompare(b.parcela.vencimento) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
}

/** Parcelas vencidas ou já dentro do prazo de aviso. */
export function avisosDeParcelas(parcelas: DocumentoParcela[], documentos: DocumentoComAviso[], hoje: string): AvisoParcela[] {
  return parcelasEmAberto(parcelas, documentos, hoje).filter((a) => a.avisarEm <= hoje);
}
