/** Escolha em pílulas (uma ou várias, conforme quem usa trata o toque). */
export function Pilulas<T extends string | null>({
  rotulo,
  opcoes,
  selecionadas,
  onTocar,
}: {
  rotulo: string;
  opcoes: { valor: T; rotulo: string; desativada?: boolean }[];
  selecionadas: T[];
  onTocar: (valor: T) => void;
}) {
  return (
    <div className="pilulas-grupo" role="group" aria-label={rotulo}>
      <span className="pilulas-rotulo">{rotulo}</span>
      <div className="pilulas">
        {opcoes.map((o) => {
          const ativa = selecionadas.includes(o.valor);
          return (
            <button key={o.valor ?? 'nenhum'} type="button" className={`pilula${ativa ? ' pilula-ativa' : ''}`} aria-pressed={ativa} disabled={o.desativada} onClick={() => onTocar(o.valor)}>
              {o.rotulo}
            </button>
          );
        })}
      </div>
    </div>
  );
}
