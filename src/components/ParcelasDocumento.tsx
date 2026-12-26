import { useState } from 'react';
import { useMarcarParcelas, useParcelasDoDocumento } from '../hooks/useParcelas';
import { copiarConteudo } from '../lib/clipboard';
import { formatarData, formatarMoeda, hojeIso } from '../lib/datas';
import { mensagemDeErro } from '../lib/erros';
import type { ParcelaLida } from '../lib/leitorIptu';
import { formatarLinhaDigitavel, lerLinhaDigitavel, soDigitos } from '../lib/leitorValidacao';
import { AVISO_PADRAO_DIAS, gerarParcelas, ordenarParcelas } from '../lib/parcelas';
import type { DocumentoParcela } from '../types';
import { IconeFuncao } from './IconeUso';
import { useToast } from './Toast';

/** Parcelas do IPTU no documento aberto: copiar a linha digitável e marcar como paga. */
export function ParcelasDocumento({ documentoId, podeEditar }: { documentoId: string; podeEditar: boolean }) {
  const { parcelas, isLoading, isError } = useParcelasDoDocumento(documentoId);
  const marcar = useMarcarParcelas();
  const { mostrarToast } = useToast();
  const hoje = hojeIso();
  const abertas = parcelas.filter((p) => !p.paga_em);

  async function gravar(ids: string[], pagaEm: string | null, mensagem: string) {
    try {
      await marcar.mutateAsync({ ids, pagaEm });
      mostrarToast(mensagem);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <div className="documentos-secao">
      <h4>Parcelas</h4>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar as parcelas.</p>
      ) : parcelas.length === 0 ? (
        <p className="hierarquia-vazio">Nenhuma parcela ainda.</p>
      ) : (
        <ul className="parcelas-lista">
          {ordenarParcelas(parcelas).map((p) => {
            const vencida = !p.paga_em && p.vencimento < hoje;
            return (
              <li key={p.id} className={p.paga_em ? 'parcela-paga' : undefined}>
                <span className="parcela-texto">
                  <strong>{`${p.numero}ª`}</strong> {formatarData(p.vencimento)}
                  {p.valor !== null && ` · ${formatarMoeda(p.valor)}`}
                  <span className={vencida ? 'vistos-vencido' : 'conta-detalhe'}>{p.paga_em ? `Paga em ${formatarData(p.paga_em)}` : vencida ? 'Vencida' : 'Em aberto'}</span>
                </span>
                <span className="documentos-anexo-acoes">
                  {p.linha_digitavel && !p.paga_em && (
                    <button type="button" className="btn-icone" onClick={() => void copiarConteudo(p.linha_digitavel ?? '', mostrarToast, `linha digitável da parcela ${p.numero}`)} title="Copiar linha digitável" aria-label={`Copiar linha digitável da parcela ${p.numero}`}>
                      <IconeFuncao funcao="copiar" />
                    </button>
                  )}
                  {podeEditar && (
                    <label className="documentos-checkbox-linha">
                      <input type="checkbox" checked={!!p.paga_em} disabled={marcar.isPending} onChange={(e) => void gravar([p.id], e.target.checked ? hoje : null, e.target.checked ? 'Parcela marcada como paga.' : 'Parcela de volta para em aberto.')} />
                      Paga
                    </label>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {podeEditar && abertas.length > 1 && (
        <button type="button" onClick={() => void gravar(abertas.map((p) => p.id), hoje, 'Todas as parcelas marcadas como pagas.')} disabled={marcar.isPending}>
          Paguei à vista (cota única)
        </button>
      )}
    </div>
  );
}

/** Parcela no formulário: tudo texto, até salvar. */
export interface LinhaParcela {
  id: string;
  numero: string;
  vencimento: string;
  valor: string;
  linhaDigitavel: string;
  paga_em: string | null;
  lida?: boolean;
}

export function linhaDaParcela(p: DocumentoParcela): LinhaParcela {
  return { id: p.id, numero: String(p.numero), vencimento: p.vencimento, valor: String(p.valor ?? ''), linhaDigitavel: p.linha_digitavel ? formatarLinhaDigitavel(p.linha_digitavel) : '', paga_em: p.paga_em };
}

export function parcelaDaLinha(l: LinhaParcela, documentoId: string): DocumentoParcela {
  return { id: l.id, documento_id: documentoId, numero: Number(l.numero), vencimento: l.vencimento, valor: Number(l.valor) > 0 ? Number(l.valor) : null, linha_digitavel: soDigitos(l.linhaDigitavel) || null, paga_em: l.paga_em };
}

/** O que falta nas parcelas para poder salvar; null = tudo certo. */
export function problemaDasParcelas(linhas: LinhaParcela[]): string | null {
  if (linhas.some((l) => !l.vencimento)) return 'Informe o vencimento de todas as parcelas.';
  if (linhas.some((l) => !(Number.isInteger(Number(l.numero)) && Number(l.numero) > 0))) return 'Informe o número de todas as parcelas.';
  return null;
}

/** Junta o que foi lido: parcela com o mesmo número só é completada, nunca trocada. */
export function juntarParcelasLidas(linhas: LinhaParcela[], lidas: ParcelaLida[]): { linhas: LinhaParcela[]; preenchidos: number } {
  const resultado = [...linhas];
  let preenchidos = 0;
  for (const lida of lidas) {
    const novo = { vencimento: lida.vencimento ?? '', valor: String(lida.valor ?? ''), linhaDigitavel: lida.linha_digitavel ? formatarLinhaDigitavel(lida.linha_digitavel) : '' };
    const posicao = resultado.findIndex((l) => Number(l.numero) === lida.numero);
    if (posicao < 0) {
      resultado.push({ id: crypto.randomUUID(), numero: String(lida.numero), ...novo, paga_em: null, lida: true });
      preenchidos++;
      continue;
    }
    const atual = resultado[posicao];
    const completa = { ...atual, vencimento: atual.vencimento || novo.vencimento, valor: atual.valor || novo.valor, linhaDigitavel: atual.linhaDigitavel || novo.linhaDigitavel };
    if (completa.vencimento === atual.vencimento && completa.valor === atual.valor && completa.linhaDigitavel === atual.linhaDigitavel) continue;
    resultado[posicao] = { ...completa, lida: true };
    preenchidos++;
  }
  return { linhas: resultado.sort((a, b) => Number(a.numero) - Number(b.numero)), preenchidos };
}

/** Parcelas no formulário do IPTU: uma linha para cada, ou geradas pela quantidade e a primeira data. */
export function EditorParcelas({
  linhas,
  onChange,
  quantidadeLida,
  avisoDias,
  onAvisoDiasChange,
}: {
  linhas: LinhaParcela[];
  onChange: (linhas: LinhaParcela[]) => void;
  /** Número de parcelas lido do arquivo, quando ele não traz as datas. */
  quantidadeLida: number | null;
  avisoDias: string;
  onAvisoDiasChange: (dias: string) => void;
}) {
  const [quantidade, setQuantidade] = useState('');
  const [primeira, setPrimeira] = useState('');
  const [valor, setValor] = useState('');
  const quantas = Number(quantidade || quantidadeLida || 0);
  const podeGerar = Number.isInteger(quantas) && quantas > 0 && quantas <= 36 && !!primeira;
  const mudar = (id: string, mudancas: Partial<LinhaParcela>) => onChange(linhas.map((l) => (l.id === id ? { ...l, ...mudancas, lida: false } : l)));

  function gerar() {
    const novas = gerarParcelas(quantas, primeira, Number(valor) > 0 ? Number(valor) : null);
    onChange(novas.map((p) => linhaDaParcela({ ...p, id: crypto.randomUUID(), documento_id: '', paga_em: null })));
  }

  return (
    <div className="documentos-secao">
      <h4>Parcelas</h4>
      {linhas.length === 0 ? (
        <>
          <p className="leitor-aviso">Diga quantas são e a data da primeira. As outras saem uma por mês, e dá para mudar cada uma.</p>
          <div className="parcelas-gerar">
            <label>
              Quantas parcelas
              <input type="number" min={1} max={36} value={quantidade || (quantidadeLida ?? '')} onChange={(e) => setQuantidade(e.target.value)} />
            </label>
            <label>
              Primeiro vencimento
              <input type="date" value={primeira} onChange={(e) => setPrimeira(e.target.value)} />
            </label>
            <label>
              Valor de cada uma
              <input type="number" step="0.01" min={0} value={valor} onChange={(e) => setValor(e.target.value)} />
            </label>
          </div>
          <button type="button" onClick={gerar} disabled={!podeGerar}>
            Criar parcelas
          </button>
        </>
      ) : (
        <ul className="parcelas-editor">
          {linhas.map((l) => (
            <li key={l.id} className={l.lida ? 'campo-lido' : undefined}>
              <div className="parcelas-editor-linha">
                <input type="number" min={1} aria-label="Número da parcela" value={l.numero} onChange={(e) => mudar(l.id, { numero: e.target.value })} />
                <input type="date" aria-label={`Vencimento da parcela ${l.numero}`} value={l.vencimento} onChange={(e) => mudar(l.id, { vencimento: e.target.value })} />
                <input type="number" step="0.01" min={0} placeholder="Valor" aria-label={`Valor da parcela ${l.numero}`} value={l.valor} onChange={(e) => mudar(l.id, { valor: e.target.value })} />
                <button type="button" className="btn-icone btn-icone-perigo" onClick={() => onChange(linhas.filter((x) => x.id !== l.id))} title="Tirar parcela" aria-label={`Tirar parcela ${l.numero}`}>
                  <IconeFuncao funcao="excluir" />
                </button>
              </div>
              <input type="text" inputMode="numeric" placeholder="Linha digitável (opcional)" aria-label={`Linha digitável da parcela ${l.numero}`} value={l.linhaDigitavel} onChange={(e) => mudar(l.id, { linhaDigitavel: e.target.value })} />
              {l.linhaDigitavel && !lerLinhaDigitavel(l.linhaDigitavel, hojeIso()) && <p className="leitor-aviso leitor-aviso-falha">Os números não conferem. Veja se não falta ou sobra algum.</p>}
              {l.lida && <span className="campo-lido-etiqueta">lido do arquivo</span>}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => onChange([...linhas, { id: crypto.randomUUID(), numero: String(Math.max(0, ...linhas.map((l) => Number(l.numero) || 0)) + 1), vencimento: '', valor: '', linhaDigitavel: '', paga_em: null }])}
      >
        + Parcela
      </button>
      <label>
        Avisar quantos dias antes
        <input type="number" min={1} value={avisoDias} placeholder={String(AVISO_PADRAO_DIAS)} onChange={(e) => onAvisoDiasChange(e.target.value)} />
      </label>
      <p className="leitor-aviso">O aviso aparece na aba Hoje e, com "Incluir IPTU" ligado, no link de calendário.</p>
    </div>
  );
}
