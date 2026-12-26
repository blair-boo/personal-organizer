import { useRef, type ReactNode } from 'react';
import type { Leitor, SituacaoLeitor } from '../hooks/useLeitor';
import { IconeFuncao } from './IconeUso';

/** Arquivo escolhido que ainda não subiu: sobe só ao salvar, e só se "Guardar no app" estiver marcado. */
export interface ArquivoNovo {
  chave: string;
  nome: string;
  arquivo: File;
  guardar: boolean;
}

const nomeSemExtensao = (arquivo: File) => arquivo.name.replace(/\.[^.]+$/, '');

export function arquivoNovo(arquivo: File): ArquivoNovo {
  return { chave: crypto.randomUUID(), nome: nomeSemExtensao(arquivo), arquivo, guardar: true };
}

/** Nome com que o arquivo é guardado: o escrito ou, se ficou em branco, o do próprio arquivo. */
export const nomeDoArquivo = (a: ArquivoNovo) => a.nome.trim() || nomeSemExtensao(a.arquivo) || 'Arquivo';

const MENSAGEM: Partial<Record<SituacaoLeitor, string>> = {
  preencheu: 'Confira os campos destacados antes de salvar.',
  nada_novo: 'Li o arquivo, mas não havia nada para completar: o que já está preenchido não é trocado.',
  falhou: 'Não consegui ler este arquivo. Tente uma foto de frente, com boa luz e sem reflexo, ou preencha à mão. Com a caixa marcada, o arquivo fica guardado.',
  sem_leitor: 'Não consegui baixar o leitor de fotos. Ele fica no aparelho depois da primeira leitura. Confira a internet e tente de novo, ou preencha à mão.',
};

/** "Ler documento", o andamento e o resultado da leitura. */
export function BotaoLerDocumento({ leitor, arquivos, disabled = false }: { leitor: Leitor; arquivos: (() => Promise<Blob>)[]; disabled?: boolean }) {
  const { situacao, etapa, ler } = leitor;
  const lendo = situacao === 'lendo';
  const falhou = situacao === 'falhou' || situacao === 'sem_leitor';
  return (
    <div className="leitor">
      <button type="button" onClick={() => void ler(arquivos)} disabled={disabled || lendo || arquivos.length === 0}>
        {lendo ? 'Lendo…' : falhou ? 'Tentar de novo' : 'Ler documento'}
      </button>
      {lendo && (
        <p className="leitor-aviso" role="status">
          {etapa}
        </p>
      )}
      {MENSAGEM[situacao] && (
        <p className={falhou ? 'leitor-aviso leitor-aviso-falha' : 'leitor-aviso'} role={falhou ? 'alert' : 'status'}>
          {MENSAGEM[situacao]}
        </p>
      )}
    </div>
  );
}

/** Arquivos escolhidos, cada um com a caixa "Guardar no app", e o campo para escolher mais. */
export function ArquivosNovos<A extends ArquivoNovo>({
  arquivos,
  onChange,
  criar,
  campos,
  rotulo = 'Adicionar foto ou PDF',
  umSo = false,
}: {
  arquivos: A[];
  onChange: (arquivos: A[]) => void;
  criar: (arquivo: File) => A;
  /** Campos de cada arquivo; sem isto, só o nome. */
  campos?: (arquivo: A, mudar: (mudancas: Partial<A>) => void) => ReactNode;
  rotulo?: string;
  /** Só um arquivo por vez. */
  umSo?: boolean;
}) {
  const campoArquivo = useRef<HTMLInputElement>(null);
  const mudar = (chave: string) => (mudancas: Partial<A>) => onChange(arquivos.map((a) => (a.chave === chave ? { ...a, ...mudancas } : a)));

  function escolher(escolhidos: FileList | null) {
    if (escolhidos?.length) onChange([...arquivos, ...Array.from(escolhidos, criar)]);
    if (campoArquivo.current) campoArquivo.current.value = '';
  }

  return (
    <>
      {arquivos.length > 0 && (
        <ul className="arquivos-novos">
          {arquivos.map((a) => (
            <li key={a.chave}>
              <div className="arquivos-novos-linha">
                {campos?.(a, mudar(a.chave)) ?? (
                  <input type="text" aria-label="Nome do arquivo" placeholder="Nome do arquivo" value={a.nome} onChange={(e) => mudar(a.chave)({ nome: e.target.value } as Partial<A>)} />
                )}
                <button type="button" className="btn-icone btn-icone-perigo" onClick={() => onChange(arquivos.filter((x) => x.chave !== a.chave))} title="Tirar arquivo" aria-label={`Tirar arquivo ${nomeDoArquivo(a)}`}>
                  <IconeFuncao funcao="excluir" />
                </button>
              </div>
              <label className="documentos-checkbox-linha">
                <input type="checkbox" checked={a.guardar} onChange={(e) => mudar(a.chave)({ guardar: e.target.checked } as Partial<A>)} />
                Guardar no app
              </label>
              {!a.guardar && <p className="leitor-aviso">Só para ler: o arquivo não é enviado nem salvo.</p>}
            </li>
          ))}
        </ul>
      )}
      <label className="arquivos-novos-escolher">
        {rotulo}
        <input ref={campoArquivo} type="file" multiple={!umSo} accept="application/pdf,image/*" onChange={(e) => escolher(e.target.files)} />
      </label>
    </>
  );
}

/** Rótulo de campo com a etiqueta "lido do arquivo" quando foi o leitor que preencheu. */
export function RotuloLido({ lido, children }: { lido: boolean; children: ReactNode }) {
  return (
    <span className="campo-lido-rotulo">
      {children}
      {lido && <span className="campo-lido-etiqueta">lido do arquivo</span>}
    </span>
  );
}

export const classeLido = (lido: boolean) => (lido ? 'campo-lido' : undefined);
