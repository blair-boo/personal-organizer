import { useMemo } from 'react';
import { useProximasDatasGatos } from './useProximasDatasGatos';
import { useTarefasManutencao } from './useTarefasManutencao';
import { contarVencidas } from '../lib/gatos';
import { hojeIso } from '../lib/datas';
import { usePendentes } from '../lib/offline/fila';
import { tarefaAtrasada } from '../lib/historicoTarefa';

/** Quantos avisos estão em aberto (tarefas atrasadas, vacinas e vermífugos vencidos, alterações sem enviar). */
export function useAvisos() {
  const { data: tarefas } = useTarefasManutencao();
  const proximas = useProximasDatasGatos();
  const pendentes = usePendentes();
  const atrasadas = useMemo(() => {
    const hoje = hojeIso();
    return (tarefas ?? []).filter((t) => t.ativo && tarefaAtrasada(t, hoje)).length;
  }, [tarefas]);
  const gatosVencidos = contarVencidas(proximas);
  return { atrasadas, gatosVencidos, pendentes, total: atrasadas + gatosVencidos + pendentes };
}
