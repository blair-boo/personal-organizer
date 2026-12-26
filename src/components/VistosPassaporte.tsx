import { useState } from 'react';
import { useExcluirVisto, useSalvarVisto, useVistos } from '../hooks/useVistos';
import { useLeitor } from '../hooks/useLeitor';
import { formatarData, hojeIso } from '../lib/datas';
import { mensagemDeErro } from '../lib/erros';
import { lerVisto, vistoTemDados, type VistoLido } from '../lib/leitorPessoais';
import { completarVazios } from '../lib/leitorValidacao';
import { NIVEL_CRIAR, NIVEL_EXCLUIR, type Nivel } from '../lib/pessoasVisiveis';
import { situacaoDoVisto, tituloDoVisto } from '../lib/vencimentos';
import type { EntradasVisto, Visto } from '../types';
import { abrirAnexo, AcoesArquivo } from './AnexosDocumento';
import { CampoCopiavel } from './CampoCopiavel';
import { useDialogos } from './Dialogo';
import { IconeChevron } from './IconesProvisorios';
import { IconeFuncao } from './IconeUso';
import { arquivoNovo, ArquivosNovos, BotaoLerDocumento, classeLido, RotuloLido, type ArquivoNovo } from './LeitorDocumento';
import { BotaoSalvarModal, ModalBase } from './ModalBase';
import { useToast } from './Toast';

const ROTULO_ENTRADAS: Record<EntradasVisto, string> = { unica: 'Única', duas: 'Duas', multiplas: 'Múltiplas' };
const AVISO_PADRAO_DIAS = '180';

function VistoModal({ visto, pessoaId, passaporteNumero, podeExcluir, onFechar }: { visto: Visto | null; pessoaId: string; passaporteNumero: string | null; podeExcluir: boolean; onFechar: () => void }) {
  const { mostrarToast } = useToast();
  const { confirmar } = useDialogos();
  const salvar = useSalvarVisto();
  const [campos, setCampos] = useState({
    pais: visto?.pais ?? '',
    tipo: visto?.tipo ?? '',
    numero: visto?.numero ?? '',
    numero_controle: visto?.numero_controle ?? '',
    posto_emissor: visto?.posto_emissor ?? '',
    passaporte_numero: visto ? (visto.passaporte_numero ?? '') : (passaporteNumero ?? ''),
    emissao: visto?.emissao ?? '',
    validade: visto?.validade ?? '',
    anotacoes: visto?.anotacoes ?? '',
  });
  const [entradas, setEntradas] = useState<EntradasVisto | ''>(visto?.entradas ?? '');
  const [aviso, setAviso] = useState(visto?.aviso_vencimento ?? true);
  const [avisoDias, setAvisoDias] = useState(visto ? String(visto.aviso_dias ?? '') : AVISO_PADRAO_DIAS);
  const [arquivos, setArquivos] = useState<ArquivoNovo[]>([]);
  const [lidos, setLidos] = useState<ReadonlySet<string>>(new Set());
  const [removerArquivo, setRemoverArquivo] = useState(false);

  const leitor = useLeitor<VistoLido>({
    interpretar: (lido) => lerVisto(lido, hojeIso()),
    temDados: vistoTemDados,
    aplicar: ({ entradas: entradasLidas, ...lido }) => {
      // O número do passaporte atual é só sugestão do formulário novo: o que está escrito no visto vale mais.
      const sugestao = !visto && !!lido.passaporte_numero && campos.passaporte_numero === (passaporteNumero ?? '');
      const { valores, preenchidos } = completarVazios(sugestao ? { ...campos, passaporte_numero: '' } : campos, lido as Partial<typeof campos>);
      const poeEntradas = !entradas && !!entradasLidas;
      setCampos(valores);
      if (poeEntradas) setEntradas(entradasLidas);
      setLidos((atual) => new Set([...atual, ...preenchidos, ...(poeEntradas ? ['entradas'] : [])]));
      return preenchidos.length + (poeEntradas ? 1 : 0);
    },
  });
  const conferido = (chave: string) => setLidos((atual) => new Set([...atual].filter((c) => c !== chave)));

  function campo(chave: keyof typeof campos, rotulo: string, tipo: 'text' | 'date' = 'text') {
    return (
      <label className={classeLido(lidos.has(chave))}>
        <RotuloLido lido={lidos.has(chave)}>{rotulo}</RotuloLido>
        <input
          type={tipo}
          value={campos[chave]}
          onChange={(e) => {
            setCampos({ ...campos, [chave]: e.target.value });
            conferido(chave);
          }}
          data-autofocus={chave === 'pais' || undefined}
        />
      </label>
    );
  }

  async function gravar() {
    const texto = (valor: string) => valor.trim() || null;
    try {
      await salvar.mutateAsync({
        anterior: visto ?? undefined,
        dados: {
          pessoa_id: pessoaId,
          pais: campos.pais.trim(),
          tipo: texto(campos.tipo),
          numero: texto(campos.numero),
          numero_controle: texto(campos.numero_controle),
          posto_emissor: texto(campos.posto_emissor),
          entradas: entradas || null,
          passaporte_numero: texto(campos.passaporte_numero),
          emissao: campos.emissao || null,
          validade: campos.validade || null,
          aviso_vencimento: aviso,
          aviso_dias: aviso && Number(avisoDias) > 0 ? Number(avisoDias) : null,
          anotacoes: texto(campos.anotacoes),
        },
        arquivo: arquivos.find((a) => a.guardar)?.arquivo ?? null,
        removerArquivo,
      });
      mostrarToast('Visto salvo.');
      onFechar();
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  async function marcarRemocao() {
    const ok = await confirmar({ titulo: 'Excluir anexo?', mensagem: 'O arquivo do visto será apagado ao salvar. Os campos continuam como estão.', confirmarRotulo: 'Excluir', perigoso: true });
    if (ok) setRemoverArquivo(true);
  }

  const titulo = visto ? 'Editar visto' : 'Novo visto';
  const temArquivo = !!visto?.arquivo_url && !removerArquivo;
  return (
    <ModalBase aberto rotulo={titulo} onFechar={onFechar} classe="modal-edicao" titulo={titulo} alterado={arquivos.length > 0 || leitor.situacao === 'preencheu'} rodape={<BotaoSalvarModal onClick={() => void gravar()} disabled={!campos.pais.trim()} salvando={salvar.isPending} rotulo="Salvar visto" />}>
      <div className="documentos-form-fixo">
        {campo('pais', 'País')}
        {campo('tipo', 'Tipo')}
        {campo('numero', 'Número do visto')}
        {campo('numero_controle', 'Número de controle')}
        {campo('posto_emissor', 'Posto emissor')}
        <label className={classeLido(lidos.has('entradas'))}>
          <RotuloLido lido={lidos.has('entradas')}>Entradas</RotuloLido>
          <select
            value={entradas}
            onChange={(e) => {
              setEntradas(e.target.value as EntradasVisto | '');
              conferido('entradas');
            }}
          >
            <option value="">Selecione…</option>
            {(Object.keys(ROTULO_ENTRADAS) as EntradasVisto[]).map((v) => (
              <option key={v} value={v}>
                {ROTULO_ENTRADAS[v]}
              </option>
            ))}
          </select>
        </label>
        {campo('passaporte_numero', 'Emitido no passaporte')}
        {campo('emissao', 'Emissão', 'date')}
        {campo('validade', 'Validade', 'date')}
        <label className="documentos-checkbox-linha">
          <input type="checkbox" checked={aviso} onChange={(e) => setAviso(e.target.checked)} />
          Avisar antes do vencimento
        </label>
        {aviso && (
          <label>
            Dias antes
            <input type="number" min={1} value={avisoDias} onChange={(e) => setAvisoDias(e.target.value)} />
          </label>
        )}
        <label className={classeLido(lidos.has('anotacoes'))}>
          <RotuloLido lido={lidos.has('anotacoes')}>Anotações</RotuloLido>
          <textarea
            rows={3}
            value={campos.anotacoes}
            onChange={(e) => {
              setCampos({ ...campos, anotacoes: e.target.value });
              conferido('anotacoes');
            }}
          />
        </label>
      </div>
      <div className="documentos-secao">
        <h4>Arquivo</h4>
        {temArquivo && (
          <ul className="lista-documentos">
            <li>
              <span>{visto.nome_arquivo}</span>
              <span className="documentos-anexo-acoes">
                <AcoesArquivo caminho={visto.arquivo_url ?? ''} nomeArquivo={visto.nome_arquivo ?? 'visto'} />
                {podeExcluir && (
                  <button type="button" className="btn-icone btn-icone-perigo" onClick={() => void marcarRemocao()} title="Excluir anexo" aria-label="Excluir anexo do visto">
                    <IconeFuncao funcao="excluir" />
                  </button>
                )}
              </span>
            </li>
          </ul>
        )}
        {/* Um arquivo por visto: escolher outro entra no lugar do anterior. */}
        {(!temArquivo || podeExcluir) && <ArquivosNovos arquivos={arquivos} onChange={(lista) => setArquivos(lista.slice(-1))} criar={arquivoNovo} rotulo={temArquivo ? 'Trocar o arquivo' : 'Adicionar foto ou PDF (opcional)'} umSo />}
        {(arquivos.length > 0 || temArquivo) && (
          <BotaoLerDocumento leitor={leitor} arquivos={arquivos.length > 0 ? arquivos.map((a) => () => Promise.resolve(a.arquivo)) : [() => abrirAnexo(visto?.arquivo_url ?? '')]} />
        )}
      </div>
    </ModalBase>
  );
}

function VistoLinha({ visto, nivel, onEditar }: { visto: Visto; nivel: Nivel; onEditar: () => void }) {
  const { mostrarToast } = useToast();
  const { confirmar } = useDialogos();
  const excluir = useExcluirVisto();
  const [aberto, setAberto] = useState(false);
  const situacao = situacaoDoVisto(visto, hojeIso());
  const titulo = tituloDoVisto(visto);

  async function excluirVisto() {
    const ok = await confirmar({ titulo: `Excluir o visto ${titulo}?`, mensagem: 'O arquivo anexado a ele também é apagado. Essa ação não pode ser desfeita.', confirmarRotulo: 'Excluir', perigoso: true });
    if (!ok) return;
    try {
      await excluir.mutateAsync(visto);
      mostrarToast('Visto excluído.');
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  const campos: [string, string | null][] = [
    ['Número do visto', visto.numero],
    ['Número de controle', visto.numero_controle],
    ['Posto emissor', visto.posto_emissor],
    ['Entradas', visto.entradas && ROTULO_ENTRADAS[visto.entradas]],
    ['Emitido no passaporte', visto.passaporte_numero],
    ['Emissão', visto.emissao && formatarData(visto.emissao)],
    ['Validade', visto.validade && formatarData(visto.validade)],
    ['Anotações', visto.anotacoes],
  ];
  return (
    <li className="vistos-item">
      <button type="button" className="vistos-resumo" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        <span className="campo-copiavel-texto">
          <strong>{titulo}</strong>
          <span className={situacao.vencido ? 'vistos-vencido' : 'conta-detalhe'}>{situacao.texto}</span>
        </span>
        <IconeChevron aberto={aberto} />
      </button>
      {aberto && (
        <div className="vistos-detalhe">
          {campos.map(([rotulo, valor]) => valor && <CampoCopiavel key={rotulo} rotulo={rotulo} valor={valor} />)}
          {visto.arquivo_url && (
            <span className="documentos-anexo-acoes">
              <AcoesArquivo caminho={visto.arquivo_url} nomeArquivo={visto.nome_arquivo ?? 'visto'} />
            </span>
          )}
          {nivel >= NIVEL_CRIAR && (
            <div className="documentos-acoes-documento">
              <button type="button" onClick={onEditar}>
                Editar visto
              </button>
              {nivel >= NIVEL_EXCLUIR && (
                <button type="button" className="btn-icone btn-icone-perigo" onClick={() => void excluirVisto()} disabled={excluir.isPending} title="Excluir visto" aria-label={`Excluir visto ${titulo}`}>
                  <IconeFuncao funcao="excluir" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/** Vistos da pessoa, dentro do passaporte. Ficam com a pessoa: trocar ou excluir o passaporte não apaga nenhum. */
export function VistosPassaporte({ pessoaId, passaporteNumero, nivel }: { pessoaId: string; passaporteNumero: string | null; nivel: Nivel }) {
  const { data, isLoading, isError } = useVistos();
  const [modal, setModal] = useState<{ visto: Visto | null } | null>(null);
  const vistos = (data ?? []).filter((v) => v.pessoa_id === pessoaId);
  return (
    <div className="documentos-secao">
      <h4>Vistos</h4>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar os vistos.</p>
      ) : vistos.length === 0 ? (
        <p className="hierarquia-vazio">Nenhum visto ainda.</p>
      ) : (
        <ul className="vistos-lista">
          {vistos.map((v) => (
            <VistoLinha key={v.id} visto={v} nivel={nivel} onEditar={() => setModal({ visto: v })} />
          ))}
        </ul>
      )}
      {nivel >= NIVEL_CRIAR && (
        <button type="button" onClick={() => setModal({ visto: null })}>
          + Visto
        </button>
      )}
      {modal && <VistoModal visto={modal.visto} pessoaId={pessoaId} passaporteNumero={passaporteNumero} podeExcluir={nivel >= NIVEL_EXCLUIR} onFechar={() => setModal(null)} />}
    </div>
  );
}
