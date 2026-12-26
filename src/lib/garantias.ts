import type { ItemGarantia, OrigemGarantia } from '../types';
import { somarDias, somarMesesNaData } from './datas';

export type DadosGarantia = Omit<ItemGarantia, 'id' | 'item_id' | 'arquivo_url' | 'nome_arquivo'>;

export const ROTULO_ORIGEM: Record<OrigemGarantia, string> = {
  nota: 'Prazo a partir da nota',
  documento: 'Documento de garantia',
  estendida: 'Garantia estendida comprada',
};

/** Último dia coberto pelas garantias do item, contando todas. */
export function cobertoAte(garantias: Pick<ItemGarantia, 'fim'>[]): string | null {
  return garantias.reduce<string | null>((maior, g) => (!maior || g.fim > maior ? g.fim : maior), null);
}

/** Item e o último dia coberto, para todos os itens de uma vez. */
export function coberturaPorItem(garantias: Pick<ItemGarantia, 'item_id' | 'fim'>[]): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const { item_id, fim } of garantias) {
    const atual = mapa.get(item_id);
    if (!atual || fim > atual) mapa.set(item_id, fim);
  }
  return mapa;
}

/** A estendida começa quando a anterior acaba; as outras, na data da compra. */
export function inicioSugerido(origem: OrigemGarantia, dataCompra: string | null, outras: Pick<ItemGarantia, 'fim'>[]): string | null {
  const ate = origem === 'estendida' ? cobertoAte(outras) : null;
  return ate ? somarDias(ate, 1) : dataCompra;
}

export function fimPeloPrazo(inicio: string | null, prazoMeses: number | null): string | null {
  return inicio && prazoMeses && prazoMeses > 0 ? somarMesesNaData(inicio, prazoMeses) : null;
}

/** O que falta para a garantia poder ser salva; null = tudo certo. */
export function problemaDaGarantia(inicio: string | null, fim: string | null): string | null {
  if (!fim) return 'Informe até quando a garantia vale.';
  if (inicio && inicio > fim) return 'A garantia precisa começar antes de acabar.';
  return null;
}
