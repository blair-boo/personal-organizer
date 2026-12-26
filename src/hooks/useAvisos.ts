import { useMemo } from 'react';
import { useAvisosParcelas } from './useParcelas';
import { useProximasDatasGatos } from './useProximasDatasGatos';
import { useTarefasManutencao } from './useTarefasManutencao';
import { contarVencidas } from '../lib/gatos';
import { hojeIso } from '../lib/datas';
import { usePendentes } from '../lib/offline/fila';
import { tarefaAtrasada } from '../lib/historicoTarefa';

/** Quantos avisos estão em aberto (tarefas atrasadas, vacinas e vermífugos vencidos, parcelas do IPTU vencidas, alterações sem enviar). */
export function useAvisos() {
  const { data: tarefas } = useTarefasManutencao();
  const proximas = useProximasDatasGatos();
  const pendentes = usePendentes();
  const parcelasVencidas = useAvisosParcelas().avisos.filter((p) => p.vencida).length;
  const atrasadas = useMemo(() => {
    const hoje = hojeIso();
    return (tarefas ?? []).filter((t) => t.ativo && tarefaAtrasada(t, hoje)).length;
  }, [tarefas]);
  const gatosVencidos = contarVencidas(proximas);
  return { atrasadas, gatosVencidos, parcelasVencidas, pendentes, total: atrasadas + gatosVencidos + parcelasVencidas + pendentes };
}
