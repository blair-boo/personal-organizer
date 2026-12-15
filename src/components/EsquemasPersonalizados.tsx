import { useEffect } from 'react';
import { useEsquemasPersonalizados } from '../hooks/useEsquemasPersonalizados';
import { useTemaEfetivo } from '../hooks/useTema';
import {
  atualizarCorDaBarra,
  cssDosEsquemasPersonalizados,
  idDoPersonalizado,
  instalarEsquemasPersonalizados,
  lerEsquemaSalvo,
  normalizarCores,
  salvarEsquema,
} from '../lib/esquemasCores';

/**
 * Não desenha nada: mantém na página o CSS dos esquemas de cores criados por quem está logado.
 * Se o esquema escolhido neste aparelho foi excluído, volta para o Original.
 */
export function EsquemasPersonalizados() {
  const { data: esquemas, isSuccess } = useEsquemasPersonalizados();
  const escuro = useTemaEfetivo() === 'escuro';

  useEffect(() => {
    if (!isSuccess || !esquemas) return;
    instalarEsquemasPersonalizados(
      cssDosEsquemasPersonalizados(esquemas.map((e) => ({ id: e.id, claro: normalizarCores(e.claro, 'claro'), escuro: normalizarCores(e.escuro, 'escuro') })))
    );
    const idEmUso = idDoPersonalizado(lerEsquemaSalvo());
    if (idEmUso && !esquemas.some((e) => e.id === idEmUso)) salvarEsquema('original');
    atualizarCorDaBarra(escuro);
  }, [esquemas, isSuccess, escuro]);

  return null;
}
