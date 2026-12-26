import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdicionarDocumentoModal } from '../../components/AdicionarDocumentoModal';
import { AdicionarPessoaModal } from '../../components/AdicionarPessoaModal';
import { ArquivosDocumento } from '../../components/AnexosDocumento';
import { CampoCopiavel } from '../../components/CampoCopiavel';
import { IconePessoa } from '../../components/IconePessoa';
import { IconePng } from '../../components/IconeSupabase';
import { BotaoEditarDocumento, BotoesExclusao, LinhaDocumento } from '../../components/LinhaDocumento';
import { ModalDocumentoPessoal, PreencherDocumentos } from '../../components/ModalDocumentoPessoal';
import { VistosPassaporte } from '../../components/VistosPassaporte';
import {
  EM_COMUM,
  useAcessoFamilia,
  useDocumentoCampos,
  useDocumentoLocaisRenovacao,
  useDocumentos,
  useDocumentosPendentes,
  useExcluirDocumento,
  useProximosVencimentosPessoais,
} from '../../hooks/useDocumentos';
import { useSelecaoExclusao } from '../../hooks/useSelecaoExclusao';
import { useVistos } from '../../hooks/useVistos';
import { hojeIso } from '../../lib/datas';
import { camposDoFormulario, textoDoCampo, valoresSalvos } from '../../lib/documentosPadrao';
import { DOC_PASSAPORTE, semPreenchimento } from '../../lib/documentosPendentes';
import { NIVEL_CRIAR, NIVEL_EXCLUIR, type Nivel } from '../../lib/pessoasVisiveis';
import { textoVencimento } from '../../lib/validadeDocumento';
import { nomesDosParticipantes, proximosVencimentos, textoPrazo } from '../../lib/vencimentos';
import type { Documento, DocumentoCampo, DocumentoLocalRenovacao, PessoaDocumentos } from '../../types';

/** Tudo o que o documento tem preenchido, na ordem do formulário. */
function camposPreenchidos(documento: Documento, campos: DocumentoCampo[], locais: DocumentoLocalRenovacao[]): { rotulo: string; valor: string }[] {
  const { valores, livres } = valoresSalvos(documento, campos);
  const online = documento.renovar_tipo === 'online' || documento.renovar_tipo === 'ambos';
  const temAviso = documento.vencimento_tipo === 'data' || documento.vencimento_tipo === 'prazo';
  const aviso = !documento.aviso_vencimento ? 'Não' : documento.aviso_dias ? `Sim, ${documento.aviso_dias} dias antes` : 'Sim, no dia';
  return [
    ...camposDoFormulario(documento.modelo, valores, documento).map((c) => ({ rotulo: c.nome, valor: textoDoCampo(c, valores[c.nome] ?? '') })),
    { rotulo: documento.vencimento_tipo === 'data' ? 'Validade' : 'Vencimento', valor: textoVencimento(documento) ?? '' },
    { rotulo: 'Aviso de vencimento', valor: temAviso ? aviso : '' },
    { rotulo: 'Site para renovar', valor: (online && documento.renovar_site_nome) || '' },
    { rotulo: 'Link para renovar', valor: (online && documento.renovar_site_link) || '' },
    ...locais.flatMap((l) => [
      { rotulo: 'Local para renovar', valor: l.local ?? '' },
      { rotulo: 'Endereço', valor: l.endereco ?? '' },
      { rotulo: 'Telefone', valor: l.telefone ?? '' },
    ]),
    ...livres.map((c) => ({ rotulo: c.nome, valor: c.conteudo ?? '' })),
  ].filter((c) => c.valor);
}

/** Documento aberto na lista: tocar num campo copia; o ícone de editar abre o documento inteiro. */
function ExibicaoDocumentoPessoal({ documento, nivel, onEditar }: { documento: Documento; nivel: Nivel; onEditar: () => void }) {
  const { data: campos, isLoading: carregandoCampos, isError: erroCampos } = useDocumentoCampos(documento.id);
  const { data: locais, isLoading: carregandoLocais } = useDocumentoLocaisRenovacao(documento.id);
  if (carregandoCampos || carregandoLocais) return <p>Carregando…</p>;
  const preenchidos = camposPreenchidos(documento, campos ?? [], locais ?? []);
  return (
    <div className="documentos-item-expandido">
      {erroCampos && !campos ? (
        <p role="alert">Não foi possível carregar os campos.</p>
      ) : preenchidos.length === 0 ? (
        <p className="hierarquia-vazio">Nenhuma informação preenchida ainda.</p>
      ) : (
        <div className="documentos-campos-exibicao">
          {preenchidos.map((c, i) => (
            <CampoCopiavel key={`${c.rotulo}-${i}`} rotulo={c.rotulo} valor={c.valor} />
          ))}
        </div>
      )}
      <ArquivosDocumento documentoId={documento.id} />
      {documento.modelo === 'passaporte' && documento.pessoa_id && <VistosPassaporte pessoaId={documento.pessoa_id} passaporteNumero={documento.numero} nivel={nivel} />}
      {nivel >= NIVEL_CRIAR && <BotaoEditarDocumento onEditar={onEditar} />}
    </div>
  );
}

/** Documentos de uma pessoa ou, com `pessoa` null, os em comum. */
function ListaDocumentosPessoa({
  pessoa,
  pessoas,
  nivelPessoa,
  nivelFamilia,
  nivelEmComum,
  abrirDocumentoId,
}: {
  pessoa: PessoaDocumentos | null;
  pessoas: PessoaDocumentos[];
  nivelPessoa: Nivel;
  nivelFamilia: Nivel;
  nivelEmComum: (participantes: string[]) => Nivel;
  abrirDocumentoId: string | null;
}) {
  const pessoaId = pessoa?.id ?? EM_COMUM;
  const pessoaNome = pessoa?.nome ?? 'Em comum';
  const { data: documentos, isLoading, isError } = useDocumentos('pessoais', pessoaId);
  const { data: emComum } = useDocumentos('pessoais', EM_COMUM);
  const { data: vistos } = useVistos();
  const { data: pendencias } = useDocumentosPendentes();
  const excluir = useExcluirDocumento('pessoais', pessoaId);
  const selecao = useSelecaoExclusao(excluir.mutateAsync);

  const [busca, setBusca] = useState('');
  const [expandidos, setExpandidos] = useState<Set<string>>(() => new Set(abrirDocumentoId ? [abrirDocumentoId] : []));

  const [adicionando, setAdicionando] = useState(false);
  const [preenchendo, setPreenchendo] = useState<Documento[]>([]);
  const [editandoId, setEditandoId] = useState<string | null>(null);

  // Link de um visto (Hoje): abre o passaporte da pessoa assim que a lista chega.
  const [passaporteDoLink, setPassaporteDoLink] = useState(abrirDocumentoId === DOC_PASSAPORTE);
  useEffect(() => {
    if (!passaporteDoLink || !documentos) return;
    setPassaporteDoLink(false);
    setExpandidos((atual) => new Set([...atual, ...documentos.filter((d) => d.modelo === 'passaporte').map((d) => d.id)]));
  }, [passaporteDoLink, documentos]);

  const dados = documentos ?? [];
  const q = busca.trim().toLowerCase();
  const filtrados = !q ? dados : dados.filter((d) => d.titulo.toLowerCase().includes(q));

  function alternarExpandir(id: string) {
    setExpandidos((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  const nivelDe = (d: Documento): Nivel => (d.participantes ? nivelEmComum(d.participantes) : nivelPessoa);
  // Documento padrão guarda o conteúdo nos campos: a contagem deles vem junto com as pendências.
  const incompletos = new Set((pendencias ?? []).filter((d) => d.area === 'pessoais' && semPreenchimento(d)).map((d) => d.id));
  const nivelLista = pessoa ? nivelPessoa : nivelFamilia;
  const podeExcluirAlgum = (documentos ?? []).some((d) => nivelDe(d) >= NIVEL_EXCLUIR);
  const documentoEditando = editandoId ? (documentos ?? []).find((d) => d.id === editandoId) : undefined;
  const temPassaporte = (documentos ?? []).some((d) => d.modelo === 'passaporte');
  const vistosSemPassaporte = !!pessoa && !!documentos && !temPassaporte && (vistos ?? []).some((v) => v.pessoa_id === pessoa.id);

  return (
    <div className="documentos-lista-pagina">
      <div className="documentos-busca-linha">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder={pessoa ? `Buscar em ${pessoaNome}…` : 'Buscar nos documentos em comum…'}
          aria-label={pessoa ? `Buscar em ${pessoaNome}` : 'Buscar nos documentos em comum'}
        />
        {nivelLista >= NIVEL_CRIAR && (
          <button type="button" className="botao-adicionar-principal" onClick={() => setAdicionando(true)} disabled={selecao.selecionando}>
            + Documento
          </button>
        )}
        {podeExcluirAlgum && (
          <BotoesExclusao selecionando={selecao.selecionando} podeSalvar={selecao.marcados.size > 0 && !selecao.excluindo} onAlternar={selecao.alternarModo} onSalvar={() => void selecao.salvar()} />
        )}
      </div>

      {isLoading ? (
        <p>Carregando…</p>
      ) : isError && !documentos ? (
        <p role="alert">Não foi possível carregar os documentos. Tente de novo.</p>
      ) : filtrados.length === 0 ? (
        <p className="documentos-vazio">{q ? 'Nenhum resultado.' : pessoa ? `Nenhum documento em ${pessoaNome} ainda.` : 'Nenhum documento em comum ainda.'}</p>
      ) : (
        <div className="documentos-lista-area">
          {filtrados.map((d) => {
            const expandido = q ? true : expandidos.has(d.id);
            return (
              <div key={d.id}>
                <LinhaDocumento
                  titulo={d.titulo}
                  expandido={expandido}
                  onExpandir={() => alternarExpandir(d.id)}
                  selecionavel={selecao.selecionando && nivelDe(d) >= NIVEL_EXCLUIR}
                  marcado={selecao.marcados.has(d.id)}
                  onMarcar={() => selecao.alternar(d.id)}
                >
                  {incompletos.has(d.id) && <IconePng arquivo="Warnings/UI_Img_DataSnake_Enemy_Mark.png" tamanho={16} titulo="Ainda sem preenchimento" />}
                  {d.titulo}
                  {d.participantes && <span className="conta-detalhe">{nomesDosParticipantes(d.participantes, pessoas)}</span>}
                </LinhaDocumento>
                {expandido && <ExibicaoDocumentoPessoal documento={d} nivel={nivelDe(d)} onEditar={() => setEditandoId(d.id)} />}
              </div>
            );
          })}
        </div>
      )}

      {vistosSemPassaporte && <VistosPassaporte pessoaId={pessoa.id} passaporteNumero={null} nivel={nivelPessoa} />}

      {adicionando && (
        <AdicionarDocumentoModal
          pessoa={pessoa}
          pessoas={pessoas}
          documentos={[...(documentos ?? []), ...(pessoa ? (emComum ?? []).filter((d) => d.participantes?.includes(pessoa.id)) : [])]}
          nivelEmComum={nivelEmComum}
          onCriados={(criados) => {
            setAdicionando(false);
            setPreenchendo(criados);
          }}
          onFechar={() => setAdicionando(false)}
        />
      )}
      {preenchendo.length > 0 && <PreencherDocumentos documentos={preenchendo} pessoas={pessoas} nivelDe={nivelDe} onFim={() => setPreenchendo([])} />}
      {documentoEditando && (
        <ModalDocumentoPessoal
          key={documentoEditando.id}
          documento={documentoEditando}
          pessoas={pessoas}
          nivel={nivelDe(documentoEditando)}
          onSalvo={() => setEditandoId(null)}
          onFechar={() => setEditandoId(null)}
        />
      )}
    </div>
  );
}

/** Documentos, em comum e vistos dentro do prazo de aviso. */
function ResumoVencimentos({ pessoas, onSelecionar }: { pessoas: PessoaDocumentos[]; onSelecionar: (aba: string) => void }) {
  const { data: documentos } = useProximosVencimentosPessoais();
  const { data: vistos } = useVistos();
  const itens = useMemo(() => proximosVencimentos(documentos ?? [], vistos ?? [], pessoas, hojeIso()), [documentos, vistos, pessoas]);
  if (itens.length === 0) return null;
  return (
    <div className="documentos-resumo-vencimentos">
      <h3>Vencendo em breve</h3>
      <ul>
        {itens.map((item) => (
          <li key={item.id}>
            <button type="button" className="documentos-resumo-item" onClick={() => onSelecionar(item.aba)}>
              <strong>{item.quem}</strong> · {item.titulo}: {textoPrazo(item.diasRestantes, item.data)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AbasPessoas({
  pessoas,
  mostraEmComum,
  podeCriar,
  pessoaAtualId,
  onSelecionar,
  onCriar,
}: {
  pessoas: PessoaDocumentos[];
  mostraEmComum: boolean;
  podeCriar: boolean;
  pessoaAtualId: string | null;
  onSelecionar: (id: string) => void;
  onCriar: () => void;
}) {
  return (
    <nav className="app-nav documentos-abas-pessoa">
      {pessoas.map((p) => (
        <button key={p.id} type="button" className={`documentos-aba-pessoa${pessoaAtualId === p.id ? ' active' : ''}`} onClick={() => onSelecionar(p.id)}>
          <IconePessoa pessoa={p} />
          {p.nome}
        </button>
      ))}
      {mostraEmComum && (
        <button type="button" className={`documentos-aba-pessoa${pessoaAtualId === EM_COMUM ? ' active' : ''}`} onClick={() => onSelecionar(EM_COMUM)}>
          Em comum
        </button>
      )}
      {podeCriar && (
        <button type="button" className="documentos-aba-pessoa" onClick={onCriar} title="Adicionar pessoa à família">
          + Pessoa
        </button>
      )}
    </nav>
  );
}

export function DocumentosPessoaisPage() {
  // Só as pessoas que este login enxerga; o que dá para fazer depende do nível de acesso (migration 0041).
  const { pessoas: todas, visiveis: pessoas, nivelFamilia, nivelDe, nivelEmComum, isLoading, isError } = useAcessoFamilia();
  const { data: emComum } = useDocumentos('pessoais', EM_COMUM);
  const [parametros] = useSearchParams();
  const pessoaDoLink = parametros.get('pessoa');
  const documentoDoLink = parametros.get('doc');
  const [pessoaAtualId, setPessoaAtualId] = useState<string | null>(pessoaDoLink);
  const [criandoPessoa, setCriandoPessoa] = useState(false);
  const [preenchendo, setPreenchendo] = useState<Documento[]>([]);

  const mostraEmComum = (emComum ?? []).length > 0 || (nivelFamilia >= NIVEL_CRIAR && todas.length > 1);

  useEffect(() => {
    if (pessoas.length === 0) return;
    if (pessoaAtualId === EM_COMUM || pessoas.some((p) => p.id === pessoaAtualId)) return;
    setPessoaAtualId(pessoas[0].id);
  }, [pessoas, pessoaAtualId]);

  const pessoaAtual = pessoas.find((p) => p.id === pessoaAtualId) ?? null;
  const nivelNoDocumento = (d: Documento): Nivel => {
    if (d.participantes) return nivelEmComum(d.participantes);
    const dono = todas.find((p) => p.id === d.pessoa_id);
    return dono ? nivelDe(dono) : 0;
  };

  return (
    <div>
      <ResumoVencimentos pessoas={todas} onSelecionar={setPessoaAtualId} />
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p className="hierarquia-vazio">Não foi possível carregar as pessoas. Tente de novo.</p>
      ) : (
        <AbasPessoas
          pessoas={pessoas}
          mostraEmComum={mostraEmComum}
          podeCriar={nivelFamilia >= NIVEL_CRIAR}
          pessoaAtualId={pessoaAtualId}
          onSelecionar={setPessoaAtualId}
          onCriar={() => setCriandoPessoa(true)}
        />
      )}
      {(pessoaAtual || (pessoaAtualId === EM_COMUM && !isLoading && !isError)) && (
        <ListaDocumentosPessoa
          key={pessoaAtual?.id ?? EM_COMUM}
          pessoa={pessoaAtual}
          pessoas={todas}
          nivelPessoa={pessoaAtual ? nivelDe(pessoaAtual) : nivelFamilia}
          nivelFamilia={nivelFamilia}
          nivelEmComum={nivelEmComum}
          abrirDocumentoId={pessoaAtualId === pessoaDoLink ? documentoDoLink : null}
        />
      )}
      {!isLoading && !isError && pessoas.length === 0 && <p className="hierarquia-vazio">Nenhuma pessoa para mostrar ainda.</p>}
      {criandoPessoa && (
        <AdicionarPessoaModal
          pessoas={todas}
          onCriada={(pessoa, documentos) => {
            setCriandoPessoa(false);
            setPessoaAtualId(pessoa.id);
            setPreenchendo(documentos);
          }}
          onFechar={() => setCriandoPessoa(false)}
        />
      )}
      {preenchendo.length > 0 && <PreencherDocumentos documentos={preenchendo} pessoas={todas} nivelDe={nivelNoDocumento} onFim={() => setPreenchendo([])} />}
    </div>
  );
}
