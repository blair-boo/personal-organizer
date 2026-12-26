import { useState } from 'react';
import { useCriarPessoaDocumentos } from '../hooks/useDocumentos';
import { useConvidarUsuario, useEhAdmin, usePerfis, useVincularPessoa, type ResultadoConvite } from '../hooks/useUsuarios';
import { DOCUMENTOS_PADRAO, modeloPorChave, sugeridosParaPapel } from '../lib/documentosPadrao';
import { mensagemDeErro } from '../lib/erros';
import { PAPEIS_FAMILIA } from '../lib/pessoasVisiveis';
import { emailValido } from '../lib/usuarios';
import type { Documento, PapelFamilia, PessoaDocumentos } from '../types';
import { LinkDeAcesso } from './LinkDeAcesso';
import { ListaDocumentosPadrao } from './ListaDocumentosPadrao';
import { ModalBase } from './ModalBase';
import { Pilulas } from './Pilulas';
import { useToast } from './Toast';

const CONVIDAR = 'convidar';

/**
 * Nova pessoa da família: nome, papel e se usa o app; depois os documentos padrão, já marcados conforme o papel.
 * `onCriada` recebe os documentos para preencher em seguida (vazio quando ficou para depois).
 */
export function AdicionarPessoaModal({ pessoas, onCriada, onFechar }: { pessoas: PessoaDocumentos[]; onCriada: (pessoa: PessoaDocumentos, documentos: Documento[]) => void; onFechar: () => void }) {
  const { mostrarToast } = useToast();
  const souAdmin = useEhAdmin();
  const { data: perfis = [], refetch: buscarPerfis } = usePerfis();
  const criar = useCriarPessoaDocumentos();
  const convidar = useConvidarUsuario();
  const vincular = useVincularPessoa();

  const [passo, setPasso] = useState<1 | 2>(1);
  const [nome, setNome] = useState('');
  const [papel, setPapel] = useState<PapelFamilia | null>(null);
  const [usaApp, setUsaApp] = useState(false);
  const [login, setLogin] = useState(CONVIDAR);
  const [email, setEmail] = useState('');
  const [modelos, setModelos] = useState<string[]>(() => sugeridosParaPapel(null));
  const [emComumCom, setEmComumCom] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [semEmail, setSemEmail] = useState<{ convite: ResultadoConvite; pessoa: PessoaDocumentos } | null>(null);

  const donoDoLogin = (usuarioId: string) => pessoas.find((p) => p.usuario_id === usuarioId)?.nome;
  const temLigado = perfis.some((p) => donoDoLogin(p.usuario_id));
  const loginInvalido = usaApp && login === CONVIDAR && !emailValido(email);
  const temEmComum = modelos.some((m) => modeloPorChave(m).emComum);
  const primeiroNome = nome.trim();

  function escolherPapel(novo: PapelFamilia | null) {
    setPapel(novo);
    setModelos(sugeridosParaPapel(novo));
  }

  /** Liga o login depois de criar: os documentos passam a ser só da pessoa. Devolve o convite que não saiu por e-mail. */
  async function ligarLogin(pessoa: PessoaDocumentos): Promise<ResultadoConvite | null> {
    let usuarioId = login;
    let convite: ResultadoConvite | null = null;
    if (login === CONVIDAR) {
      convite = await convidar.mutateAsync(email.trim());
      const { data } = await buscarPerfis();
      const convidado = data?.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
      if (!convidado) throw new Error('O convite foi criado, mas o login ainda não apareceu. Vincule a pessoa em Settings > Usuários.');
      usuarioId = convidado.usuario_id;
    }
    await vincular.mutateAsync({ usuarioId, pessoaId: pessoa.id });
    return convite && !convite.enviado && convite.link ? convite : null;
  }

  async function salvar(escolhidos: string[], preencherAgora: boolean) {
    setSalvando(true);
    try {
      const { pessoa, documentos, resultado } = await criar.mutateAsync({ nome: primeiroNome, papel, modelos: escolhidos, emComumCom });
      mostrarToast(resultado === 'enfileirada' ? `${pessoa.nome} entrou na família. Será enviado quando houver internet.` : `${pessoa.nome} entrou na família.`);
      if (!usaApp) {
        onCriada(pessoa, preencherAgora ? documentos : []);
        return;
      }
      try {
        const convite = await ligarLogin(pessoa);
        if (convite) {
          setSemEmail({ convite, pessoa });
          return;
        }
      } catch (err) {
        mostrarToast(`${pessoa.nome} foi criada sem login. ${mensagemDeErro(err)}`, 'erro');
      }
      onCriada(pessoa, []);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    } finally {
      setSalvando(false);
    }
  }

  if (semEmail) {
    const concluir = () => onCriada(semEmail.pessoa, []);
    return (
      <ModalBase aberto rotulo="Link de acesso" onFechar={concluir} classe="modal-edicao" titulo="Link de acesso" perguntarAoDescartar={false}>
        <LinkDeAcesso link={semEmail.convite.link ?? ''} motivo={semEmail.convite.motivo} />
      </ModalBase>
    );
  }

  if (passo === 1) {
    return (
      <ModalBase
        key="pessoa"
        aberto
        rotulo="Nova pessoa"
        onFechar={onFechar}
        classe="modal-edicao"
        titulo="Nova pessoa"
        rodape={
          <button type="button" onClick={() => setPasso(2)} disabled={!primeiroNome || loginInvalido}>
            Continuar
          </button>
        }
      >
        <label>
          Nome
          <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} data-autofocus />
        </label>
        <Pilulas rotulo="Papel na família" opcoes={PAPEIS_FAMILIA} selecionadas={[papel]} onTocar={escolherPapel} />
        <Pilulas
          rotulo="Usa o app?"
          opcoes={[
            { valor: 'nao', rotulo: 'Não' },
            { valor: 'sim', rotulo: 'Sim, convidar ou vincular', desativada: !souAdmin },
          ]}
          selecionadas={[usaApp ? 'sim' : 'nao']}
          onTocar={(valor) => setUsaApp(valor === 'sim')}
        />
        {!souAdmin && <p className="conta-detalhe">Só o admin convida ou vincula um login.</p>}
        {usaApp && (
          <>
            <label>
              Login
              <select value={login} onChange={(e) => setLogin(e.target.value)}>
                <option value={CONVIDAR}>Convidar por e-mail</option>
                {perfis.map((p) => {
                  const dono = donoDoLogin(p.usuario_id);
                  return (
                    <option key={p.usuario_id} value={p.usuario_id} disabled={!!dono}>
                      {dono ? `${p.email} (já é de ${dono})` : p.email}
                    </option>
                  );
                })}
              </select>
            </label>
            {temLigado && <p className="conta-detalhe">Login desativado já é de alguém. Para usar em outra pessoa, tire o vínculo em Settings &gt; Usuários &gt; Logins.</p>}
            {login === CONVIDAR && (
              <label>
                E-mail
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
              </label>
            )}
          </>
        )}
        <div className="familia-quem-ve">
          <span className="pilulas-rotulo">Quem vê os documentos</span>
          <p>
            {usaApp
              ? 'Só a própria pessoa, que pode liberar para os outros. Ela começa em "Só ver" no resto da família, até o admin mudar.'
              : 'Todos da família com login. Cada um edita ou exclui conforme o próprio acesso.'}
          </p>
        </div>
      </ModalBase>
    );
  }

  return (
    <ModalBase
      key="documentos"
      aberto
      rotulo="Documentos"
      onFechar={onFechar}
      classe="modal-edicao"
      titulo="Documentos"
      rodape={
        <>
          <button type="button" onClick={() => void salvar(modelos, false)} disabled={salvando || (temEmComum && emComumCom.length === 0)}>
            Deixar para depois
          </button>
          <button type="button" onClick={() => void salvar(modelos, true)} disabled={salvando || (temEmComum && emComumCom.length === 0)}>
            {salvando ? 'Salvando…' : modelos.length === 0 ? 'Adicionar pessoa' : `Adicionar ${modelos.length} ${modelos.length === 1 ? 'documento' : 'documentos'}`}
          </button>
        </>
      }
    >
      <p>Quais documentos de {primeiroNome} adicionar?</p>
      <ListaDocumentosPadrao modelos={DOCUMENTOS_PADRAO} marcados={modelos} onChange={setModelos} />
      {temEmComum && (
        <Pilulas
          rotulo="Em comum com"
          opcoes={pessoas.map((p) => ({ valor: p.id, rotulo: p.nome }))}
          selecionadas={emComumCom}
          onTocar={(id) => setEmComumCom(emComumCom.includes(id) ? emComumCom.filter((x) => x !== id) : [...emComumCom, id])}
        />
      )}
      <p className="conta-detalhe">
        {usaApp ? `Os documentos marcados ficam prontos para ${primeiroNome} preencher.` : '"Deixar para depois" cria os documentos marcados vazios, para preencher quando quiser.'}
      </p>
      <button type="button" onClick={() => setPasso(1)} disabled={salvando}>
        Voltar
      </button>
    </ModalBase>
  );
}
