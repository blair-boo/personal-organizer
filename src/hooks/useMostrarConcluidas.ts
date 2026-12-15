import { useState } from 'react';

/** Mostrar ou ocultar as tarefas concluídas hoje. Começa oculto; a escolha fica lembrada neste aparelho. */
export function useMostrarConcluidas(onde: 'hoje' | 'tarefas'): [boolean, () => void] {
  const chave = `mostrar-concluidas-${onde}`;
  const [mostrar, setMostrar] = useState(() => {
    try {
      return localStorage.getItem(chave) === '1';
    } catch {
      return false;
    }
  });
  function alternar() {
    setMostrar((atual) => {
      try {
        localStorage.setItem(chave, atual ? '0' : '1');
      } catch {
        // armazenamento bloqueado: vale só até fechar
      }
      return !atual;
    });
  }
  return [mostrar, alternar];
}
