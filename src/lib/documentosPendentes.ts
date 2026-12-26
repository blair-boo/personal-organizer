import type { Documento, PessoaDocumentos, Visto } from '../types';
import { nomesDosParticipantes, tituloDoVisto } from './vencimentos';

/** Por que um documento aparece como pendente. */
export type MotivoPendencia = 'sem_preenchimento' | 'vencido';

export type DadosPendencia = Pick<Documento, 'numero' | 'numero_espelho' | 'emissao' | 'vencimento_tipo' | 'vencimento_data' | 'vencimento_calculada'> & {
  /** Quantos campos do documento têm conteúdo. */
  qtdCamposPreenchidos: number;
};

/** Documento pessoal sem número, espelho, emissão, tipo de vencimento nem nenhum campo com conteúdo: ainda não foi preenchido. */
export function semPreenchimento(d: Omit<DadosPendencia, 'vencimento_data' | 'vencimento_calculada'>): boolean {
  return !d.numero && !d.numero_espelho && !d.emissao && !d.vencimento_tipo && d.qtdCamposPreenchidos === 0;
}

/** Vencimento "indeterminado" nunca vence; documento sem data de vencimento também não. */
export function estaVencido(d: Pick<Documento, 'vencimento_tipo' | 'vencimento_data' | 'vencimento_calculada'>, hoje: string): boolean {
  if (!d.vencimento_tipo || d.vencimento_tipo === 'indeterminado') return false;
  const data = d.vencimento_calculada ?? (d.vencimento_tipo === 'data' ? d.vencimento_data : null);
  return !!data && data < hoje;
}

/** Motivo da pendência de um documento pessoal, ou null se está em dia. A pendência é calculada dos dados: preencher ou renovar a faz sumir, e vencer a traz de volta. */
export function motivoPendencia(d: DadosPendencia, hoje: string): MotivoPendencia | null {
  if (estaVencido(d, hoje)) return 'vencido';
  if (semPreenchimento(d)) return 'sem_preenchimento';
  return null;
}

export const ROTULO_PENDENCIA: Record<MotivoPendencia, string> = {
  sem_preenchimento: 'sem preenchimento',
  vencido: 'vencido',
};

export interface DocumentoParaPendencia extends DadosPendencia {
  id: string;
  area: Documento['area'];
  pessoa_id: string | null;
  participantes: string[] | null;
  titulo: string;
  ordem: number;
  /** Quantos campos livres do documento foram criados mas estão sem conteúdo. */
  qtdCamposVazios: number;
}

export interface ItemPendente {
  id: string;
  titulo: string;
  motivo: MotivoPendencia;
}

/** Aba dos documentos em comum em Documentos > Pessoais (igual ao EM_COMUM dos hooks). */
const ABA_EM_COMUM = 'em_comum';
/** No lugar do id do documento, no endereço: abre o passaporte da pessoa, onde ficam os vistos. */
export const DOC_PASSAPORTE = 'passaporte';

export interface GrupoPendentes {
  /** Aba de Documentos > Pessoais: id da pessoa ou "em_comum". */
  aba: string;
  nome: string;
  itens: (ItemPendente & { /** Valor de `doc` no endereço. */ abrir: string })[];
}

/** Pendências dos documentos pessoais: um grupo por pessoa, com os vistos vencidos dela, e no fim os em comum. */
export function pendenciasPessoais(documentos: DocumentoParaPendencia[], pessoas: PessoaDocumentos[], vistos: Visto[], hoje: string): GrupoPendentes[] {
  const pendentes = (lista: DocumentoParaPendencia[], titulo: (d: DocumentoParaPendencia) => string): GrupoPendentes['itens'] =>
    [...lista]
      .sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo))
      .flatMap((d) => {
        const motivo = motivoPendencia(d, hoje);
        return motivo ? [{ id: d.id, titulo: titulo(d), motivo, abrir: d.id }] : [];
      });
  const pessoais = documentos.filter((d) => d.area === 'pessoais');
  const grupos = pessoas.map((p): GrupoPendentes => ({
    aba: p.id,
    nome: p.nome,
    itens: [
      ...pendentes(pessoais.filter((d) => d.pessoa_id === p.id), (d) => d.titulo),
      ...vistos
        .filter((v) => v.pessoa_id === p.id && !!v.validade && v.validade < hoje)
        .map((v) => ({ id: v.id, titulo: `Visto ${tituloDoVisto(v)}`, motivo: 'vencido' as const, abrir: DOC_PASSAPORTE })),
    ],
  }));
  const emComum = pendentes(pessoais.filter((d) => !!d.participantes), (d) => `${d.titulo} (${nomesDosParticipantes(d.participantes ?? [], pessoas)})`);
  return emComum.length > 0 ? [...grupos, { aba: ABA_EM_COMUM, nome: 'Em comum', itens: emComum }] : grupos;
}

/** Documentos de Apartamento com algum campo criado e ainda sem conteúdo (eles não têm número nem vencimento). */
export function pendenciasApartamento(documentos: DocumentoParaPendencia[]): ItemPendente[] {
  return documentos
    .filter((d) => d.area === 'apartamento' && d.qtdCamposVazios > 0)
    .sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo))
    .map((d) => ({ id: d.id, titulo: d.titulo, motivo: 'sem_preenchimento' as const }));
}
