import { somarPeriodo } from './datas';
import { acharRotulos, montarLinhas, textoCorrido, textoLivre, valorDe, type ArquivoLido, type Rotulos } from './leitorTexto';
import { dataNoTexto, datasNoTexto, semAcento, valoresNoTexto } from './leitorValidacao';

/** Lê certificado de garantia e apólice de garantia estendida. O que não estiver claro fica em branco. */

export interface GarantiaLida {
  prazo_meses: number | null;
  inicio: string | null;
  fim: string | null;
  empresa: string | null;
  numero: string | null;
  valor_pago: number | null;
}

const ROTULOS: Rotulos = {
  numero: ['Número do certificado', 'Nº do certificado', 'Certificado nº', 'Certificado n°', 'Número da apólice', 'Nº da apólice', 'Apólice nº', 'Apólice n°', 'Apólice', 'Número do bilhete', 'Nº do bilhete', 'Bilhete nº', 'Bilhete', 'Número do contrato', 'Nº do contrato', 'Número do termo'],
  inicio: ['Início da vigência', 'Início de vigência', 'Início da cobertura', 'Início da garantia', 'Início da garantia estendida', 'Válida a partir de', 'Vigência inicial'],
  fim: ['Fim da vigência', 'Fim de vigência', 'Término da vigência', 'Término de vigência', 'Final de vigência', 'Final da vigência', 'Fim da cobertura', 'Término da cobertura', 'Fim da garantia', 'Garantia até', 'Garantia válida até', 'Válida até', 'Válido até', 'Vigência final'],
  vigencia: ['Vigência', 'Período de vigência', 'Vigência do seguro', 'Período de cobertura', 'Vigência da garantia'],
  empresa: ['Seguradora', 'Razão social da seguradora', 'Garantidor', 'Fabricante', 'Empresa responsável'],
  valor: ['Prêmio total', 'Valor do prêmio', 'Valor total do prêmio', 'Valor pago', 'Valor da garantia', 'Valor da garantia estendida', 'Total a pagar', 'Valor total', 'Prêmio'],
  outros: ['CNPJ', 'CPF', 'Prêmio líquido', 'IOF', 'Ramo', 'Representante', 'Estipulante', 'Segurado', 'Data de emissão', 'Emissão', 'Produto', 'Modelo', 'Marca', 'Data da compra', 'Prazo', 'Processo SUSEP', 'Código SUSEP'],
};

const EXTENSO: Record<string, number> = { UM: 1, DOIS: 2, TRES: 3, QUATRO: 4, CINCO: 5, SEIS: 6, NOVE: 9, DEZ: 10, DOZE: 12, DEZOITO: 18, VINTE: 20, TRINTA: 30 };

function emMeses(quantidade: number, unidade: string): number | null {
  const meses = unidade.startsWith('ANO') ? quantidade * 12 : unidade.startsWith('MES') ? quantidade : quantidade % 365 === 0 ? (quantidade / 365) * 12 : quantidade % 30 === 0 ? quantidade / 30 : null;
  return meses && meses > 0 && meses <= 240 ? meses : null;
}

/** "garantia de 12 (doze) meses", "prazo de 1 ano", "90 dias de garantia legal e 9 meses de garantia contratual" (soma as duas). */
export function prazoDeGarantia(texto: string): number | null {
  const t = semAcento(texto).replace(/\s+/g, ' ');
  const PRAZO = String.raw`(\d{1,4}|UM|DOIS|TRES|QUATRO|CINCO|SEIS|NOVE|DEZ|DOZE|DEZOITO|VINTE|TRINTA)(?: ?\([^)]{2,40}\))? ?(DIAS?|MES(?:ES)?|ANOS?)\b`;
  const ler = (m: RegExpMatchArray | null) => (m ? emMeses(Number(m[1]) || EXTENSO[m[1]] || 0, m[2]) : null);
  const perto = (antes: string, depois: string) => ler(new RegExp(`${antes}${PRAZO}${depois}`).exec(t));
  const legal = perto('LEGAL[^.;]{0,30}? ', '') ?? perto('', '[^.;]{0,30}?LEGAL');
  const contratual = perto('(?:CONTRATUAL|ADICIONAL|COMPLEMENTAR)[^.;]{0,30}? ', '') ?? perto('', '[^.;]{0,30}?(?:CONTRATUAL|ADICIONAL|COMPLEMENTAR)');
  const total = perto('(?:GARANTIA|PRAZO|PERIODO)[^.;]{0,60}? ', '') ?? perto('', '[^.;]{0,20}?GARANTIA');
  // "12 meses, sendo 3 de garantia legal e 9 de contratual": o total escrito vale. Só as partes: soma.
  if (legal && contratual && (!total || total === legal || total === contratual)) return legal === contratual ? legal : legal + contratual;
  return total;
}

export function lerGarantia({ trechos }: ArquivoLido): GarantiaLida {
  const linhas = montarLinhas(trechos);
  const texto = textoCorrido(linhas);
  const rotulado = acharRotulos(linhas, ROTULOS);
  const vigencia = valorDe(rotulado, 'vigencia', (t) => {
    const datas = datasNoTexto(t);
    return datas.length >= 2 && datas[0] <= datas[1] ? { inicio: datas[0], fim: datas[1] } : null;
  }, 2);
  const inicio = valorDe(rotulado, 'inicio', dataNoTexto) ?? vigencia?.inicio ?? null;
  const prazo = prazoDeGarantia(texto);
  const fim = valorDe(rotulado, 'fim', dataNoTexto) ?? vigencia?.fim ?? (inicio && prazo ? somarPeriodo(inicio, prazo, 'meses') : null);
  const seguradora = /([\p{Lu}][\p{L}&. ]{2,40}(?:SEGUROS|SEGURADORA)(?: S[./]?A\.?)?)/u.exec(texto)?.[1];
  return {
    prazo_meses: prazo,
    inicio: inicio && fim && inicio > fim ? null : inicio,
    fim,
    empresa: valorDe(rotulado, 'empresa', (t) => (/\p{L}{3}/u.test(t) ? textoLivre(t.replace(/CNPJ.*$/i, '')) : null)) ?? seguradora?.trim() ?? null,
    numero: valorDe(rotulado, 'numero', (t) => /^(?:n[º°.o]\.? *)?([A-Z0-9][A-Z0-9./-]*\d[A-Z0-9./-]*)/i.exec(t)?.[1] ?? null),
    valor_pago: valorDe(rotulado, 'valor', (t) => valoresNoTexto(t)[0] ?? null),
  };
}

export function garantiaTemDados(g: GarantiaLida): boolean {
  return Object.values(g).some((v) => v !== null);
}
