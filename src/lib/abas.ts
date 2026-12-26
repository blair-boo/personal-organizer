import type { AbaConfig } from '../types';

export interface AbaPadrao {
  /** Chave estável (nunca muda): `grupo:nome`. A rota não é editável, só nome, ícone e ordem. */
  chave: string;
  rotulo: string;
}

export type GrupoAbas = 'principal' | 'settings' | 'usuarios' | 'financas' | 'apartamento' | 'documentos';

export const ROTULOS_GRUPOS: Record<GrupoAbas, string> = {
  principal: 'Abas principais',
  settings: 'Abas de Settings',
  usuarios: 'Abas de Usuários',
  financas: 'Abas de Finanças',
  apartamento: 'Abas de Apartamento',
  documentos: 'Abas de Documentos',
};

/** Abas na ordem padrão, por grupo. */
export const ABAS_PADRAO: Record<GrupoAbas, AbaPadrao[]> = {
  principal: [
    { chave: 'principal:hoje', rotulo: 'Hoje' },
    { chave: 'principal:financas', rotulo: 'Finanças' },
    { chave: 'principal:apartamento', rotulo: 'Apartamento' },
    { chave: 'principal:storage', rotulo: 'Storage' },
    { chave: 'principal:documentos', rotulo: 'Documentos' },
    { chave: 'principal:settings', rotulo: 'Settings' },
  ],
  settings: [
    { chave: 'settings:categorias', rotulo: 'Categorias' },
    { chave: 'settings:icones', rotulo: 'Ícones' },
    { chave: 'settings:contas', rotulo: 'Contas e Cartões' },
    { chave: 'settings:usuarios', rotulo: 'Usuários' },
    { chave: 'settings:banco-lancamentos', rotulo: 'Banco de Lançamentos' },
    { chave: 'settings:calendario', rotulo: 'Calendário' },
    { chave: 'settings:backup', rotulo: 'Backup' },
    { chave: 'settings:app', rotulo: 'App' },
  ],
  usuarios: [
    { chave: 'usuarios:logins', rotulo: 'Logins' },
    // A chave nasceu quando Família era uma aba de Settings e não muda: nome, ícone e permissão dependem dela.
    { chave: 'settings:familia', rotulo: 'Família' },
  ],
  financas: [
    { chave: 'financas:conta-corrente', rotulo: 'Conta Corrente' },
    { chave: 'financas:cartao-credito', rotulo: 'Cartão de Crédito' },
    { chave: 'financas:resumo', rotulo: 'Resumo do Mês' },
    { chave: 'financas:resumo-geral', rotulo: 'Resumo Geral' },
    { chave: 'financas:parcelamentos', rotulo: 'Parcelamentos' },
  ],
  apartamento: [
    { chave: 'apartamento:itens', rotulo: 'Itens' },
    { chave: 'apartamento:projetos', rotulo: 'Projetos' },
    { chave: 'apartamento:tarefas', rotulo: 'Tarefas' },
    // Os mesmos documentos de Documentos > Apartamento, com a mesma permissão (src/lib/permissoesAbas.ts).
    { chave: 'apartamento:documentos', rotulo: 'Documentos' },
  ],
  documentos: [
    { chave: 'documentos:pessoais', rotulo: 'Pessoais' },
    { chave: 'documentos:gatos', rotulo: 'Gatos' },
    { chave: 'documentos:apartamento', rotulo: 'Apartamento' },
    { chave: 'documentos:arquivo', rotulo: 'Arquivo' },
    { chave: 'documentos:outros', rotulo: 'Outros' },
  ],
};

/** Abas principais que ficam na barra de baixo do celular. As outras vão para a tela "Mais". */
export const ABAS_BARRA_INFERIOR: readonly string[] = [
  'principal:hoje',
  'principal:financas',
  'principal:apartamento',
  'principal:documentos',
];

/** Rota de cada aba principal, pela chave estável. */
export const ROTA_PRINCIPAL: Record<string, string> = {
  'principal:hoje': '/hoje',
  'principal:financas': '/financas',
  'principal:apartamento': '/apartamento',
  'principal:storage': '/storage',
  'principal:documentos': '/documentos',
  'principal:settings': '/settings',
};

/** Aba principal da rota (pelo primeiro trecho do caminho), ou null fora delas (ex.: /mais). */
export function abaPrincipalDaRota(caminho: string): string | null {
  const primeiro = caminho.split('/').filter(Boolean)[0];
  const chave = `principal:${primeiro}`;
  return chave in ROTA_PRINCIPAL ? chave : null;
}

export interface AbaResolvida extends AbaPadrao {
  /** Nome exibido; '' = só o ícone. */
  nome: string;
}

/**
 * Aplica nome e ordem salvos sobre as abas padrão. Abas sem configuração mantêm
 * a posição padrão; as configuradas vêm pela ordem salva (empate: ordem padrão).
 */
export function resolverAbas(grupo: GrupoAbas, configs: AbaConfig[]): AbaResolvida[] {
  const porChave = new Map(configs.map((c) => [c.chave, c]));
  return ABAS_PADRAO[grupo]
    .map((aba, indicePadrao) => {
      const cfg = porChave.get(aba.chave);
      return {
        aba,
        indicePadrao,
        ordem: cfg ? cfg.ordem : indicePadrao,
        nome: cfg && cfg.nome !== null ? cfg.nome : aba.rotulo,
      };
    })
    .sort((a, b) => a.ordem - b.ordem || a.indicePadrao - b.indicePadrao)
    .map(({ aba, nome }) => ({ ...aba, nome }));
}

/**
 * Regra do modo de edição: nome vazio só vale se a aba tiver ícone
 * (aí aparece só o ícone); sem ícone o nome é obrigatório.
 */
export function nomeVazioInvalido(nome: string, temIcone: boolean): boolean {
  return nome.trim() === '' && !temIcone;
}
