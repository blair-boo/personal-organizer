import type { Documento, RenovarTipo, VencimentoTipo, VencimentoUnidade } from '../types';
import { formatarData, somarPeriodo } from './datas';

/** Vencimento, aviso e renovação de um documento pessoal: do banco para o formulário e de volta. */

export interface EstadoValidade {
  tipo: VencimentoTipo | '';
  data: string;
  quantidade: string;
  unidade: VencimentoUnidade | '';
  aviso: boolean;
  avisoDias: string;
  renovarTipo: RenovarTipo | '';
  siteNome: string;
  siteLink: string;
}

type ColunasValidade = Pick<
  Documento,
  | 'vencimento_tipo'
  | 'vencimento_data'
  | 'vencimento_quantidade'
  | 'vencimento_unidade'
  | 'vencimento_calculada'
  | 'aviso_vencimento'
  | 'aviso_dias'
  | 'renovar_tipo'
  | 'renovar_site_nome'
  | 'renovar_site_link'
>;

/** Sem vencimento escolhido, o formulário já abre pedindo a data, que é o caso mais comum. */
export function validadeDoDocumento(d: Documento): EstadoValidade {
  return {
    tipo: d.vencimento_tipo ?? 'data',
    data: d.vencimento_data ?? '',
    quantidade: d.vencimento_quantidade ? String(d.vencimento_quantidade) : '',
    unidade: d.vencimento_unidade ?? '',
    aviso: d.aviso_vencimento ?? false,
    avisoDias: d.aviso_dias ? String(d.aviso_dias) : '',
    renovarTipo: d.renovar_tipo ?? '',
    siteNome: d.renovar_site_nome ?? '',
    siteLink: d.renovar_site_link ?? '',
  };
}

export const SEM_VALIDADE: ColunasValidade = {
  vencimento_tipo: null,
  vencimento_data: null,
  vencimento_quantidade: null,
  vencimento_unidade: null,
  vencimento_calculada: null,
  aviso_vencimento: false,
  aviso_dias: null,
  renovar_tipo: null,
  renovar_site_nome: null,
  renovar_site_link: null,
};

/** Colunas de validade prontas para gravar. Data vazia ou prazo incompleto contam como "sem vencimento". */
export function colunasDaValidade(v: EstadoValidade, emissao: string | null): ColunasValidade {
  if (v.tipo === 'indeterminado') return { ...SEM_VALIDADE, vencimento_tipo: 'indeterminado' };
  const porData = v.tipo === 'data' && !!v.data;
  const quantidade = Number(v.quantidade);
  const porPrazo = v.tipo === 'prazo' && quantidade > 0 && !!v.unidade;
  if (!porData && !porPrazo) return SEM_VALIDADE;
  const online = v.renovarTipo === 'online' || v.renovarTipo === 'ambos';
  const calculada = porData ? v.data : emissao && v.unidade ? somarPeriodo(emissao, quantidade, v.unidade) : null;
  return {
    vencimento_tipo: porData ? 'data' : 'prazo',
    vencimento_data: porData ? v.data : null,
    vencimento_quantidade: porPrazo ? quantidade : null,
    vencimento_unidade: porPrazo ? v.unidade || null : null,
    vencimento_calculada: calculada,
    aviso_vencimento: v.aviso,
    aviso_dias: v.aviso && Number(v.avisoDias) > 0 ? Number(v.avisoDias) : null,
    renovar_tipo: v.renovarTipo || null,
    renovar_site_nome: online ? v.siteNome.trim() || null : null,
    renovar_site_link: online ? v.siteLink.trim() || null : null,
  };
}

const UNIDADE: Record<VencimentoUnidade, [string, string]> = { dias: ['dia', 'dias'], meses: ['mês', 'meses'], anos: ['ano', 'anos'] };

export function textoVencimento(d: Documento): string | null {
  if (d.vencimento_tipo === 'data' && d.vencimento_data) return formatarData(d.vencimento_data);
  if (d.vencimento_tipo === 'prazo' && d.vencimento_quantidade && d.vencimento_unidade) {
    const base = `${d.vencimento_quantidade} ${UNIDADE[d.vencimento_unidade][d.vencimento_quantidade === 1 ? 0 : 1]}`;
    return d.vencimento_calculada ? `${base} (vence em ${formatarData(d.vencimento_calculada)})` : base;
  }
  return d.vencimento_tipo === 'indeterminado' ? 'Indeterminado' : null;
}
