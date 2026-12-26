import { copiarConteudo } from '../lib/clipboard';
import { IconeFuncao } from './IconeUso';
import { useToast } from './Toast';

/** Mostrado quando o convite por e-mail não pôde ser enviado: o link de acesso, para mandar por outro meio. */
export function LinkDeAcesso({ link, motivo }: { link: string; motivo?: string }) {
  const { mostrarToast } = useToast();
  return (
    <div className="usuarios-link-convite">
      <p role="status">
        O login foi criado, mas o e-mail não pôde ser enviado{motivo ? ` (${motivo})` : ''}. Copie o link e envie para a pessoa.
      </p>
      <div className="usuarios-link-linha">
        <input type="text" readOnly value={link} aria-label="Link de acesso" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn-icone" onClick={() => void copiarConteudo(link, mostrarToast, 'Link de acesso')} title="Copiar link" aria-label="Copiar link de acesso">
          <IconeFuncao funcao="copiar" />
        </button>
      </div>
    </div>
  );
}
