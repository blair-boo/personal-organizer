import { idDoArquivo, type ArquivoDesejado } from './arquivos';

/**
 * "Aparelho confiável" (Settings > App): só nele os arquivos do bucket `confidencial` (anexos de
 * documentos, exames e fotos dos gatos, anexos do Storage) ficam guardados para abrir sem internet.
 * Nos outros aparelhos o texto dos documentos continua offline, mas os arquivos só abrem com internet.
 * Vale por aparelho (localStorage) e é desfeito ao sair da conta.
 */
export const CHAVE_APARELHO_CONFIAVEL = 'po-aparelho-confiavel';
export const BUCKET_CONFIDENCIAL = 'confidencial';

export function lerAparelhoConfiavel(): boolean {
  try {
    return localStorage.getItem(CHAVE_APARELHO_CONFIAVEL) === 'sim';
  } catch {
    return false;
  }
}

export function gravarAparelhoConfiavel(confiavel: boolean): void {
  try {
    if (confiavel) localStorage.setItem(CHAVE_APARELHO_CONFIAVEL, 'sim');
    else localStorage.removeItem(CHAVE_APARELHO_CONFIAVEL);
  } catch {
    // armazenamento bloqueado: o aparelho fica como não confiável
  }
}

/** Tira os arquivos confidenciais da lista do que deve ficar no aparelho, se ele não for confiável. */
export function filtrarPelaConfianca(desejados: ArquivoDesejado[], confiavel: boolean): ArquivoDesejado[] {
  return confiavel ? desejados : desejados.filter((a) => a.bucket !== BUCKET_CONFIDENCIAL);
}

/** Dos ids guardados (bucket/caminho), os do bucket confidencial. */
export function idsConfidenciais(ids: Iterable<string>): string[] {
  const prefixo = idDoArquivo({ bucket: BUCKET_CONFIDENCIAL, caminho: '' });
  return [...ids].filter((id) => id.startsWith(prefixo));
}
