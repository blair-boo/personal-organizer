import { useEffect, useRef, useState } from 'react';
import { ERRO_LEITOR_NAO_BAIXADO, type ArquivoLido } from '../lib/leitorTexto';

interface OpcoesLeitor<T> {
  interpretar: (lido: ArquivoLido) => T;
  temDados: (resultado: T) => boolean;
  /** Preenche o formulário e devolve quantos campos entraram (o que já estava preenchido não muda). */
  aplicar: (resultado: T) => number;
}

export type SituacaoLeitor = 'parado' | 'lendo' | 'preencheu' | 'nada_novo' | 'falhou' | 'sem_leitor';

export interface Leitor {
  situacao: SituacaoLeitor;
  /** O que está acontecendo agora ("Lendo a imagem…"). */
  etapa: string;
  /** Lê os arquivos, um depois do outro (frente e verso, por exemplo). */
  ler: (arquivos: (() => Promise<Blob>)[]) => Promise<void>;
}

/** Leitura de documento no próprio aparelho, para um formulário. Nada é lido sem um toque nem sai do aparelho. */
export function useLeitor<T>(opcoes: OpcoesLeitor<T>): Leitor {
  const [situacao, setSituacao] = useState<SituacaoLeitor>('parado');
  const [etapa, setEtapa] = useState('');
  // A leitura demora: ao terminar, vale o que está no formulário agora, não o que estava quando ela começou.
  const atuais = useRef(opcoes);
  const montado = useRef(true);
  useEffect(() => {
    atuais.current = opcoes;
  });
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  async function ler(arquivos: (() => Promise<Blob>)[]) {
    if (situacao === 'lendo' || arquivos.length === 0) return;
    setSituacao('lendo');
    let lidos = 0;
    let preenchidos = 0;
    let semLeitor = false;
    for (const abrir of arquivos) {
      setEtapa('Abrindo o arquivo…');
      try {
        const { lerArquivoCom } = await import('../lib/leitorArquivo');
        const resultado = await lerArquivoCom(await abrir(), (lido) => atuais.current.interpretar(lido), (r) => atuais.current.temDados(r), (texto) => montado.current && setEtapa(texto));
        if (!montado.current) return;
        if (resultado === null) continue;
        lidos++;
        preenchidos += atuais.current.aplicar(resultado);
      } catch (erro) {
        // Um arquivo ruim (com senha, cortado) não impede os outros; quem lê vê a mensagem de falha.
        if (erro instanceof Error && erro.name === ERRO_LEITOR_NAO_BAIXADO) semLeitor = true;
        console.warn('Leitura de documento falhou:', erro);
      }
    }
    if (!montado.current) return;
    setEtapa('');
    setSituacao(preenchidos > 0 ? 'preencheu' : lidos > 0 ? 'nada_novo' : semLeitor ? 'sem_leitor' : 'falhou');
  }

  return { situacao, etapa, ler };
}
