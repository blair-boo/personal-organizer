import { useMemo } from 'react';
import { BotaoVoltar } from '../../components/BotaoVoltar';
import { formatarData, formatarMoeda } from '../../lib/datas';
import { SeletorEscopoFinancas } from '../../components/SeletorEscopoFinancas';
import { useContas } from '../../hooks/useContas';
import { useEscopoFinancas } from '../../hooks/useEscopoFinancas';
import { useLancamentosParcelados } from '../../hooks/useResumoFinanceiro';
import { lancamentosDoEscopo } from '../../lib/financas';
import { comprasParceladasEmAndamento } from '../../lib/painelHoje';

export function ParcelamentosPage() {
  const { escopo, meuId } = useEscopoFinancas();
  const { data: contas } = useContas();
  const { data: lancamentosVisiveis, isLoading, isError } = useLancamentosParcelados();
  const lancamentos = useMemo(
    () => lancamentosDoEscopo(lancamentosVisiveis ?? [], contas ?? [], escopo, meuId),
    [lancamentosVisiveis, contas, escopo, meuId]
  );

  const compras = useMemo(() => comprasParceladasEmAndamento(lancamentos), [lancamentos]);

  if (isLoading) return (
    <>
      <BotaoVoltar />
      <SeletorEscopoFinancas />
      <p>Carregando…</p>
    </>
  );
  if (isError) return (
    <>
      <BotaoVoltar />
      <SeletorEscopoFinancas />
      <p className="hierarquia-vazio">Não foi possível carregar os parcelamentos. Tente de novo.</p>
    </>
  );
  if (compras.length === 0) return (
    <>
      <BotaoVoltar />
      <SeletorEscopoFinancas />
      <p className="hierarquia-vazio">Nenhum parcelamento em andamento.</p>
    </>
  );

  return (
    <>
    <BotaoVoltar />
    <SeletorEscopoFinancas />
    <ul className="lista-lancamentos lista-parcelamentos">
      {compras.map((c, i) => {
        const parcelasRestantes = c.parcelaTotal - c.ultimaParcelaVista;
        return (
          <li key={i}>
            <div>
              <strong>{c.descricao}</strong>
              <span className="conta-detalhe">
                Parcela {c.ultimaParcelaVista}/{c.parcelaTotal} · última em {formatarData(c.ultimaData)}
              </span>
            </div>
            <div>
              <span>{formatarMoeda(c.valorParcela)}/mês</span>
              <span className="conta-detalhe">
                Faltam {parcelasRestantes}× ({formatarMoeda(parcelasRestantes * c.valorParcela)})
              </span>
            </div>
          </li>
        );
      })}
    </ul>
    </>
  );
}
