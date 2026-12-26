import { del, get, set } from 'idb-keyval';
import type { Query } from '@tanstack/react-query';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import { loginTemporario } from '../loginDoAparelho';

/**
 * Consultas que ficam guardadas no aparelho pra o app abrir sem internet:
 * Apartamento, Documentos, Storage e Finanças (só leitura), mais o que a interface
 * precisa pra se desenhar (abas e ícones). Lista fechada de propósito: consulta nova
 * só entra aqui se alguém decidir.
 * As de Finanças levam o id de quem está logado na chave (o cache do aparelho é um
 * só) e, por isso, nunca se misturam entre logins.
 */
const CONSULTAS_OFFLINE = new Set([
  'itens',
  'item_documentos',
  'itens_garantias',
  'item_tags',
  'tags_itens',
  'projetos',
  'projeto_anexos',
  'tarefas_manutencao',
  'tarefas_manutencao_historico',
  'tarefas_historico_pessoas',
  'tarefas_adiamentos',
  'gatos',
  'gato_vacinas',
  'gato_vermifugos',
  'gato_consultas',
  'gato_exames',
  'gato_pesos',
  'tarefa_classificacoes',
  'storage',
  'storage_itens',
  'storage_obs',
  'storage_anexos',
  'storage_caixa_anexos',
  'documentos',
  'documentos_pessoas',
  'documentos_vistos',
  // O que outros logins liberaram para mim e eu para eles (o id vai na chave).
  'documentos_acessos',
  'meu_perfil',
  'permissoes_abas',
  'documentos_proximos_vencimentos',
  'documento_campos',
  'documento_locais_renovacao',
  'documento_anexos',
  // Parcelas do IPTU (Apartamento > Documentos, Hoje e avisos).
  'documentos_parcelas',
  'abas_config',
  'icones_usos',
  // Arrumação da aba Hoje de quem está logado (o id vai na chave).
  'hoje_preferencias',
  // Esquemas de cores criados por quem está logado (o id vai na chave).
  'esquemas_cores',
  // Finanças (só leitura offline). Os lançamentos de quem compartilhou comigo também ficam no aparelho.
  'contas',
  'categorias',
  'lancamentos',
  'lancamentos_periodo',
  'lancamentos_parcelados',
  'regras_categorizacao',
  'financas_acessos',
  // Nomes dos logins no seletor de Finanças.
  'perfis',
]);

/**
 * Quanto tempo o que está guardado vale (e por quanto tempo o react-query mantém
 * consultas sem uso). O limite é o maior atraso que um setTimeout aceita
 * (2^31 - 1 ms, cerca de 24,8 dias): acima disso o temporizador dispara na hora
 * e o react-query descartaria cada consulta assim que ela saísse da tela.
 */
export const VALIDADE_OFFLINE_MS = 24 * 24 * 60 * 60 * 1000;
/** Mudou o formato de alguma consulta guardada? Aumente: o que estava guardado é descartado. */
export const VERSAO_DO_CACHE = 'v8';

const CHAVE_IDB = 'po-react-query-offline';

export function consultaFicaOffline(consulta: Pick<Query, 'queryKey' | 'state'>): boolean {
  const [nome] = consulta.queryKey;
  return consulta.state.status === 'success' && typeof nome === 'string' && CONSULTAS_OFFLINE.has(nome);
}

/** Só pela chave (sem olhar o estado), pra decidir o que invalidar ou apagar. */
export function chaveFicaOffline(queryKey: readonly unknown[]): boolean {
  const [nome] = queryKey;
  return typeof nome === 'string' && CONSULTAS_OFFLINE.has(nome);
}

/**
 * Guarda o cache do react-query no IndexedDB. Nada de JSON: o IndexedDB copia
 * Map e Date como são, e algumas consultas (item_tags, tarefa_classificacoes)
 * devolvem Map. Com o login não lembrado, nada é gravado.
 */
export function criarPersisterIdb(): Persister {
  return {
    persistClient: (cliente: PersistedClient) => (loginTemporario() ? undefined : set(CHAVE_IDB, cliente)),
    restoreClient: () => get<PersistedClient>(CHAVE_IDB),
    removeClient: () => del(CHAVE_IDB),
  };
}

/** Uma instância só, usada pelo provider do react-query e pela limpeza ao sair. */
export const persisterOffline: Persister = criarPersisterIdb();
