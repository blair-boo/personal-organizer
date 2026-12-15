import { useRef, type ReactNode } from 'react';

const LIMITE_PX = 90;

interface ItemDeslizavelProps {
  className?: string;
  /** Rótulo do que acontece ao deslizar para a direita (aparece no fundo do item). */
  rotuloAcao: string;
  onDeslizar: () => void;
  children: ReactNode;
}

/**
 * Item de lista que, no celular, desliza para a direita para fazer uma ação (ex.: marcar a tarefa como
 * feita). Passou de 90px e soltou: faz a ação. Movimento mais vertical que horizontal é rolagem e não conta.
 */
export function ItemDeslizavel({ className, rotuloAcao, onDeslizar, children }: ItemDeslizavelProps) {
  const ref = useRef<HTMLLIElement>(null);
  const toque = useRef<{ x: number; y: number; dx: number; horizontal: boolean | null } | null>(null);

  function mover(x: number, y: number) {
    const t = toque.current;
    const el = ref.current;
    if (!t || !el) return;
    const dx = x - t.x;
    if (t.horizontal === null && (Math.abs(dx) > 8 || Math.abs(y - t.y) > 8)) t.horizontal = Math.abs(dx) > Math.abs(y - t.y);
    if (!t.horizontal) return;
    t.dx = Math.max(0, dx);
    el.style.setProperty('--deslize', `${t.dx}px`);
    el.classList.toggle('item-deslizavel-pronto', t.dx > LIMITE_PX);
  }

  function soltar() {
    const dx = toque.current?.dx ?? 0;
    toque.current = null;
    const el = ref.current;
    if (el) {
      el.style.removeProperty('--deslize');
      el.classList.remove('item-deslizavel-pronto');
    }
    if (dx > LIMITE_PX) onDeslizar();
  }

  return (
    <li
      ref={ref}
      className={className ? `item-deslizavel ${className}` : 'item-deslizavel'}
      data-acao={rotuloAcao}
      onTouchStart={(e) => (toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, horizontal: null })}
      onTouchMove={(e) => mover(e.touches[0].clientX, e.touches[0].clientY)}
      onTouchEnd={soltar}
      onTouchCancel={soltar}
    >
      {children}
    </li>
  );
}
