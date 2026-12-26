import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useAuth } from '../auth/AuthContext';
import { modeloPorChave } from '../lib/documentosPadrao';
import { nivelEmComum, nivelNaFamilia, nivelNaPessoa, pessoasVisiveis, type QuemUsa } from '../lib/pessoasVisiveis';
import { useDocumentosAcessos } from './useDocumentosAcessos';
import { usePermissoes } from './usePermissoes';
import { supabase } from '../lib/supabaseClient';
import { executarOuEnfileirar } from '../lib/offline/executarOuEnfileirar';
import { caminhoAnexoDocumento } from '../lib/storage';
import { aposGravar, SEM_BLOQUEIO_OFFLINE } from './mutacoesOffline';
import type { DocumentoParaPendencia } from '../lib/documentosPendentes';
import type {
  AreaDocumento,
  Documento,
  DocumentoAnexo,
  DocumentoCampo,
  DocumentoLocalRenovacao,
  PapelFamilia,
  PessoaDocumentos,
  RenovarTipo,
  VencimentoTipo,
  VencimentoUnidade,
} from '../types';

const BUCKET_CONFIDENCIAL = 'confidencial';
const SUBPASTA_DOCUMENTOS_PESSOAIS = 'documentos-pessoais';

/** No lugar do id da pessoa: os documentos pessoais em comum, que são de duas ou mais pessoas. */
export const EM_COMUM = 'em_comum';

/** Consulta das pendências de preenchimento (quadros da aba Hoje). Fica sob 'documentos' para valer offline e ser invalidada junto. */
const CHAVE_PENDENCIAS = ['documentos', 'pendencias'] as const;

function queryKeyDocumentos(area: AreaDocumento, pessoaId?: string, gatoId?: string) {
  return ['documentos', area, pessoaId ?? null, gatoId ?? null];
}

export function useDocumentos(area: AreaDocumento, pessoaId?: string, gatoId?: string) {
  return useQuery({
    queryKey: queryKeyDocumentos(area, pessoaId, gatoId),
    queryFn: async () => {
      let query = supabase.from('documentos').select('*').eq('area', area);
      if (gatoId) query = query.eq('gato_id', gatoId);
      else query = pessoaId && pessoaId !== EM_COMUM ? query.eq('pessoa_id', pessoaId) : query.is('pessoa_id', null);
      const { data, error } = await query.order('ordem').order('titulo');
      if (error) throw error;
      return data as Documento[];
    },
  });
}

const ORDEM_DOCUMENTOS = { campo: 'ordem' };

export function useRenomearDocumento(area: AreaDocumento, pessoaId?: string, gatoId?: string) {
  const qc = useQueryClient();
  const chave = queryKeyDocumentos(area, pessoaId, gatoId);
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: ({ id, titulo }: { id: string; titulo: string }) => executarOuEnfileirar(qc, 'tabela.atualizar', { tabela: 'documentos', consultas: [chave], id, mudancas: { titulo } }),
    onSuccess: aposGravar(qc, [chave]),
  });
}

/** Persiste uma nova ordem (id -> índice) pra um conjunto de documentos. */
export function useReordenarDocumentos(area: AreaDocumento, pessoaId?: string, gatoId?: string) {
  const qc = useQueryClient();
  const chave = queryKeyDocumentos(area, pessoaId, gatoId);
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: async (ordens: { id: string; ordem: number }[]) => {
      let resultado: 'enviada' | 'enfileirada' = 'enviada';
      for (const { id, ordem } of ordens) {
        resultado = await executarOuEnfileirar(qc, 'tabela.atualizar', { tabela: 'documentos', consultas: [chave], id, mudancas: { ordem }, ordenarPor: ORDEM_DOCUMENTOS });
      }
      return resultado;
    },
    onSuccess: aposGravar(qc, [chave]),
  });
}

export function useExcluirDocumento(area: AreaDocumento, pessoaId?: string, gatoId?: string) {
  const qc = useQueryClient();
  const chave = queryKeyDocumentos(area, pessoaId, gatoId);
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: (id: string) => executarOuEnfileirar(qc, 'tabela.excluir', { tabela: 'documentos', consultas: [chave], ids: [id] }),
    onSuccess: aposGravar(qc, [chave, CHAVE_PENDENCIAS]),
  });
}

/** Pessoas da família (Settings > Família e Documentos > Pessoais), com ou sem login. */
export function useDocumentosPessoas() {
  return useQuery({
    queryKey: ['documentos_pessoas'],
    queryFn: async () => {
      const { data, error } = await supabase.from('documentos_pessoas').select('*').order('ordem').order('nome');
      if (error) throw error;
      return data as PessoaDocumentos[];
    },
  });
}

/** Linha de um documento padrão ainda por preencher. */
function linhaDoModelo(chave: string, dono: { pessoa_id: string } | { participantes: string[] }, ordem: number) {
  return { id: crypto.randomUUID(), area: 'pessoais', pessoa_id: null, participantes: null, ...dono, modelo: chave, titulo: modeloPorChave(chave).titulo, ordem };
}

export interface NovaPessoaFamilia {
  nome: string;
  papel: PapelFamilia | null;
  /** Chaves dos documentos padrão escolhidos (src/lib/documentosPadrao.ts). */
  modelos: string[];
  /** Com quem são os documentos em comum escolhidos. */
  emComumCom: string[];
}

/** Cria a pessoa e os documentos escolhidos, ainda por preencher. Funciona sem internet. */
export function useCriarPessoaDocumentos() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: async ({ nome, papel, modelos, emComumCom }: NovaPessoaFamilia) => {
      const pessoa: PessoaDocumentos = { id: crypto.randomUUID(), nome, ordem: 0, tipo: 'pessoa', usuario_id: null, papel, nivel_acesso: 'ver', participa_tarefas: false };
      const documentos = modelos.map((chave, i) => linhaDoModelo(chave, modeloPorChave(chave).emComum ? { participantes: [pessoa.id, ...emComumCom] } : { pessoa_id: pessoa.id }, i + 1));
      const resultado = await executarOuEnfileirar(qc, 'pessoa.criar', { pessoa, documentos });
      return { pessoa, documentos: documentos as unknown as Documento[], resultado };
    },
    onSuccess: ({ resultado }) => aposGravar(qc, [['documentos_pessoas'], ['documentos']])(resultado),
  });
}

export interface NovoDocumentoPessoal {
  /** Chave do documento padrão; null = documento livre. */
  modelo: string | null;
  titulo: string;
  /** Pessoas do documento em comum; null = só da pessoa. */
  participantes: string[] | null;
}

/** Cria documentos ainda por preencher, de uma pessoa ou em comum. Funciona sem internet. */
export function useAdicionarDocumentos(pessoaId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: async (novos: NovoDocumentoPessoal[]) => {
      const documentos: Documento[] = [];
      let resultado: 'enviada' | 'enfileirada' = 'enviada';
      for (const { modelo, titulo, participantes } of novos) {
        const consulta = queryKeyDocumentos('pessoais', participantes ? EM_COMUM : (pessoaId ?? undefined));
        const ordem = [...(qc.getQueryData<Documento[]>(consulta) ?? []), ...documentos].reduce((maior, d) => Math.max(maior, d.ordem ?? 0), 0) + 1;
        const linha = { id: crypto.randomUUID(), area: 'pessoais', pessoa_id: participantes ? null : pessoaId, participantes, modelo, titulo, ordem };
        resultado = await executarOuEnfileirar(qc, 'tabela.inserir', { tabela: 'documentos', consulta, linha, ordenarPor: ORDEM_DOCUMENTOS });
        documentos.push(linha as unknown as Documento);
      }
      return { documentos, resultado };
    },
    onSuccess: ({ resultado }) => aposGravar(qc, [['documentos']])(resultado),
  });
}

export function useRenomearPessoaDocumentos() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: ({ id, nome }: { id: string; nome: string }) =>
      executarOuEnfileirar(qc, 'tabela.atualizar', { tabela: 'documentos_pessoas', consultas: [['documentos_pessoas']], id, mudancas: { nome } }),
    onSuccess: aposGravar(qc, [['documentos_pessoas']]),
  });
}

export type DadosPessoaFamilia = Partial<Pick<PessoaDocumentos, 'nome' | 'papel' | 'nivel_acesso' | 'participa_tarefas'>>;

/** Nome, papel, tarefas e (só o admin) o nível de acesso. */
export function useAtualizarPessoaFamilia() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: ({ id, mudancas }: { id: string; mudancas: DadosPessoaFamilia }) =>
      executarOuEnfileirar(qc, 'tabela.atualizar', { tabela: 'documentos_pessoas', consultas: [['documentos_pessoas']], id, mudancas: { ...mudancas } }),
    onSuccess: aposGravar(qc, [['documentos_pessoas']]),
  });
}

/** Exclui a pessoa com os documentos, vistos e anexos dela. Os documentos em comum continuam com os outros participantes. */
export function useExcluirPessoaDocumentos() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: (id: string) => executarOuEnfileirar(qc, 'tabela.excluir', { tabela: 'documentos_pessoas', consultas: [['documentos_pessoas']], ids: [id] }),
    onSuccess: aposGravar(qc, [['documentos_pessoas'], ['documentos'], ['documentos_vistos'], ['documentos_proximos_vencimentos']]),
  });
}

/** O que quem está usando o app pode ver e mexer em Documentos > Pessoais e na família. Ver src/lib/pessoasVisiveis.ts. */
export function useAcessoFamilia() {
  const { session } = useAuth();
  const pessoas = useDocumentosPessoas();
  const acessos = useDocumentosAcessos();
  const { pronto, admin, podeEditar } = usePermissoes();
  const usuarioId = session?.user.id;
  const editaAba = podeEditar('documentos:pessoais');
  return useMemo(() => {
    const quem: QuemUsa = { usuarioId, admin, editaAba };
    const todas = (pessoas.data ?? []).filter((p) => p.tipo === 'pessoa');
    const liberados = acessos.data ?? [];
    return {
      quem,
      pessoas: todas,
      visiveis: pessoasVisiveis(todas, liberados, quem),
      nivelFamilia: nivelNaFamilia(todas, quem),
      nivelDe: (p: PessoaDocumentos) => nivelNaPessoa(p, todas, liberados, quem),
      nivelEmComum: (participantes: string[]) => nivelEmComum(participantes, todas, quem),
      isLoading: pessoas.isLoading || acessos.isLoading || !pronto,
      isError: pessoas.isError || acessos.isError,
    };
  }, [pessoas.data, pessoas.isLoading, pessoas.isError, acessos.data, acessos.isLoading, acessos.isError, usuarioId, admin, editaAba, pronto]);
}

export interface DocumentoAVencer {
  id: string;
  titulo: string;
  pessoa_id: string | null;
  participantes: string[] | null;
  vencimento_calculada: string;
  aviso_dias: number | null;
}

/** Documentos pessoais (e em comum) com aviso de vencimento ligado. Quem mostra junta os vistos e filtra pelo prazo (src/lib/vencimentos.ts). */
export function useProximosVencimentosPessoais() {
  return useQuery({
    queryKey: ['documentos_proximos_vencimentos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('documentos')
        .select('id, titulo, pessoa_id, participantes, vencimento_calculada, aviso_dias')
        .eq('area', 'pessoais')
        .eq('aviso_vencimento', true)
        .not('vencimento_calculada', 'is', null);
      if (error) throw error;
      return data as DocumentoAVencer[];
    },
  });
}

/** Documentos pessoais e de apartamento com o que falta para saber se estão pendentes (aba Hoje). */
export function useDocumentosPendentes() {
  return useQuery({
    queryKey: CHAVE_PENDENCIAS,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('documentos')
        .select('id, area, pessoa_id, participantes, titulo, ordem, numero, numero_espelho, emissao, vencimento_tipo, vencimento_data, vencimento_calculada, campos:documentos_campos(conteudo)')
        .in('area', ['pessoais', 'apartamento'])
        .is('gato_id', null);
      if (error) throw error;
      return (data as unknown as (Omit<DocumentoParaPendencia, 'qtdCamposVazios' | 'qtdCamposPreenchidos'> & { campos: { conteudo: string | null }[] })[]).map(
        ({ campos, ...documento }): DocumentoParaPendencia => {
          const qtdCamposVazios = campos.filter((c) => !c.conteudo?.trim()).length;
          return { ...documento, qtdCamposVazios, qtdCamposPreenchidos: campos.length - qtdCamposVazios };
        }
      );
    },
  });
}

/** Colunas do documento pessoal (área "pessoais") que o formulário grava. */
export interface DadosDocumentoPessoal {
  titulo: string;
  numero: string | null;
  numero_espelho: string | null;
  emissao: string | null;
  vencimento_tipo: VencimentoTipo | null;
  vencimento_data: string | null;
  vencimento_quantidade: number | null;
  vencimento_unidade: VencimentoUnidade | null;
  vencimento_calculada: string | null;
  aviso_vencimento: boolean;
  aviso_dias: number | null;
  renovar_tipo: RenovarTipo | null;
  renovar_site_nome: string | null;
  renovar_site_link: string | null;
  /** Só ao trocar de quem é o documento em comum. */
  participantes?: string[];
}

export function useAtualizarDocumentoPessoal(area: AreaDocumento, pessoaId?: string, gatoId?: string) {
  const qc = useQueryClient();
  const chave = queryKeyDocumentos(area, pessoaId, gatoId);
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: ({ id, dados }: { id: string; dados: DadosDocumentoPessoal }) =>
      executarOuEnfileirar(qc, 'tabela.atualizar', { tabela: 'documentos', consultas: [chave], id, mudancas: { ...dados }, ordenarPor: ORDEM_DOCUMENTOS }),
    onSuccess: aposGravar(qc, [chave, CHAVE_PENDENCIAS, ['documentos_proximos_vencimentos']]),
  });
}

export type DadosDocumentoArea = Partial<Pick<Documento, 'titulo' | 'modelo' | 'aviso_dias' | 'vencimento_tipo' | 'vencimento_data' | 'vencimento_calculada'>>;

/** Título, tipo (IPTU, certidão), aviso e validade de um documento fora de Pessoais. */
export function useAtualizarDocumentoArea(area: AreaDocumento, gatoId?: string) {
  const qc = useQueryClient();
  const chave = queryKeyDocumentos(area, undefined, gatoId);
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: ({ id, dados }: { id: string; dados: DadosDocumentoArea }) =>
      executarOuEnfileirar(qc, 'tabela.atualizar', { tabela: 'documentos', consultas: [chave], id, mudancas: { ...dados }, ordenarPor: ORDEM_DOCUMENTOS }),
    onSuccess: aposGravar(qc, [chave, CHAVE_PENDENCIAS]),
  });
}

/** Campos dos documentos: os do modelo (Pessoais) e os livres. */

function consultaDosCampos(documentoId: string) {
  return {
    queryKey: ['documento_campos', documentoId],
    queryFn: async () => {
      const { data, error } = await supabase.from('documentos_campos').select('*').eq('documento_id', documentoId).order('ordem');
      if (error) throw error;
      return data as DocumentoCampo[];
    },
    enabled: !!documentoId,
  };
}

export function useDocumentoCampos(documentoId: string) {
  return useQuery(consultaDosCampos(documentoId));
}

/** Campos de vários documentos de uma vez (para reaproveitar o que já foi preenchido em outro). */
export function useCamposDosDocumentos(documentoIds: string[]): { campos: DocumentoCampo[]; carregando: boolean } {
  return useQueries({
    queries: documentoIds.map(consultaDosCampos),
    combine: (resultados) => ({ campos: resultados.flatMap((r) => r.data ?? []), carregando: resultados.some((r) => r.isLoading) }),
  });
}

export interface DadosCampoDocumento {
  nome: string;
  conteudo: string | null;
  copiavel: boolean;
}

/** Substitui todos os campos livres de um documento pelo conjunto informado. Funciona sem internet. */
export function useSalvarCamposDocumento(documentoId: string) {
  const qc = useQueryClient();
  const chave = ['documento_campos', documentoId];
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: (campos: DadosCampoDocumento[]) =>
      executarOuEnfileirar(qc, 'tabela.substituirConjunto', {
        tabela: 'documentos_campos',
        coluna: 'documento_id',
        vinculoId: documentoId,
        consulta: chave,
        linhas: campos.map((campo, ordem) => ({ id: crypto.randomUUID(), documento_id: documentoId, ordem, ...campo })),
      }),
    onSuccess: aposGravar(qc, [chave, CHAVE_PENDENCIAS]),
  });
}

/** Locais de renovação presencial (Documentos Pessoais, quando Renovar = Presencial/Ambos). */
export function useDocumentoLocaisRenovacao(documentoId: string) {
  return useQuery({
    queryKey: ['documento_locais_renovacao', documentoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('documentos_locais_renovacao')
        .select('*')
        .eq('documento_id', documentoId)
        .order('ordem');
      if (error) throw error;
      return data as DocumentoLocalRenovacao[];
    },
    enabled: !!documentoId,
  });
}

export interface DadosLocalRenovacao {
  local: string | null;
  endereco: string | null;
  telefone: string | null;
}

/** Substitui todos os locais de renovação de um documento pelo conjunto informado. Funciona sem internet. */
export function useSalvarLocaisRenovacao(documentoId: string) {
  const qc = useQueryClient();
  const chave = ['documento_locais_renovacao', documentoId];
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: (locais: DadosLocalRenovacao[]) =>
      executarOuEnfileirar(qc, 'tabela.substituirConjunto', {
        tabela: 'documentos_locais_renovacao',
        coluna: 'documento_id',
        vinculoId: documentoId,
        consulta: chave,
        linhas: locais.map((local, ordem) => ({ id: crypto.randomUUID(), documento_id: documentoId, ordem, ...local })),
      }),
    onSuccess: aposGravar(qc, [chave]),
  });
}

function queryKeyAnexos(documentoId: string) {
  return ['documento_anexos', documentoId];
}

/** Anexos de documentos (bucket confidencial). URLs assinadas de curta duração — ver CLAUDE.md/plano de confidencialidade. */
export function useDocumentoAnexos(documentoId: string) {
  return useQuery({
    queryKey: queryKeyAnexos(documentoId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('documentos_anexos')
        .select('*')
        .eq('documento_id', documentoId)
        .order('criado_em');
      if (error) throw error;
      return data as DocumentoAnexo[];
    },
    enabled: !!documentoId,
  });
}

export function useAdicionarAnexoDocumento(documentoId: string) {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: ({ arquivo, nome }: { arquivo: File; nome: string }) =>
      executarOuEnfileirar(qc, 'anexo.incluir', {
        tabela: 'documentos_anexos',
        consulta: queryKeyAnexos(documentoId),
        linha: { id: crypto.randomUUID(), documento_id: documentoId, nome, arquivo_url: caminhoAnexoDocumento(SUBPASTA_DOCUMENTOS_PESSOAIS, documentoId, nome, arquivo), nome_arquivo: arquivo.name },
        bucket: BUCKET_CONFIDENCIAL,
        arquivoLocal: arquivo,
        nomeArquivo: arquivo.name,
      }),
    onSuccess: aposGravar(qc, [queryKeyAnexos(documentoId), CHAVE_PENDENCIAS]),
  });
}

export interface AnexoParaSalvar {
  nome: string;
  arquivo_url: string;
  nome_arquivo: string;
  /** O arquivo em si: sobe ao salvar o documento (ou com a fila, sem internet). */
  arquivoLocal: Blob;
}

export interface CriarDocumentoCompletoInput {
  id: string;
  titulo: string;
  camposFixos?: Partial<Omit<DadosDocumentoPessoal, 'titulo'>> & { modelo?: string | null };
  camposLivres?: DadosCampoDocumento[];
  locaisRenovacao?: DadosLocalRenovacao[];
  anexos?: AnexoParaSalvar[];
}

/**
 * Cria o documento inteiro de uma vez: linha em `documentos` (com o id gerado no navegador), campos,
 * locais de renovação e anexos. Os arquivos sobem depois da linha: o banco só aceita arquivo de um
 * documento que já existe.
 */
export function useCriarDocumentoCompleto(area: AreaDocumento, pessoaId?: string, gatoId?: string) {
  const qc = useQueryClient();
  const chave = queryKeyDocumentos(area, pessoaId, gatoId);
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: ({ id, titulo, camposFixos, camposLivres = [], locaisRenovacao = [], anexos = [] }: CriarDocumentoCompletoInput) => {
      const ordemNova = (qc.getQueryData<Documento[]>(chave) ?? []).reduce((maior, d) => Math.max(maior, d.ordem ?? 0), -1) + 1;
      return executarOuEnfileirar(qc, 'documento.criarCompleto', {
        consulta: chave,
        documento: { id, area, pessoa_id: pessoaId ?? null, gato_id: gatoId ?? null, titulo, ordem: ordemNova, ...camposFixos },
        campos: camposLivres.map((campo, ordem) => ({ id: crypto.randomUUID(), documento_id: id, ordem, ...campo })),
        locais: locaisRenovacao.map((local, ordem) => ({ id: crypto.randomUUID(), documento_id: id, ordem, ...local })),
        anexos: anexos.map(({ arquivoLocal, ...anexo }) => ({ linha: { id: crypto.randomUUID(), documento_id: id, ...anexo }, arquivoLocal, nomeArquivo: anexo.nome_arquivo })),
        bucket: BUCKET_CONFIDENCIAL,
      });
    },
    onSuccess: aposGravar(qc, [chave, CHAVE_PENDENCIAS, ['documento_campos'], ['documento_locais_renovacao'], ['documento_anexos']]),
  });
}

export function useRemoverAnexoDocumento(documentoId: string) {
  const qc = useQueryClient();
  return useMutation({
    onMutate: SEM_BLOQUEIO_OFFLINE,
    mutationFn: (anexo: DocumentoAnexo) =>
      executarOuEnfileirar(qc, 'anexo.excluir', { tabela: 'documentos_anexos', consulta: queryKeyAnexos(documentoId), id: anexo.id, bucket: BUCKET_CONFIDENCIAL, caminho: anexo.arquivo_url }),
    onSuccess: aposGravar(qc, [queryKeyAnexos(documentoId), CHAVE_PENDENCIAS]),
  });
}

export { BUCKET_CONFIDENCIAL };
