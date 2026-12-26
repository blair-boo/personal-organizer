import { useEffect, useState } from 'react';
import { copiarConteudo } from '../lib/clipboard';
import { useToast } from './Toast';

const TEMPO_DO_DESTAQUE_MS = 2000;

/** Campo de documento só para ler: tocar copia o conteúdo e destaca o campo. Sem conteúdo, não copia nada. */
export function CampoCopiavel({ rotulo, valor }: { rotulo: string; valor: string }) {
  const { mostrarToast } = useToast();
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!copiado) return;
    const espera = setTimeout(() => setCopiado(false), TEMPO_DO_DESTAQUE_MS);
    return () => clearTimeout(espera);
  }, [copiado]);

  return (
    <button
      type="button"
      className={`campo-copiavel${copiado ? ' campo-copiavel-copiado' : ''}`}
      onClick={async () => setCopiado(await copiarConteudo(valor, mostrarToast, rotulo))}
      disabled={!valor}
      title={valor ? `Copiar ${rotulo}` : `${rotulo} vazio`}
      aria-label={valor ? `Copiar ${rotulo}: ${valor}` : `${rotulo}: vazio`}
    >
      <span className="campo-copiavel-texto">
        <span className="campo-copiavel-rotulo">{rotulo}</span>
        <span className="campo-copiavel-valor">{valor || 'Vazio'}</span>
      </span>
      {copiado && <span className="campo-copiavel-aviso">Copiado</span>}
    </button>
  );
}
