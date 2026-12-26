import { supabase } from './supabaseClient';

/** Chama a edge function `gerenciar-usuarios`, que tem a chave de serviço e só atende admin. */
export async function chamarGerenciarUsuarios<T>(corpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('gerenciar-usuarios', { body: corpo });
  if (error) {
    // Erro HTTP da função: a mensagem útil vem no corpo da resposta.
    const resposta = (error as { context?: Response }).context;
    const detalhe = resposta ? await resposta.json().catch(() => null) : null;
    throw new Error((detalhe as { erro?: string } | null)?.erro ?? error.message);
  }
  if (data?.erro) throw new Error(data.erro as string);
  return data as T;
}
