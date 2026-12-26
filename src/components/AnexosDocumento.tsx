import { BUCKET_CONFIDENCIAL, useAdicionarAnexoDocumento, useDocumentoAnexos, useRemoverAnexoDocumento } from '../hooks/useDocumentos';
import type { Leitor } from '../hooks/useLeitor';
import { mensagemDeErro } from '../lib/erros';
import { obterBlobDoArquivo } from '../lib/offline/abrirArquivo';
import type { DocumentoAnexo } from '../types';
import { ArquivoLink, BotaoBaixarArquivo } from './ArquivoLink';
import { useDialogos } from './Dialogo';
import { IconeFuncao } from './IconeUso';
import { arquivoNovo, ArquivosNovos, BotaoLerDocumento, nomeDoArquivo, type ArquivoNovo } from './LeitorDocumento';
import { useToast } from './Toast';

const EXPIRACAO_URL_SEGUNDOS = 60;

/** Conteúdo de um anexo já guardado, para o leitor. Usa a cópia do aparelho quando existe. */
export const abrirAnexo = (caminho: string) => obterBlobDoArquivo(BUCKET_CONFIDENCIAL, caminho, EXPIRACAO_URL_SEGUNDOS);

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

/** Guarda os arquivos escolhidos, um por um, depois que o documento existe. O que já subiu sai da lista: salvar de novo não repete. */
export function useGuardarAnexos(documentoId: string) {
  const adicionar = useAdicionarAnexoDocumento(documentoId);
  return async (novos: ArquivoNovo[], onChange: (novos: ArquivoNovo[]) => void) => {
    let restantes = novos;
    for (const anexo of novos) {
      if (anexo.guardar) await adicionar.mutateAsync({ arquivo: anexo.arquivo, nome: nomeDoArquivo(anexo) });
      restantes = restantes.filter((a) => a.chave !== anexo.chave);
      onChange(restantes);
    }
  };
}

/** Arquivos no formulário do documento: os guardados (excluir vale na hora) e os novos, que só sobem ao salvar. */
export function EditorAnexosDocumento({
  documentoId,
  podeExcluir = true,
  novos,
  onNovosChange,
  leitor,
}: {
  /** Ausente = documento que ainda não foi criado. */
  documentoId?: string;
  podeExcluir?: boolean;
  novos: ArquivoNovo[];
  onNovosChange: (novos: ArquivoNovo[]) => void;
  /** Com leitor, aparece "Ler documento". */
  leitor?: Leitor;
}) {
  const { data, isLoading, isError } = useDocumentoAnexos(documentoId ?? '');
  const remover = useRemoverAnexoDocumento(documentoId ?? '');
  const { confirmar } = useDialogos();
  const { mostrarToast } = useToast();
  const guardados = data ?? [];

  async function excluir(anexo: DocumentoAnexo) {
    const ok = await confirmar({ titulo: 'Excluir anexo?', mensagem: `O arquivo "${anexo.nome}" será apagado agora. Os campos do documento continuam como estão.`, confirmarRotulo: 'Excluir', perigoso: true });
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
      ) : guardados.length > 0 ? (
        <ul className="lista-documentos">
          {guardados.map((anexo) => (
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
        </ul>
      ) : (
        novos.length === 0 && <p className="hierarquia-vazio">Nenhum anexo ainda.</p>
      )}
      <ArquivosNovos arquivos={novos} onChange={onNovosChange} criar={arquivoNovo} />
      {leitor && (novos.length > 0 || guardados.length > 0) && (
        <BotaoLerDocumento leitor={leitor} arquivos={novos.length > 0 ? novos.map((a) => () => Promise.resolve(a.arquivo)) : guardados.map((a) => () => abrirAnexo(a.arquivo_url))} />
      )}
    </div>
  );
}
