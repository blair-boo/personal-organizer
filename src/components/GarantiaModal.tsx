import { useState } from 'react';
import { useLeitor } from '../hooks/useLeitor';
import { BUCKET_ITENS } from '../hooks/useItensGarantias';
import { fimPeloPrazo, inicioSugerido, problemaDaGarantia, ROTULO_ORIGEM, type DadosGarantia } from '../lib/garantias';
import { garantiaTemDados, lerGarantia, type GarantiaLida } from '../lib/leitorGarantia';
import { completarVazios } from '../lib/leitorValidacao';
import { obterBlobDoArquivo } from '../lib/offline/abrirArquivo';
import type { ItemGarantia, OrigemGarantia } from '../types';
import { ArquivoLink } from './ArquivoLink';
import { useDialogos } from './Dialogo';
import { IconeFuncao } from './IconeUso';
import { arquivoNovo, ArquivosNovos, BotaoLerDocumento, classeLido, RotuloLido, type ArquivoNovo } from './LeitorDocumento';
import { BotaoSalvarModal, ModalBase } from './ModalBase';
import { Pilulas } from './Pilulas';
import { useToast } from './Toast';

/** Garantia dentro do formulário do item: só vai para o banco quando o item é salvo. */
export interface GarantiaRascunho {
  id: string;
  dados: DadosGarantia;
  /** Como está no banco; ausente = nova. */
  anterior?: ItemGarantia;
  arquivo: ArquivoNovo | null;
  removerArquivo: boolean;
  mudou: boolean;
}

type Campo = 'cobre' | 'prazo' | 'inicio' | 'fim' | 'empresa' | 'numero' | 'valor';
type Campos = Record<Campo, string>;

const ORIGENS: OrigemGarantia[] = ['nota', 'documento', 'estendida'];
const ROTULO_EMPRESA: Record<OrigemGarantia, string> = { nota: 'Loja', documento: 'Fabricante ou loja', estendida: 'Seguradora ou loja' };
const ROTULO_NUMERO: Record<OrigemGarantia, string> = { nota: 'Número', documento: 'Número do certificado', estendida: 'Número da apólice' };

const numeroOuNulo = (texto: string) => (Number(texto) > 0 ? Number(texto) : null);

function camposIniciais(rascunho: GarantiaRascunho | null, origem: OrigemGarantia, inicio: string | null): Campos {
  const d = rascunho?.dados;
  return {
    cobre: d ? (d.cobre ?? '') : origem === 'estendida' ? '' : 'Produto',
    prazo: String(d?.prazo_meses ?? ''),
    inicio: (d ? d.inicio : inicio) ?? '',
    fim: d?.fim ?? '',
    empresa: d?.empresa ?? '',
    numero: d?.numero ?? '',
    valor: String(d?.valor_pago ?? ''),
  };
}

function camposLidos(g: GarantiaLida): Partial<Campos> {
  return { prazo: String(g.prazo_meses ?? ''), inicio: g.inicio ?? '', fim: g.fim ?? '', empresa: g.empresa ?? '', numero: g.numero ?? '', valor: String(g.valor_pago ?? '') };
}

export function GarantiaModal({
  rascunho,
  dataCompra,
  outras,
  onConfirmar,
  onFechar,
}: {
  rascunho: GarantiaRascunho | null;
  dataCompra: string | null;
  /** Fim das outras garantias do item: a estendida começa quando a anterior acaba. */
  outras: { fim: string }[];
  onConfirmar: (garantia: GarantiaRascunho) => void;
  onFechar: () => void;
}) {
  const { mostrarToast } = useToast();
  const { confirmar } = useDialogos();
  const [origem, setOrigem] = useState<OrigemGarantia>(rascunho?.dados.origem ?? 'nota');
  const [campos, setCampos] = useState(() => camposIniciais(rascunho, origem, inicioSugerido(origem, dataCompra, outras)));
  // O que ela escreveu (ou já estava salvo) não muda sozinho; o resto é sugestão e pode ser trocado pela leitura.
  const [escritos, setEscritos] = useState<Set<Campo>>(() => new Set(rascunho ? (Object.keys(campos) as Campo[]).filter((c) => campos[c]) : []));
  const [lidos, setLidos] = useState<Set<Campo>>(new Set());
  const [arquivos, setArquivos] = useState<ArquivoNovo[]>(rascunho?.arquivo ? [rascunho.arquivo] : []);
  const [removerArquivo, setRemoverArquivo] = useState(rascunho?.removerArquivo ?? false);

  const salvo = rascunho?.anterior?.arquivo_url && !removerArquivo ? { caminho: rascunho.anterior.arquivo_url, nome: rascunho.anterior.nome_arquivo ?? 'Arquivo' } : null;

  /** Prazo e início calculam o fim, enquanto o fim não for escrito nem lido. */
  function comFimCalculado(novos: Campos, fixos: Set<Campo>): Campos {
    const calculado = fixos.has('fim') ? null : fimPeloPrazo(novos.inicio || null, numeroOuNulo(novos.prazo));
    return calculado ? { ...novos, fim: calculado } : novos;
  }

  function escrever(campo: Campo, valor: string) {
    const novosEscritos = new Set(escritos).add(campo);
    if (!valor) novosEscritos.delete(campo);
    const novosLidos = new Set(lidos);
    novosLidos.delete(campo);
    setEscritos(novosEscritos);
    setLidos(novosLidos);
    setCampos(comFimCalculado({ ...campos, [campo]: valor }, new Set([...novosEscritos, ...novosLidos])));
  }

  function trocarOrigem(nova: OrigemGarantia) {
    setOrigem(nova);
    if (!escritos.has('inicio') && !lidos.has('inicio')) setCampos(comFimCalculado({ ...campos, inicio: inicioSugerido(nova, dataCompra, outras) ?? '' }, new Set([...escritos, ...lidos])));
  }

  const leitor = useLeitor<GarantiaLida>({
    interpretar: lerGarantia,
    temDados: garantiaTemDados,
    aplicar: (garantia) => {
      const semSugestoes = Object.fromEntries((Object.keys(campos) as Campo[]).map((c) => [c, escritos.has(c) || lidos.has(c) ? campos[c] : ''])) as Campos;
      const { valores, preenchidos } = completarVazios(semSugestoes, camposLidos(garantia));
      const novosLidos = new Set([...lidos, ...preenchidos]);
      const juntos = Object.fromEntries((Object.keys(campos) as Campo[]).map((c) => [c, valores[c] || campos[c]])) as Campos;
      setLidos(novosLidos);
      setCampos(comFimCalculado(juntos, new Set([...escritos, ...novosLidos])));
      return preenchidos.length;
    },
  });

  async function tirarArquivo() {
    if (await confirmar({ titulo: 'Excluir o arquivo da garantia?', mensagem: 'Ele será apagado quando o item for salvo. Os campos continuam como estão.', confirmarRotulo: 'Excluir', perigoso: true })) setRemoverArquivo(true);
  }

  function concluir() {
    const inicio = campos.inicio || null;
    const problema = problemaDaGarantia(inicio, campos.fim || null);
    if (problema) {
      mostrarToast(problema, 'erro');
      return;
    }
    const comDocumento = origem !== 'nota';
    onConfirmar({
      id: rascunho?.id ?? crypto.randomUUID(),
      anterior: rascunho?.anterior,
      dados: {
        origem,
        cobre: campos.cobre.trim() || null,
        prazo_meses: origem === 'estendida' ? null : numeroOuNulo(campos.prazo),
        inicio,
        fim: campos.fim,
        empresa: comDocumento ? campos.empresa.trim() || null : null,
        numero: comDocumento ? campos.numero.trim() || null : null,
        valor_pago: origem === 'estendida' ? numeroOuNulo(campos.valor) : null,
      },
      arquivo: comDocumento ? (arquivos[0] ?? null) : null,
      removerArquivo: removerArquivo || (!comDocumento && !!rascunho?.anterior?.arquivo_url),
      mudou: true,
    });
  }

  function campo(chave: Campo, rotulo: string, props: { type?: 'text' | 'date' | 'number'; step?: string; min?: number } = {}) {
    return (
      <label className={classeLido(lidos.has(chave))}>
        <RotuloLido lido={lidos.has(chave)}>{rotulo}</RotuloLido>
        <input type={props.type ?? 'text'} step={props.step} min={props.min} value={campos[chave]} onChange={(e) => escrever(chave, e.target.value)} />
      </label>
    );
  }

  const titulo = rascunho ? 'Editar garantia' : 'Nova garantia';
  return (
    <ModalBase aberto rotulo={titulo} titulo={titulo} classe="modal-edicao" onFechar={onFechar} alterado={lidos.size > 0} rodape={<BotaoSalvarModal onClick={concluir} funcao="confirmar" rotulo="Pronto" disabled={leitor.situacao === 'lendo'} />}>
      <Pilulas rotulo="De onde vem" opcoes={ORIGENS.map((o) => ({ valor: o, rotulo: ROTULO_ORIGEM[o] }))} selecionadas={[origem]} onTocar={trocarOrigem} />
      {origem !== 'nota' && (
        <div className="documentos-secao">
          <h4>{origem === 'estendida' ? 'Arquivo (opcional)' : 'Documento de garantia'}</h4>
          {salvo && (
            <ul className="lista-documentos">
              <li>
                <ArquivoLink bucket={BUCKET_ITENS} caminho={salvo.caminho}>
                  {salvo.nome}
                </ArquivoLink>
                <button type="button" className="btn-icone btn-icone-perigo" onClick={() => void tirarArquivo()} title="Excluir arquivo" aria-label="Excluir arquivo da garantia">
                  <IconeFuncao funcao="excluir" />
                </button>
              </li>
            </ul>
          )}
          <ArquivosNovos arquivos={arquivos} onChange={(novos) => setArquivos(novos.slice(-1))} criar={arquivoNovo} rotulo={salvo || arquivos.length > 0 ? 'Trocar o arquivo' : undefined} />
          {(arquivos.length > 0 || salvo) && (
            <BotaoLerDocumento leitor={leitor} arquivos={arquivos.length > 0 ? arquivos.map((a) => () => Promise.resolve(a.arquivo)) : salvo ? [() => obterBlobDoArquivo(BUCKET_ITENS, salvo.caminho)] : []} />
          )}
        </div>
      )}
      <div className="documentos-form-fixo">
        {origem !== 'nota' && campo('empresa', ROTULO_EMPRESA[origem])}
        {origem !== 'nota' && campo('numero', ROTULO_NUMERO[origem])}
        {origem !== 'estendida' && campo('prazo', 'Prazo em meses', { type: 'number', min: 1 })}
        {campo('inicio', 'Começa em', { type: 'date' })}
        {campo('fim', 'Vale até', { type: 'date' })}
        {origem === 'estendida' && campo('valor', 'Valor pago', { type: 'number', step: '0.01', min: 0 })}
        {campo('cobre', 'O que cobre')}
      </div>
    </ModalBase>
  );
}
