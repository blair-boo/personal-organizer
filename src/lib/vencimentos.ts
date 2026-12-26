import type { PessoaDocumentos, Visto } from '../types';
import { formatarData, somarDias } from './datas';
import { juntarNomes } from './responsaveis';

/** Vencimentos de documentos pessoais, em comum e vistos: quem, quanto falta e quando avisar. */

/** Quem aparece no endereço quando o documento é em comum (igual ao EM_COMUM dos hooks). */
const ABA_EM_COMUM = 'em_comum';

interface DocumentoAVencer {
  id: string;
  titulo: string;
  pessoa_id: string | null;
  participantes: string[] | null;
  vencimento_calculada: string;
  aviso_dias: number | null;
}

export interface ProximoVencimento {
  id: string;
  /** Aba de Documentos > Pessoais onde está: id da pessoa ou "em_comum". */
  aba: string;
  /** Documento a abrir; no visto, null (quem mostra abre o passaporte da pessoa). */
  documentoId: string | null;
  quem: string;
  titulo: string;
  data: string;
  diasRestantes: number;
}

export function nomesDosParticipantes(participantes: string[], pessoas: Pick<PessoaDocumentos, 'id' | 'nome'>[]): string {
  return juntarNomes(pessoas.filter((p) => participantes.includes(p.id)).map((p) => p.nome));
}

export function tituloDoVisto(visto: Pick<Visto, 'pais' | 'tipo'>): string {
  return visto.tipo ? `${visto.pais} · ${visto.tipo}` : visto.pais;
}

function diasAte(hoje: string, data: string): number {
  return Math.round((new Date(data).getTime() - new Date(hoje).getTime()) / 86400000);
}

/** O que tem aviso ligado e já entrou no prazo de aviso (inclui o que venceu), do mais urgente ao menos. */
export function proximosVencimentos(documentos: DocumentoAVencer[], vistos: Visto[], pessoas: Pick<PessoaDocumentos, 'id' | 'nome'>[], hoje: string): ProximoVencimento[] {
  const nome = new Map(pessoas.map((p) => [p.id, p.nome]));
  const noPrazo = (data: string, avisoDias: number | null) => data <= somarDias(hoje, avisoDias ?? 0);
  const itens: ProximoVencimento[] = [];
  for (const d of documentos) {
    if (!noPrazo(d.vencimento_calculada, d.aviso_dias)) continue;
    const quem = d.participantes ? nomesDosParticipantes(d.participantes, pessoas) : nome.get(d.pessoa_id ?? '');
    if (!quem) continue;
    itens.push({ id: d.id, aba: d.pessoa_id ?? ABA_EM_COMUM, documentoId: d.id, quem, titulo: d.titulo, data: d.vencimento_calculada, diasRestantes: diasAte(hoje, d.vencimento_calculada) });
  }
  for (const v of vistos) {
    const quem = nome.get(v.pessoa_id);
    if (!quem || !v.aviso_vencimento || !v.validade || !noPrazo(v.validade, v.aviso_dias)) continue;
    itens.push({ id: v.id, aba: v.pessoa_id, documentoId: null, quem, titulo: `Visto ${tituloDoVisto(v)}`, data: v.validade, diasRestantes: diasAte(hoje, v.validade) });
  }
  return itens.sort((a, b) => a.data.localeCompare(b.data));
}

export function textoPrazo(dias: number, data: string): string {
  if (dias < 0) return `venceu há ${Math.abs(dias)} ${dias === -1 ? 'dia' : 'dias'}`;
  if (dias === 0) return 'vence hoje';
  return `vence em ${dias} ${dias === 1 ? 'dia' : 'dias'} (${formatarData(data)})`;
}

/** Linha de baixo do visto na lista: "Válido até 15/08/2027 · avisar 180 dias antes" ou "Venceu em 02/05/2026". */
export function situacaoDoVisto(visto: Pick<Visto, 'validade' | 'aviso_vencimento' | 'aviso_dias'>, hoje: string): { texto: string; vencido: boolean } {
  if (!visto.validade) return { texto: 'Sem validade informada', vencido: false };
  if (visto.validade < hoje) return { texto: `Venceu em ${formatarData(visto.validade)}`, vencido: true };
  const aviso = visto.aviso_vencimento && visto.aviso_dias ? ` · avisar ${visto.aviso_dias} dias antes` : '';
  return { texto: `Válido até ${formatarData(visto.validade)}${aviso}`, vencido: false };
}
