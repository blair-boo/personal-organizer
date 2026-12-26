import { useState } from 'react';
import {
  EM_COMUM,
  useAtualizarDocumentoPessoal,
  useCamposDosDocumentos,
  useDocumentoCampos,
  useDocumentoLocaisRenovacao,
  useDocumentos,
  useSalvarCamposDocumento,
  useSalvarLocaisRenovacao,
  type DadosCampoDocumento,
} from '../hooks/useDocumentos';
import { useLeitor } from '../hooks/useLeitor';
import { hojeIso } from '../lib/datas';
import { camposDoFormulario, dadosConhecidos, separarParaGravar, temValidade, valoresSalvos, valoresSugeridos, type CampoPadrao, type ValoresCampos } from '../lib/documentosPadrao';
import { semPreenchimento } from '../lib/documentosPendentes';
import { mensagemDeErro } from '../lib/erros';
import { sugerirCampos } from '../lib/leitorIptu';
import { documentoTemDados, lerDocumentoPessoal, temLeitor, type DocumentoLido } from '../lib/leitorPessoais';
import { completarLinhas, completarVazios } from '../lib/leitorValidacao';
import { NIVEL_CRIAR, NIVEL_EXCLUIR, type Nivel } from '../lib/pessoasVisiveis';
import { colunasDaValidade, SEM_VALIDADE, validadeDoDocumento } from '../lib/validadeDocumento';
import type { Documento, DocumentoCampo, DocumentoLocalRenovacao, PessoaDocumentos } from '../types';
import { EditorAnexosDocumento, useGuardarAnexos } from './AnexosDocumento';
import { EditorCampos, linhaCampo, type LinhaCampo } from './EditorCampos';
import { classeLido, RotuloLido, type ArquivoNovo } from './LeitorDocumento';
import { BotaoSalvarModal, ModalBase } from './ModalBase';
import { Pilulas } from './Pilulas';
import { useToast } from './Toast';
import { ValidadeDocumento, type LinhaLocal } from './ValidadeDocumento';

/** Chave da validade entre os campos lidos (não é um campo do modelo). */
const VALIDADE = 'validade do documento';

const FORMATO_ISO = /^(\d{4}-\d{2}-\d{2})?$/;

function CampoDoModelo({ campo, valor, lido, onChange }: { campo: CampoPadrao; valor: string; lido: boolean; onChange: (valor: string) => void }) {
  // Data que já estava escrita de outro jeito continua como texto, para não sumir do campo.
  const tipoInput = campo.tipo === 'data' && FORMATO_ISO.test(valor) ? 'date' : 'text';
  return (
    <label className={classeLido(lido)}>
      <RotuloLido lido={lido}>{campo.nome}</RotuloLido>
      {campo.tipo === 'texto_longo' ? (
        <textarea rows={3} value={valor} onChange={(e) => onChange(e.target.value)} />
      ) : campo.tipo === 'opcao' ? (
        <select value={valor} onChange={(e) => onChange(e.target.value)}>
          <option value="">Selecione…</option>
          {(campo.opcoes ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : (
        <input type={tipoInput} value={valor} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

interface PropsModal {
  documento: Documento;
  pessoas: PessoaDocumentos[];
  /** Nível de quem está usando neste documento: excluir anexo e trocar os donos pedem o mais alto. */
  nivel: Nivel;
  /** Preenchendo vários em seguida: "1 de 5". */
  sequencia?: { atual: number; total: number };
  onSalvo: () => void;
  /** "Deixar para depois" (só na sequência). */
  onPular?: () => void;
  onFechar: () => void;
}

function titulo({ documento, sequencia }: PropsModal) {
  if (!sequencia || sequencia.total < 2) return documento.titulo;
  return (
    <>
      {documento.titulo} <span className="modal-titulo-detalhe">{`${sequencia.atual} de ${sequencia.total}`}</span>
    </>
  );
}

function EditorDocumento({ campos, locais, sugeridos, ...props }: PropsModal & { campos: DocumentoCampo[]; locais: DocumentoLocalRenovacao[]; sugeridos: ValoresCampos }) {
  const { documento, pessoas, nivel, sequencia, onSalvo, onPular, onFechar } = props;
  const { mostrarToast } = useToast();
  const atualizar = useAtualizarDocumentoPessoal('pessoais', documento.pessoa_id ?? EM_COMUM);
  const salvarCampos = useSalvarCamposDocumento(documento.id);
  const salvarLocais = useSalvarLocaisRenovacao(documento.id);
  const [inicial] = useState(() => valoresSalvos(documento, campos));
  const [valores, setValores] = useState<ValoresCampos>({ ...inicial.valores, ...sugeridos });
  const [livres, setLivres] = useState<LinhaCampo[]>(inicial.livres.map((c) => ({ chave: c.id, nome: c.nome, conteudo: c.conteudo ?? '' })));
  const [validade, setValidade] = useState(() => validadeDoDocumento(documento));
  const [linhasLocais, setLinhasLocais] = useState<LinhaLocal[]>(locais.map((l) => ({ chave: l.id, local: l.local ?? '', endereco: l.endereco ?? '', telefone: l.telefone ?? '' })));
  const [participantes, setParticipantes] = useState(documento.participantes);
  const [salvando, setSalvando] = useState(false);
  const [nome, setNome] = useState(documento.titulo);
  const [arquivos, setArquivos] = useState<ArquivoNovo[]>([]);
  const guardarAnexos = useGuardarAnexos(documento.id);
  // Campos do modelo (e a validade) que vieram da leitura e ainda não foram mexidos.
  const [lidos, setLidos] = useState<ReadonlySet<string>>(new Set());

  const leitor = useLeitor<DocumentoLido>({
    interpretar: (lido) => (documento.modelo && temLeitor(documento.modelo) ? lerDocumentoPessoal(documento.modelo, lido, hojeIso()) : { valores: {}, validade: null, livres: sugerirCampos(lido, hojeIso()) }),
    temDados: documentoTemDados,
    aplicar: (lido) => {
      const { valores: completos, preenchidos } = completarVazios(valores, lido.valores);
      const comLivres = completarLinhas(livres, lido.livres, linhaCampo);
      const poeValidade = !!lido.validade && mostraValidade && validade.tipo === 'data' && !validade.data;
      setValores(completos);
      setLivres(comLivres.linhas);
      if (poeValidade) setValidade({ ...validade, data: lido.validade ?? '' });
      setLidos((atual) => new Set([...atual, ...preenchidos, ...(poeValidade ? [VALIDADE] : [])]));
      return preenchidos.length + comLivres.preenchidos + (poeValidade ? 1 : 0);
    },
  });
  const conferido = (campo: string) => setLidos((atual) => new Set([...atual].filter((c) => c !== campo)));

  const mostraValidade = !!documento.vencimento_tipo || temValidade(documento.modelo, valores);
  const faltaPessoa = !!participantes && participantes.length < 2;

  async function salvar() {
    if (livres.some((c) => c.conteudo.trim() && !c.nome.trim())) {
      mostrarToast('Dê um nome ao campo antes de salvar.', 'erro');
      return;
    }
    setSalvando(true);
    try {
      const { colunas, linhas } = separarParaGravar(documento.modelo, valores, documento);
      const colunasValidade = mostraValidade ? colunasDaValidade(validade, colunas.emissao) : SEM_VALIDADE;
      const mudouDono = !!participantes && participantes.join() !== documento.participantes?.join();
      await atualizar.mutateAsync({ id: documento.id, dados: { titulo: nome.trim(), ...colunas, ...colunasValidade, ...(mudouDono ? { participantes } : {}) } });
      const novosCampos: DadosCampoDocumento[] = [
        ...linhas.map((l) => ({ ...l, copiavel: true })),
        ...livres.filter((c) => c.nome.trim()).map((c) => ({ nome: c.nome.trim(), conteudo: c.conteudo.trim() || null, copiavel: true })),
      ];
      if (novosCampos.length > 0 || campos.length > 0) await salvarCampos.mutateAsync(novosCampos);
      const presencial = colunasValidade.renovar_tipo === 'presencial' || colunasValidade.renovar_tipo === 'ambos';
      const novosLocais = !presencial
        ? []
        : linhasLocais
            .map((l) => ({ local: l.local.trim() || null, endereco: l.endereco.trim() || null, telefone: l.telefone.trim() || null }))
            .filter((l) => l.local || l.endereco || l.telefone);
      if (novosLocais.length > 0 || locais.length > 0) await salvarLocais.mutateAsync(novosLocais);
      await guardarAnexos(arquivos, setArquivos);
      mostrarToast('Documento salvo.');
      onSalvo();
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
      setSalvando(false);
    }
  }

  // Preenchendo pela primeira vez o anexo vem antes dos campos; depois, no fim, como na leitura.
  const anexos = <EditorAnexosDocumento documentoId={documento.id} podeExcluir={nivel >= NIVEL_EXCLUIR} novos={arquivos} onNovosChange={setArquivos} leitor={leitor} />;
  const temProximo = !!sequencia && sequencia.atual < sequencia.total;
  return (
    <ModalBase
      aberto
      rotulo={documento.titulo}
      onFechar={onFechar}
      classe="modal-edicao"
      titulo={titulo(props)}
      alterado={arquivos.length > 0 || leitor.situacao === 'preencheu'}
      rodape={
        onPular ? (
          <>
            <button type="button" onClick={onPular} disabled={salvando}>
              Deixar para depois
            </button>
            <button type="button" onClick={() => void salvar()} disabled={salvando || faltaPessoa}>
              {salvando ? 'Salvando…' : temProximo ? 'Salvar e ir ao próximo' : 'Salvar'}
            </button>
          </>
        ) : (
          <BotaoSalvarModal onClick={() => void salvar()} disabled={faltaPessoa || !nome.trim()} salvando={salvando} />
        )
      }
    >
      {onPular && anexos}
      {Object.keys(sugeridos).length > 0 && <p className="conta-detalhe">Preenchido com o que já está em outros documentos. Confira antes de salvar.</p>}
      <div className="documentos-form-fixo">
        {!onPular && (
          <label>
            Nome
            <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} />
          </label>
        )}
        {participantes && nivel >= NIVEL_EXCLUIR && (
          <>
            <Pilulas
              rotulo="De quem é"
              opcoes={pessoas.map((p) => ({ valor: p.id, rotulo: p.nome }))}
              selecionadas={participantes}
              onTocar={(id) => setParticipantes(participantes.includes(id) ? participantes.filter((p) => p !== id) : [...participantes, id])}
            />
            {faltaPessoa && <p role="alert">Escolha pelo menos duas pessoas.</p>}
          </>
        )}
        {camposDoFormulario(documento.modelo, valores, documento).map((campo) => (
          <CampoDoModelo
            key={campo.nome}
            campo={campo}
            valor={valores[campo.nome] ?? ''}
            lido={lidos.has(campo.nome)}
            onChange={(valor) => {
              setValores({ ...valores, [campo.nome]: valor });
              conferido(campo.nome);
            }}
          />
        ))}
        {mostraValidade && (
          <ValidadeDocumento
            valor={validade}
            onChange={(nova) => {
              if (nova.data !== validade.data) conferido(VALIDADE);
              setValidade(nova);
            }}
            locais={linhasLocais}
            onLocaisChange={setLinhasLocais}
            dataLida={lidos.has(VALIDADE)}
          />
        )}
        <EditorCampos campos={livres} onChange={setLivres} />
      </div>
      {!onPular && anexos}
    </ModalBase>
  );
}

/** Edita o documento pessoal inteiro de uma vez: anexos, campos, vencimento e campos livres. Documento vazio já abre com o que se sabe da pessoa. */
export function ModalDocumentoPessoal(props: PropsModal) {
  const { documento, onFechar } = props;
  const campos = useDocumentoCampos(documento.id);
  const locais = useDocumentoLocaisRenovacao(documento.id);
  const daPessoa = useDocumentos('pessoais', documento.pessoa_id ?? EM_COMUM);
  const preenchidos = (campos.data ?? []).filter((c) => c.conteudo?.trim()).length;
  const vazio = !!campos.data && semPreenchimento({ ...documento, qtdCamposPreenchidos: preenchidos });
  const outros = vazio && documento.pessoa_id ? (daPessoa.data ?? []).filter((d) => d.id !== documento.id) : [];
  const dosOutros = useCamposDosDocumentos(outros.map((d) => d.id));

  if (campos.data && locais.data && !daPessoa.isLoading && !dosOutros.carregando) {
    const sugeridos = vazio ? valoresSugeridos(documento.modelo, dadosConhecidos(outros, dosOutros.campos)) : {};
    return <EditorDocumento {...props} campos={campos.data} locais={locais.data} sugeridos={sugeridos} />;
  }
  const carregando = campos.isLoading || locais.isLoading || daPessoa.isLoading || dosOutros.carregando;
  return (
    <ModalBase aberto rotulo={documento.titulo} onFechar={onFechar} classe="modal-edicao" titulo={titulo(props)}>
      {carregando ? <p>Carregando…</p> : <p role="alert">Não foi possível carregar os campos deste documento. Tente de novo.</p>}
    </ModalBase>
  );
}

/** Preenche em seguida os documentos recém-criados, um por vez. "Deixar para depois" passa ao próximo; o X para por ali. */
export function PreencherDocumentos({ documentos, pessoas, nivelDe, onFim }: { documentos: Documento[]; pessoas: PessoaDocumentos[]; nivelDe: (d: Documento) => Nivel; onFim: () => void }) {
  const [posicao, setPosicao] = useState(0);
  const lista = documentos.filter((d) => nivelDe(d) >= NIVEL_CRIAR);
  const documento = lista[posicao];
  if (!documento) return null;
  const seguir = () => (posicao + 1 < lista.length ? setPosicao(posicao + 1) : onFim());
  return (
    <ModalDocumentoPessoal
      key={documento.id}
      documento={documento}
      pessoas={pessoas}
      nivel={nivelDe(documento)}
      sequencia={{ atual: posicao + 1, total: lista.length }}
      onSalvo={seguir}
      onPular={seguir}
      onFechar={onFim}
    />
  );
}
