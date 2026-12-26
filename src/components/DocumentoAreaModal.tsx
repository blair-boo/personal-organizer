import { useState } from 'react';
import {
  useAtualizarDocumentoArea,
  useCriarDocumentoCompleto,
  useDocumentoCampos,
  useSalvarCamposDocumento,
  type AnexoParaSalvar,
  type DadosCampoDocumento,
  type DadosDocumentoArea,
} from '../hooks/useDocumentos';
import { useLeitor } from '../hooks/useLeitor';
import { useParcelas, useSalvarParcelas } from '../hooks/useParcelas';
import { formatarData, formatarMoeda, hojeIso } from '../lib/datas';
import { mensagemDeErro } from '../lib/erros';
import { ehCertidaoDeDebitos, lerCertidaoIptu, lerCobrancaIptu, sugerirCampos, type CertidaoIptuLida, type CobrancaIptuLida } from '../lib/leitorIptu';
import { textoCorrido, montarLinhas, type ArquivoLido } from '../lib/leitorTexto';
import { completarLinhas } from '../lib/leitorValidacao';
import { MODELO_CERTIDAO, MODELO_IPTU, ordenarParcelas } from '../lib/parcelas';
import { caminhoAnexoDocumento } from '../lib/storage';
import type { AreaDocumento, Documento, DocumentoCampo, DocumentoParcela } from '../types';
import { EditorAnexosDocumento, useGuardarAnexos } from './AnexosDocumento';
import { EditorCampos, linhaCampo, type LinhaCampo } from './EditorCampos';
import { classeLido, nomeDoArquivo, RotuloLido, type ArquivoNovo } from './LeitorDocumento';
import { BotaoSalvarModal, ModalBase } from './ModalBase';
import { EditorParcelas, juntarParcelasLidas, linhaDaParcela, parcelaDaLinha, problemaDasParcelas, type LinhaParcela } from './ParcelasDocumento';
import { Pilulas } from './Pilulas';
import { useToast } from './Toast';

type TipoDocumento = 'comum' | typeof MODELO_IPTU | typeof MODELO_CERTIDAO;

const TIPOS: { valor: TipoDocumento; rotulo: string }[] = [
  { valor: 'comum', rotulo: 'Documento comum' },
  { valor: MODELO_IPTU, rotulo: 'Cobrança de IPTU' },
  { valor: MODELO_CERTIDAO, rotulo: 'Certidão de débitos' },
];

/** Campos que cada tipo já abre pedindo; ficam como campos livres do documento. */
const CAMPOS_DO_TIPO: Record<TipoDocumento, string[]> = {
  comum: [],
  [MODELO_IPTU]: ['Inscrição do imóvel', 'Ano', 'Valor total'],
  [MODELO_CERTIDAO]: ['Número', 'Inscrição do imóvel', 'Data de expedição', 'Situação'],
};

type Leitura = { tipo: 'comum'; campos: { nome: string; conteudo: string }[] } | { tipo: typeof MODELO_IPTU; dados: CobrancaIptuLida } | { tipo: typeof MODELO_CERTIDAO; dados: CertidaoIptuLida };

function interpretar(tipo: TipoDocumento, lido: ArquivoLido): Leitura {
  const hoje = hojeIso();
  if (tipo === 'comum') return { tipo, campos: sugerirCampos(lido, hoje) };
  // Quem escolheu "Cobrança" e anexou a certidão (ou o contrário) recebe os campos do que o arquivo é.
  return ehCertidaoDeDebitos(textoCorrido(montarLinhas(lido.trechos))) ? { tipo: MODELO_CERTIDAO, dados: lerCertidaoIptu(lido) } : { tipo: MODELO_IPTU, dados: lerCobrancaIptu(lido, hoje) };
}

function temDados(leitura: Leitura): boolean {
  if (leitura.tipo === 'comum') return leitura.campos.length > 0;
  if (leitura.tipo === MODELO_CERTIDAO) return Object.values(leitura.dados).some(Boolean);
  const { parcelas, ...resto } = leitura.dados;
  return parcelas.length > 0 || Object.values(resto).some(Boolean);
}

function camposDaLeitura(leitura: Leitura): { nome: string; conteudo: string }[] {
  if (leitura.tipo === 'comum') return leitura.campos;
  if (leitura.tipo === MODELO_IPTU) {
    const { inscricao, ano, valorTotal } = leitura.dados;
    return [
      { nome: 'Inscrição do imóvel', conteudo: inscricao ?? '' },
      { nome: 'Ano', conteudo: ano ?? '' },
      { nome: 'Valor total', conteudo: valorTotal === null ? '' : formatarMoeda(valorTotal) },
    ];
  }
  const { numero, inscricao, expedicao, situacao } = leitura.dados;
  return [
    { nome: 'Número', conteudo: numero ?? '' },
    { nome: 'Inscrição do imóvel', conteudo: inscricao ?? '' },
    { nome: 'Data de expedição', conteudo: expedicao ? formatarData(expedicao) : '' },
    { nome: 'Situação', conteudo: situacao ?? '' },
  ];
}

/** Tira os campos vazios do tipo anterior e abre os do novo. O que já foi escrito fica. */
function camposParaTipo(campos: LinhaCampo[], tipo: TipoDocumento): LinhaCampo[] {
  const escritos = campos.filter((c) => c.conteudo.trim() || (c.nome.trim() && !Object.values(CAMPOS_DO_TIPO).some((nomes) => nomes.includes(c.nome))));
  const faltam = CAMPOS_DO_TIPO[tipo].filter((nome) => !escritos.some((c) => c.nome === nome));
  return [...escritos, ...faltam.map((nome) => linhaCampo(nome))];
}

interface PropsModal {
  area: AreaDocumento;
  gatoId?: string;
  /** Ausente = documento novo. */
  documento?: Documento;
  onFechar: () => void;
}

function Editor({ area, gatoId, documento, campos: camposSalvos, parcelas: parcelasSalvas, onFechar }: PropsModal & { campos: DocumentoCampo[]; parcelas: DocumentoParcela[] }) {
  const { mostrarToast } = useToast();
  const [id] = useState(() => documento?.id ?? crypto.randomUUID());
  // Já existe no banco: se a gravação parar no meio, salvar de novo continua daqui em vez de criar outra vez.
  const [criado, setCriado] = useState(!!documento);
  const criar = useCriarDocumentoCompleto(area, undefined, gatoId);
  const atualizar = useAtualizarDocumentoArea(area, gatoId);
  const salvarCampos = useSalvarCamposDocumento(id);
  const salvarParcelas = useSalvarParcelas();
  const guardarAnexos = useGuardarAnexos(id);

  const [titulo, setTitulo] = useState(documento?.titulo ?? '');
  const [tipo, setTipo] = useState<TipoDocumento>(TIPOS.find((t) => t.valor === documento?.modelo)?.valor ?? 'comum');
  const [campos, setCampos] = useState<LinhaCampo[]>(() => camposSalvos.map((c) => ({ chave: c.id, nome: c.nome, conteudo: c.conteudo ?? '' })));
  const [parcelas, setParcelas] = useState<LinhaParcela[]>(() => ordenarParcelas(parcelasSalvas).map(linhaDaParcela));
  const [quantidadeLida, setQuantidadeLida] = useState<number | null>(null);
  const [avisoDias, setAvisoDias] = useState(String(documento?.aviso_dias ?? ''));
  const [validade, setValidade] = useState(documento?.vencimento_data ?? '');
  const [validadeLida, setValidadeLida] = useState(false);
  const [arquivos, setArquivos] = useState<ArquivoNovo[]>([]);
  const [salvando, setSalvando] = useState(false);

  function mudarTipo(novo: TipoDocumento) {
    setTipo(novo);
    setCampos(camposParaTipo(campos, novo));
  }

  const leitor = useLeitor<Leitura>({
    interpretar: (lido) => interpretar(tipo, lido),
    temDados,
    aplicar: (leitura) => {
      const base = leitura.tipo === tipo ? campos : camposParaTipo(campos, leitura.tipo);
      const lidas = completarLinhas(base, camposDaLeitura(leitura), linhaCampo);
      let preenchidos = lidas.preenchidos;
      setTipo(leitura.tipo);
      setCampos(lidas.linhas);
      if (leitura.tipo === MODELO_IPTU) {
        const juntas = juntarParcelasLidas(parcelas, leitura.dados.parcelas);
        setParcelas(juntas.linhas);
        setQuantidadeLida(leitura.dados.quantidade);
        preenchidos += juntas.preenchidos;
        if (!titulo.trim() && leitura.dados.ano) setTitulo(`IPTU ${leitura.dados.ano}`);
      }
      if (leitura.tipo === MODELO_CERTIDAO) {
        if (!validade && leitura.dados.validade) {
          setValidade(leitura.dados.validade);
          setValidadeLida(true);
          preenchidos++;
        }
        if (!titulo.trim()) setTitulo('Certidão de débitos do IPTU');
      }
      return preenchidos;
    },
  });

  async function salvar() {
    const semNome = campos.some((c) => c.conteudo.trim() && !c.nome.trim());
    const problema = !titulo.trim() ? 'Dê um título ao documento.' : semNome ? 'Dê um nome ao campo antes de salvar.' : tipo === MODELO_IPTU ? problemaDasParcelas(parcelas) : null;
    if (problema) {
      mostrarToast(problema, 'erro');
      return;
    }
    setSalvando(true);
    try {
      const paraGravar: DadosCampoDocumento[] = campos.filter((c) => c.nome.trim()).map((c) => ({ nome: c.nome.trim(), conteudo: c.conteudo.trim() || null, copiavel: true }));
      const venceEm = tipo === MODELO_CERTIDAO && validade ? validade : null;
      const doTipo: Omit<DadosDocumentoArea, 'titulo'> =
        area === 'apartamento'
          ? {
              modelo: tipo === 'comum' ? null : tipo,
              aviso_dias: tipo === MODELO_IPTU && Number(avisoDias) > 0 ? Number(avisoDias) : null,
              vencimento_tipo: venceEm ? 'data' : null,
              vencimento_data: venceEm,
              vencimento_calculada: venceEm,
            }
          : {};
      if (criado) {
        await atualizar.mutateAsync({ id, dados: { titulo: titulo.trim(), ...doTipo } });
        await salvarCampos.mutateAsync(paraGravar);
        await guardarAnexos(arquivos, setArquivos);
      } else {
        const anexos: AnexoParaSalvar[] = arquivos
          .filter((a) => a.guardar)
          .map((a) => ({ nome: nomeDoArquivo(a), arquivo_url: caminhoAnexoDocumento('documentos-pessoais', id, nomeDoArquivo(a), a.arquivo), nome_arquivo: a.arquivo.name, arquivoLocal: a.arquivo }));
        await criar.mutateAsync({ id, titulo: titulo.trim(), camposFixos: doTipo, camposLivres: paraGravar, anexos });
        setCriado(true);
        setArquivos([]);
      }
      const novasParcelas = tipo === MODELO_IPTU ? parcelas.map((l) => parcelaDaLinha(l, id)) : [];
      if (novasParcelas.length > 0 || parcelasSalvas.length > 0) await salvarParcelas.mutateAsync({ parcelas: novasParcelas, anteriores: parcelasSalvas });
      mostrarToast('Documento salvo.');
      onFechar();
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
      setSalvando(false);
    }
  }

  const rotulo = documento ? 'Editar documento' : 'Novo documento';
  return (
    <ModalBase
      aberto
      rotulo={documento?.titulo ?? rotulo}
      onFechar={onFechar}
      classe="modal-edicao"
      titulo={rotulo}
      alterado={arquivos.length > 0 || leitor.situacao === 'preencheu'}
      rodape={<BotaoSalvarModal onClick={() => void salvar()} disabled={!titulo.trim()} salvando={salvando} />}
    >
      <label>
        Título
        <input type="text" value={titulo} onChange={(e) => setTitulo(e.target.value)} data-autofocus />
      </label>
      {area === 'apartamento' && <Pilulas rotulo="Tipo" opcoes={TIPOS} selecionadas={[tipo]} onTocar={(valor) => mudarTipo(valor as TipoDocumento)} />}
      <EditorAnexosDocumento documentoId={documento?.id} novos={arquivos} onNovosChange={setArquivos} leitor={leitor} />
      <EditorCampos campos={campos} onChange={setCampos} />
      {tipo === MODELO_CERTIDAO && (
        <label className={classeLido(validadeLida)}>
          <RotuloLido lido={validadeLida}>Válida até</RotuloLido>
          <input
            type="date"
            value={validade}
            onChange={(e) => {
              setValidade(e.target.value);
              setValidadeLida(false);
            }}
          />
        </label>
      )}
      {tipo === MODELO_IPTU && <EditorParcelas linhas={parcelas} onChange={setParcelas} quantidadeLida={quantidadeLida} avisoDias={avisoDias} onAvisoDiasChange={setAvisoDias} />}
    </ModalBase>
  );
}

/** Cria ou edita um documento fora de Pessoais (Apartamento, Arquivo, Outros e Gatos), com a leitura do arquivo. */
export function DocumentoAreaModal(props: PropsModal) {
  const { documento, area, onFechar } = props;
  const campos = useDocumentoCampos(documento?.id ?? '');
  const parcelas = useParcelas();
  const precisaParcelas = area === 'apartamento' && !!documento;
  if (!documento) return <Editor {...props} campos={[]} parcelas={[]} />;
  if (campos.data && (!precisaParcelas || parcelas.data)) {
    return <Editor {...props} campos={campos.data} parcelas={(parcelas.data ?? []).filter((p) => p.documento_id === documento.id)} />;
  }
  return (
    <ModalBase aberto rotulo={documento.titulo} onFechar={onFechar} classe="modal-edicao" titulo="Editar documento">
      {campos.isLoading || (precisaParcelas && parcelas.isLoading) ? <p>Carregando…</p> : <p role="alert">Não foi possível carregar os campos deste documento. Tente de novo.</p>}
    </ModalBase>
  );
}
