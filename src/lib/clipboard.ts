type MostrarToast = (mensagem: string, tipo?: 'ok' | 'erro' | 'info') => void;

/** Copia um texto pra área de transferência, com toast de sucesso/erro. Devolve se copiou. */
export async function copiarConteudo(texto: string, mostrarToast: MostrarToast, nomeCampo: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    mostrarToast('Copiado.');
    return true;
  } catch {
    mostrarToast(`Não foi possível copiar "${nomeCampo}".`, 'erro');
    return false;
  }
}
