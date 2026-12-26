export type TipoConta =
  | 'conta_corrente'
  | 'conta_poupanca'
  | 'conta_investimento'
  | 'cartao_credito'
  | 'cartao_beneficio';
export type StatusConta = 'ativo' | 'inativo' | 'cancelado' | 'expirado';
export type FormatoCartao = 'fisico' | 'virtual';
export type SubtipoVirtualCartao = 'recorrente' | 'expiravel';
export type TipoCategoria = 'despesa' | 'receita';
export type TipoLancamento = 'entrada' | 'saida';
export type StatusProjeto = 'planejado' | 'andamento' | 'concluido';
export type TipoDocumentoItem = 'nota_fiscal' | 'manual' | 'outro';
export type AreaDocumento = 'pessoais' | 'apartamento' | 'arquivo' | 'outros' | 'gatos';
export type VencimentoTipo = 'data' | 'prazo' | 'indeterminado';
export type VencimentoUnidade = 'dias' | 'meses' | 'anos';
export type RenovarTipo = 'online' | 'presencial' | 'ambos';

export interface Conta {
  id: string;
  nome: string | null;
  tipo: TipoConta;
  instituicao: string;
  cor: string | null;
  status: StatusConta;
  conta_vinculada_id: string | null;
  emissora: string | null;
  ultimos_4_digitos: string | null;
  formato: FormatoCartao | null;
  subtipo_virtual: SubtipoVirtualCartao | null;
  valor_deposito_mensal: number | null;
  dia_deposito: number | null;
  /** Login dono da conta. Lançamentos e importações herdam o dono pela conta. */
  dono_id: string;
  /** Conta conjunta: aparece na área Conjunto, e `donos` lista todos os logins donos. */
  conjunta: boolean;
  /** Logins donos de uma conta conjunta (inclui o dono_id). Vazio nas contas individuais. */
  donos: string[];
}

export interface Categoria {
  id: string;
  nome: string;
  tipo: TipoCategoria;
  parent_id: string | null;
  cor: string | null;
  icone_url: string | null;
  ordem: number;
}

export interface TagItem {
  id: string;
  nome: string;
  cor: string | null;
  icone_url: string | null;
}

export interface Lancamento {
  id: string;
  conta_id: string;
  importacao_id: string | null;
  data: string;
  descricao_original: string;
  descricao_normalizada: string;
  valor: number;
  tipo: TipoLancamento;
  categoria_id: string | null;
  parcela_atual: number | null;
  parcela_total: number | null;
  observacao: string | null;
  /** Despesa conjunta numa conta individual: dividida com `conjunto_com`. */
  conjunto: boolean;
  conjunto_com: string | null;
  /** Quem pagou (dono da conta). Só preenchido quando `conjunto`. */
  pagador_id: string | null;
  /** Parte de quem pagou, de 0 a 100. A diferença é de `conjunto_com`. */
  divisao_percentual: number;
}

export type NivelAcessoFinancas = 'ver' | 'editar';

/** O dono libera as próprias finanças a outro login. */
export interface FinancasAcesso {
  dono_id: string;
  convidado_id: string;
  nivel: NivelAcessoFinancas;
}

export interface Item {
  id: string;
  nome: string;
  marca: string | null;
  modelo: string | null;
  data_compra: string | null;
  valor: number | null;
  observacoes: string | null;
}

/** De onde vem a garantia: prazo contado da nota, certificado do fabricante ou garantia estendida comprada. */
export type OrigemGarantia = 'nota' | 'documento' | 'estendida';

export interface ItemGarantia {
  id: string;
  item_id: string;
  origem: OrigemGarantia;
  /** O que cobre ("Produto", "Compressor"). */
  cobre: string | null;
  prazo_meses: number | null;
  inicio: string | null;
  fim: string;
  /** Seguradora, loja ou fabricante. */
  empresa: string | null;
  /** Número da apólice ou do certificado. */
  numero: string | null;
  valor_pago: number | null;
  arquivo_url: string | null;
  nome_arquivo: string | null;
}

export interface ItemDocumento {
  id: string;
  item_id: string;
  tipo: TipoDocumentoItem;
  descricao: string | null;
  arquivo_url: string;
  nome_arquivo: string;
}

export interface Projeto {
  id: string;
  nome: string;
  descricao: string | null;
  status: StatusProjeto;
  data_inicio: string | null;
  data_conclusao: string | null;
}

export interface ProjetoAnexo {
  id: string;
  projeto_id: string;
  descricao: string | null;
  arquivo_url: string;
  nome_arquivo: string;
}

export interface TarefaManutencao {
  id: string;
  nome: string;
  frequencia_dias: number;
  ultima_execucao: string | null;
  /** Data de onde conta a próxima execução, quando difere de ultima_execucao (volta ao ciclo original após atraso). */
  proxima_a_partir_de: string | null;
  /** Tarefa adiada (ou pulada desta vez): a próxima execução é esta data, até ser feita de novo. */
  adiada_ate: string | null;
  /** Dias da semana (0 = segunda ... 6 = domingo), só para tarefas semanais. */
  dias_semana: number[];
  instrucoes: string | null;
  /** Quem faz a tarefa: ninguém ainda, uma pessoa, ou quem participa das tarefas (qualquer um / juntos). */
  responsavel_tipo: ResponsavelTipo;
  responsavel_pessoa_id: string | null;
  ativo: boolean;
}

export type BaseProximaExecucao = 'execucao' | 'prevista';

/** Uma vez em que a tarefa foi feita. */
export interface HistoricoTarefa {
  id: string;
  tarefa_id: string;
  data_execucao: string;
  /** Quando deveria ter sido feita; se for anterior a data_execucao, foi feita com atraso. */
  data_prevista: string | null;
  base_proxima: BaseProximaExecucao;
  observacao: string | null;
  criado_em: string;
}

export type TipoAdiamento = 'adiada' | 'pulada' | 'cancelada';

/** Uma vez em que a tarefa foi adiada, pulada ou teve o adiamento cancelado. */
export interface AdiamentoTarefa {
  id: string;
  tarefa_id: string;
  tipo: TipoAdiamento;
  /** Próxima execução prevista antes da mudança. */
  data_anterior: string | null;
  /** Nova data da próxima execução; null quando o adiamento foi cancelado. */
  adiada_para: string | null;
  /** Quem adiou (a pessoa ligada ao login). */
  pessoa_id: string | null;
  observacao: string | null;
  criado_em: string;
}

/** 'casal' é o cadastro antigo: não existe mais nenhum depois da migration 0041. */
export type TipoPessoaDocumentos = 'pessoa' | 'casal';

/** Papel na família: só um rótulo, não muda o acesso. */
export type PapelFamilia = 'parceiro' | 'filho' | 'pai_mae' | 'irmao' | 'outro';

/** O que um login pode fazer: só ver, criar e editar sem excluir, ou editar tudo. */
export type NivelAcessoDocumentos = 'ver' | 'criar' | 'editar';

/** Uma pessoa da família (Settings > Usuários > Família e Documentos > Pessoais), com ou sem login. */
export interface PessoaDocumentos {
  id: string;
  nome: string;
  ordem: number;
  tipo: TipoPessoaDocumentos;
  /** Login ligado a esta pessoa (para marcar quem está usando o app). */
  usuario_id: string | null;
  papel: PapelFamilia | null;
  /** O que o login desta pessoa pode fazer nos documentos de quem não tem login e nos em comum. */
  nivel_acesso: NivelAcessoDocumentos;
  /** Entra em "Qualquer um" e "Juntos" nas tarefas. */
  participa_tarefas: boolean;
}

/** O dono libera os próprios documentos a outro login. */
export interface DocumentosAcesso {
  dono_id: string;
  convidado_id: string;
  nivel: NivelAcessoDocumentos;
}

export type EntradasVisto = 'unica' | 'duas' | 'multiplas';

/** Visto de uma pessoa, mostrado dentro do passaporte dela. */
export interface Visto {
  id: string;
  pessoa_id: string;
  pais: string;
  tipo: string | null;
  numero: string | null;
  numero_controle: string | null;
  posto_emissor: string | null;
  entradas: EntradasVisto | null;
  /** Número do passaporte em que o visto foi emitido (o visto continua valendo quando o passaporte troca). */
  passaporte_numero: string | null;
  emissao: string | null;
  validade: string | null;
  aviso_vencimento: boolean;
  aviso_dias: number | null;
  anotacoes: string | null;
  arquivo_url: string | null;
  nome_arquivo: string | null;
}

export type ResponsavelTipo = 'nenhum' | 'pessoa' | 'qualquer' | 'juntos';

/** Quem fez uma execução de tarefa. */
export interface HistoricoPessoa {
  historico_id: string;
  pessoa_id: string;
}

export interface Documento {
  id: string;
  area: AreaDocumento;
  pessoa_id: string | null;
  /** Documento em comum: as duas ou mais pessoas de quem ele é (e aí pessoa_id é null). */
  participantes: string[] | null;
  gato_id: string | null;
  /** Documento padrão de que este nasceu (chave de src/lib/documentosPadrao.ts); null = criado livre. */
  modelo: string | null;
  titulo: string;
  ordem: number;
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
}

export interface DocumentoCampo {
  id: string;
  documento_id: string;
  nome: string;
  conteudo: string | null;
  copiavel: boolean;
  ordem: number;
}

export interface DocumentoLocalRenovacao {
  id: string;
  documento_id: string;
  local: string | null;
  endereco: string | null;
  telefone: string | null;
  ordem: number;
}

/** Parcela de um documento de IPTU. */
export interface DocumentoParcela {
  id: string;
  documento_id: string;
  numero: number;
  vencimento: string;
  valor: number | null;
  linha_digitavel: string | null;
  /** Data em que foi marcada como paga; null = em aberto. */
  paga_em: string | null;
}

export interface DocumentoAnexo {
  id: string;
  documento_id: string;
  nome: string;
  arquivo_url: string;
  nome_arquivo: string;
}

export interface CaixaStorage {
  id: string;
  /** Número da caixa; o código da etiqueta (C-014) sai dele. */
  numero: number;
  nome: string;
  ordem: number;
  /** Tag principal da caixa: os itens sem tag própria seguem esta. */
  tag_id: string | null;
}

export interface ItemStorage {
  id: string;
  storage_id: string;
  nome: string;
  quantidade: number | null;
  /** Tag (cômodo) do item, a mesma lista dos itens de Apartamento. */
  tag_id: string | null;
  ordem: number;
}

export interface ObsStorage {
  id: string;
  item_id: string;
  texto: string;
  ordem: number;
}

export interface AnexoStorage {
  id: string;
  item_id: string;
  nome: string;
  arquivo_url: string;
  nome_arquivo: string;
}

/** Anexo da caixa inteira (não de um item). */
export interface AnexoCaixaStorage {
  id: string;
  storage_id: string;
  nome: string;
  arquivo_url: string;
  nome_arquivo: string;
}

export interface Gato {
  id: string;
  nome: string;
  nascimento: string | null;
  ordem: number;
  /** Caminho da foto no bucket confidencial (gatos/{id}/foto-{timestamp}.{ext}). */
  foto_url: string | null;
}

export interface GatoVacina {
  id: string;
  gato_id: string;
  vacina: string;
  data: string;
  proxima_data: string | null;
}

export interface GatoVermifugo {
  id: string;
  gato_id: string;
  data: string;
  produto: string;
  proxima_data: string | null;
}

export interface GatoConsulta {
  id: string;
  gato_id: string;
  data: string;
  veterinario: string | null;
  observacao: string | null;
}

export interface GatoExame {
  id: string;
  gato_id: string;
  data: string;
  nome: string;
  arquivo_url: string;
  nome_arquivo: string;
}

export interface GatoPeso {
  id: string;
  gato_id: string;
  data: string;
  peso_kg: number;
  criado_em: string;
}

export interface IconeArquivo {
  id: string;
  nome: string;
  url: string;
  ordem: number;
}

/** Uma divisão da galeria de ícones: pasta do bucket ('' = arquivos soltos na raiz) e seus ícones. */
export interface PastaIcones {
  pasta: string;
  icones: IconeArquivo[];
}

/** Ícone da galeria marcado como favorito (pasta '' = raiz do bucket). */
export interface IconeFavorito {
  pasta: string;
  arquivo: string;
}

export type AlvoIcone = 'funcao' | 'categoria' | 'aba' | 'pessoa' | 'caixa';
export type TemaIcone = 'claro' | 'escuro' | 'ambos';
export type CorOrigemIcone = 'padrao' | 'app' | 'minha';

/** Qual ícone do bucket aparece em uma função, categoria ou aba, e como (tamanho, máscara, cor, tema). */
export interface UsoIcone {
  id?: string;
  alvo_tipo: AlvoIcone;
  alvo_id: string;
  icone_pasta: string;
  icone_arquivo: string;
  tamanho_delta: number;
  mascara: boolean;
  cor_origem: CorOrigemIcone;
  /** 'app': nome da variável CSS (ex.: --accent); 'minha': hex. */
  cor_valor: string | null;
  tema: TemaIcone;
}

export interface AbaConfig {
  chave: string;
  /** null = nome padrão; '' = só o ícone aparece. */
  nome: string | null;
  ordem: number;
}

export interface CorUsuario {
  id: string;
  hex: string;
  label: string;
  ordem: number;
}

export interface CalendarioFeed {
  id: string;
  nome: string;
  token: string;
  criado_em: string;
  /** Inclui as próximas vacinas e vermífugos dos gatos. */
  incluir_gatos: boolean;
  /** Inclui a próxima execução das tarefas de manutenção (menos diárias e semanais). */
  incluir_tarefas: boolean;
  incluir_iptu: boolean;
  /** Pessoas incluídas nesse link. Vazio = todas as que quem criou o link pode ver (calendario_escopo). */
  pessoas: PessoaDocumentos[];
}

/** Um backup que existe hoje no R2 (db/semanal/<nome> ou db/mensal/<nome>). */
export interface BackupSnapshot {
  tipo: 'semanal' | 'mensal';
  /** AAAA-MM-DD (semanal) ou AAAA-MM (mensal). */
  nome: string;
  tamanho_bytes: number;
  linhas: number | null;
}

/** Linha única de backup_status, publicada pelo workflow de backup. */
export interface BackupStatus {
  atualizado_em: string;
  snapshots: BackupSnapshot[];
  tamanho_total_bytes: number;
  tamanho_db_bytes: number;
  tamanho_arquivos_bytes: number;
  objetos_arquivos: number;
}

export type PapelUsuario = 'admin' | 'membro';

/** Um login do app (Settings > Usuários). Nasce por trigger quando o login é criado, inclusive no convite. */
export interface Perfil {
  usuario_id: string;
  email: string;
  papel: PapelUsuario;
  /** false enquanto o convite não foi aceito. */
  confirmado: boolean;
  criado_em: string;
}

/** App autenticador (TOTP) do login atual, para a verificação em duas etapas. */
export interface Autenticador {
  id: string;
  nome: string;
  confirmado: boolean;
  criado_em: string;
}

export interface CadastroAutenticador {
  id: string;
  /** Imagem do QR code (data URL de SVG) para ler no app autenticador. */
  qrCode: string;
  /** A mesma chave em texto, para digitar no app quando não dá para ler o QR code. */
  segredo: string;
}

/** Assuntos que podem aparecer na aba Hoje (a ordem padrão e os nomes ficam em src/lib/painelHoje.ts). */
export type ChaveAssuntoHoje =
  | 'tarefas'
  | 'gatos'
  | 'documentos_pessoais'
  | 'documentos_apartamento'
  | 'iptu'
  | 'alteracoes_pendentes'
  | 'quem_fez'
  | 'saldo_mes'
  | 'fatura_cartao'
  | 'parcelamentos'
  | 'acerto_conjunto'
  | 'proximos_7_dias'
  | 'garantias'
  | 'projetos'
  | 'backup';

/** Como o assunto aparece no Hoje: só o cartão pequeno do topo, só a seção com detalhes, os dois, ou nada. */
export type ModoBlocoHoje = 'cartao' | 'secao' | 'ambos' | 'oculto';

export interface BlocoHoje {
  chave: ChaveAssuntoHoje;
  modo: ModoBlocoHoje;
}

/** Esquema de cores criado por um login (Settings > App). Cores: token (sem "--") -> hex. */
export interface EsquemaPersonalizado {
  id: string;
  nome: string;
  claro: Record<string, string>;
  escuro: Record<string, string>;
}

/** Aparelho em que este login foi usado (Settings > App). Vem de listar_aparelhos(). */
export interface Aparelho {
  id: string;
  /** null = sessão aberta por uma versão antiga do app, que não registrava o aparelho. */
  nome: string | null;
  tipo: string | null;
  /** User agent, só nas sessões sem registro. */
  navegador: string | null;
  lembrado: boolean;
  confiavel: boolean;
  entrou_em: string;
  ultimo_uso: string;
  dados_apagados_em: string | null;
  logado: boolean;
  atual: boolean;
  registrado: boolean;
}
