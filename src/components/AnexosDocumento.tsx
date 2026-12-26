import { useRef, useState } from 'react';
import { BUCKET_CONFIDENCIAL, useAdicionarAnexoDocumento, useDocumentoAnexos, useRemoverAnexoDocumento } from '../hooks/useDocumentos';
import { mensagemDeErro } from '../lib/erros';
import type { DocumentoAnexo } from '../types';
import { ArquivoLink, BotaoBaixarArquivo } from './ArquivoLink';
import { useDialogos } from './Dialogo';
import { IconeFuncao } from './IconeUso';
import { useToast } from './Toast';

const EXPIRACAO_URL_SEGUNDOS = 60;

/** Abrir e baixar um arquivo do bucket confidencial. */
export function AcoesArquivo({ caminho, nomeArquivo }: { caminho: string; nomeArquivo: string }) {
  return (
    <>
      <ArquivoLink bucket={BUCKET_CONFIDENCIAL} caminho={caminho} expiraEmSegundos={EXPIRACAO_URL_SEGUNDOS}>
        Visualizar
      </ArquivoLink>
      <BotaoBaixarArquivo bucket={BUCKET_CONFIDENCIAL} caminho={caminho} nomeArquivo={nomeArquivo} expiraEmSegundos={EXPIRACAO_URL_SEGUNDOS} />
    </>
  );
}

/** Nome + arquivo, com o botão de anexar. O nome já vem do arquivo escolhido e pode ser trocado. */
function FormularioAnexo({ onAnexar }: { onAnexar: (arquivo: File, nome: string) => Promise<void> }) {
  const campoArquivo = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [nome, setNome] = useState('');
  const [enviando, setEnviando] = useState(false);

  function escolher(escolhido: File | null) {
    setArquivo(escolhido);
    if (escolhido && !nome.trim()) setNome(escolhido.name.replace(/\.[^.]+$/, ''));
  }

  async function anexar() {
    if (!arquivo || !nome.trim()) return;
    setEnviando(true);
    try {
      await onAnexar(arquivo, nome.trim());
      setArquivo(null);
      setNome('');
      if (campoArquivo.current) campoArquivo.current.value = '';
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="upload-form">
      <input ref={campoArquivo} type="file" onChange={(e) => escolher(e.target.files?.[0] ?? null)} accept="application/pdf,image/*" aria-label="Foto ou PDF para anexar" />
      {arquivo && (
        <>
          <input type="text" placeholder="Nome do arquivo" aria-label="Nome do arquivo" value={nome} onChange={(e) => setNome(e.target.value)} />
          <button type="button" onClick={() => void anexar()} disabled={!nome.trim() || enviando}>
            {enviando ? 'Enviando…' : 'Anexar'}
          </button>
        </>
      )}
    </div>
  );
}

/** Arquivos de um documento salvo, só para abrir e baixar. */
export function ArquivosDocumento({ documentoId }: { documentoId: string }) {
  const { data: anexos, isLoading, isError } = useDocumentoAnexos(documentoId);
  return (
    <div className="documentos-secao">
      <h4>Arquivos</h4>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar os arquivos.</p>
      ) : (
        <ul className="lista-documentos">
          {(anexos ?? []).map((anexo) => (
            <li key={anexo.id}>
              <span>{anexo.nome}</span>
              <span className="documentos-anexo-acoes">
                <AcoesArquivo caminho={anexo.arquivo_url} nomeArquivo={anexo.nome_arquivo} />
              </span>
            </li>
          ))}
          {(anexos ?? []).length === 0 && <li className="hierarquia-vazio">Nenhum anexo ainda.</li>}
        </ul>
      )}
    </div>
  );
}

/** Arquivos de um documento salvo, dentro da edição: anexar e excluir valem na hora, sem mexer nos campos. */
export function EditorAnexosDocumento({ documentoId, podeExcluir }: { documentoId: string; podeExcluir: boolean }) {
  const { data: anexos, isLoading, isError } = useDocumentoAnexos(documentoId);
  const adicionar = useAdicionarAnexoDocumento(documentoId);
  const remover = useRemoverAnexoDocumento(documentoId);
  const { confirmar } = useDialogos();
  const { mostrarToast } = useToast();

  async function anexar(arquivo: File, nome: string) {
    try {
      await adicionar.mutateAsync({ arquivo, nome });
      mostrarToast('Anexo adicionado.');
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  async function excluir(anexo: DocumentoAnexo) {
    const ok = await confirmar({ titulo: 'Excluir anexo?', mensagem: `O arquivo "${anexo.nome}" será apagado. Os campos do documento continuam como estão.`, confirmarRotulo: 'Excluir', perigoso: true });
    if (!ok) return;
    try {
      await remover.mutateAsync(anexo);
      mostrarToast('Anexo excluído.');
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <div className="documentos-secao">
      <h4>Arquivos</h4>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar os arquivos.</p>
      ) : (
        <ul className="lista-documentos">
          {(anexos ?? []).map((anexo) => (
            <li key={anexo.id}>
              <span>{anexo.nome}</span>
              <span className="documentos-anexo-acoes">
                <AcoesArquivo caminho={anexo.arquivo_url} nomeArquivo={anexo.nome_arquivo} />
                {podeExcluir && (
                  <button type="button" className="btn-icone btn-icone-perigo" onClick={() => void excluir(anexo)} disabled={remover.isPending} title="Excluir anexo" aria-label={`Excluir anexo ${anexo.nome}`}>
                    <IconeFuncao funcao="excluir" />
                  </button>
                )}
              </span>
            </li>
          ))}
          {(anexos ?? []).length === 0 && <li className="hierarquia-vazio">Nenhum anexo ainda.</li>}
        </ul>
      )}
      <FormularioAnexo onAnexar={anexar} />
    </div>
  );
}

export interface AnexoNovo {
  chave: string;
  nome: string;
  arquivo: File;
}

/** Arquivos de um documento que ainda não foi salvo: ficam aqui e sobem junto com ele. */
export function AnexosDocumentoNovo({ anexos, onChange }: { anexos: AnexoNovo[]; onChange: (anexos: AnexoNovo[]) => void }) {
  return (
    <div className="documentos-secao">
      <h4>Arquivos</h4>
      <ul className="lista-documentos">
        {anexos.map((anexo) => (
          <li key={anexo.chave}>
            <span>{anexo.nome}</span>
            <button type="button" className="btn-icone btn-icone-perigo" onClick={() => onChange(anexos.filter((a) => a.chave !== anexo.chave))} title="Remover anexo" aria-label={`Remover anexo ${anexo.nome}`}>
              <IconeFuncao funcao="excluir" />
            </button>
          </li>
        ))}
        {anexos.length === 0 && <li className="hierarquia-vazio">Nenhum anexo ainda.</li>}
      </ul>
      <FormularioAnexo onAnexar={async (arquivo, nome) => onChange([...anexos, { chave: crypto.randomUUID(), nome, arquivo }])} />
    </div>
  );
}
