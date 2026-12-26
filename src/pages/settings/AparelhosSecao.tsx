import { useAuth } from '../../auth/AuthContext';
import { useDialogos } from '../../components/Dialogo';
import { IconeFuncao } from '../../components/IconeUso';
import { useOffline } from '../../components/OfflineContext';
import { useToast } from '../../components/Toast';
import { useAparelhos, useEncerrarAparelho, useEncerrarOutrosAparelhos, useRenomearAparelho } from '../../hooks/useAparelhos';
import { descreverAparelho, formatarUltimoUso, inicioDoLogin, textoDosDadosGuardados, vencimentoDoLogin } from '../../lib/aparelhos';
import { mensagemDeErro } from '../../lib/erros';
import { descricaoDesteAparelho, loginTemporario } from '../../lib/loginDoAparelho';
import type { Aparelho } from '../../types';

function nomeDo(aparelho: Aparelho): string {
  return aparelho.nome ?? descreverAparelho({ userAgent: aparelho.navegador ?? '', pontosDeToque: 0, instalado: false });
}

const AVISO_LIMPEZA =
  'Os dados guardados nele são apagados quando ele abrir o app com internet; desligado ou sem internet, continuam lá até isso acontecer. O que foi alterado nele sem internet e ainda não foi enviado se perde.';

/** Este aparelho e os outros em que o login foi usado: nome, confiança, deslogar e esquecer. */
export function AparelhosSecao({ desabilitado, onAlternarConfianca }: { desabilitado: boolean; onAlternarConfianca: () => void }) {
  const { session } = useAuth();
  const { online, aparelhoConfiavel } = useOffline();
  const { confirmar, pedirTexto } = useDialogos();
  const { mostrarToast } = useToast();
  const { data, isLoading, isError } = useAparelhos(online);
  const renomear = useRenomearAparelho();
  const encerrar = useEncerrarAparelho();
  const encerrarOutros = useEncerrarOutrosAparelhos();

  const temporario = loginTemporario();
  const atual = data?.find((a) => a.atual);
  const outros = (data ?? []).filter((a) => !a.atual);
  const outrosLogados = outros.filter((a) => a.logado).length;
  const tipoAtual = descricaoDesteAparelho();
  const nomeAtual = atual?.nome ?? tipoAtual;
  const entrouEm = atual ? new Date(atual.entrou_em) : session ? inicioDoLogin(session.access_token) : null;
  const ocupado = encerrar.isPending || encerrarOutros.isPending;

  async function editarNome() {
    if (!atual) return;
    const nome = (await pedirTexto({ titulo: 'Nome do aparelho', mensagem: 'Nome', valorInicial: nomeAtual, confirmarRotulo: 'Salvar' }))?.trim();
    if (nome === undefined || nome === nomeAtual) return;
    if (!nome || nome.length > 60) {
      mostrarToast('O nome precisa ter de 1 a 60 letras.', 'erro');
      return;
    }
    try {
      await renomear.mutateAsync({ id: atual.id, nome });
      mostrarToast('Nome salvo.');
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  async function encerrarAparelho(aparelho: Aparelho, esquecer: boolean) {
    const nome = nomeDo(aparelho);
    const ok = await confirmar(
      esquecer
        ? {
            titulo: `Esquecer "${nome}"?`,
            mensagem: `${aparelho.logado ? 'Desloga, tira da lista e deixa de ser confiável. ' : 'Sai da lista. '}${
              aparelho.logado || (aparelho.lembrado && !aparelho.dados_apagados_em) ? `${AVISO_LIMPEZA} Fora da lista, você não vê quando isso aconteceu.` : ''
            }`.trim(),
            confirmarRotulo: 'Esquecer',
            perigoso: true,
          }
        : {
            titulo: `Deslogar "${nome}"?`,
            mensagem: `Para entrar de novo nele, vai pedir senha e código. ${AVISO_LIMPEZA}${aparelho.registrado ? ' A lista mostra quando os dados foram apagados.' : ' Ele sai da lista.'}`,
            confirmarRotulo: 'Deslogar e apagar dados',
            perigoso: true,
          }
    );
    if (!ok) return;
    try {
      await encerrar.mutateAsync({ id: aparelho.id, esquecer });
      mostrarToast(esquecer ? `${nome} esquecido.` : `${nome} deslogado.`);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  async function deslogarOutros() {
    const ok = await confirmar({
      titulo: 'Deslogar todos os outros?',
      mensagem: `Só este aparelho continua logado. ${AVISO_LIMPEZA.replaceAll('nele', 'em cada um')}`,
      confirmarRotulo: 'Deslogar e apagar dados',
      perigoso: true,
    });
    if (!ok) return;
    try {
      await encerrarOutros.mutateAsync();
      mostrarToast('Os outros aparelhos foram deslogados.');
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <>
      <section>
        <h3>Este aparelho</h3>
        <div className="aparelho-cartao">
          <div className="aparelho-topo">
            <strong>{nomeAtual}</strong>
            <button type="button" className="btn-icone" onClick={() => void editarNome()} disabled={!atual || !online || renomear.isPending} title="Editar nome do aparelho" aria-label="Editar nome do aparelho">
              <IconeFuncao funcao="editar" />
            </button>
          </div>
          {nomeAtual !== tipoAtual && <span className="conta-detalhe">{tipoAtual}</span>}
          <span className="conta-detalhe">Em uso agora{entrouEm ? `, entrou em ${entrouEm.toLocaleDateString('pt-BR')}` : ''}.</span>
          <span className="conta-detalhe">
            {temporario
              ? 'Login não lembrado: termina ao fechar o app, e nada fica guardado aqui.'
              : entrouEm
                ? `Pede senha e código de novo em ${vencimentoDoLogin(entrouEm).toLocaleDateString('pt-BR')}.`
                : ''}
          </span>
          {!temporario && (
            <>
              <div className="aparelho-topo">
                <span>Guardar arquivos confidenciais</span>
                <span className="aparelho-situacao">{aparelhoConfiavel ? 'Confiável' : 'Não confiável'}</span>
              </div>
              <div className="aparelho-acoes">
                <button type="button" onClick={onAlternarConfianca} disabled={desabilitado}>
                  {aparelhoConfiavel ? 'Deixar de confiar' : 'Confiar neste aparelho'}
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      <section>
        <h3>Outros aparelhos</h3>
        {!online ? (
          <p className="hierarquia-vazio">Sem conexão: a lista precisa de internet.</p>
        ) : isLoading ? (
          <p>Carregando…</p>
        ) : isError ? (
          <p role="alert">Não foi possível carregar os aparelhos.</p>
        ) : outros.length === 0 ? (
          <p className="hierarquia-vazio">Nenhum outro aparelho.</p>
        ) : (
          <ul className="aparelhos-lista">
            {outros.map((a) => {
              const nome = nomeDo(a);
              const dados = textoDosDadosGuardados(a);
              return (
                <li key={a.id} className="aparelho-cartao">
                  <div className="aparelho-topo">
                    <strong>{nome}</strong>
                    <span className="aparelho-situacao">{a.logado ? 'Logado' : 'Deslogado'}</span>
                  </div>
                  {a.tipo && a.tipo !== nome && <span className="conta-detalhe">{a.tipo}</span>}
                  <span className="conta-detalhe">Último uso: {formatarUltimoUso(new Date(a.ultimo_uso))}</span>
                  {a.logado && !a.lembrado && <span className="conta-detalhe">Login não lembrado: termina ao fechar o app nele.</span>}
                  {a.logado && a.confiavel && <span className="conta-detalhe">Guarda arquivos confidenciais.</span>}
                  {dados && <span className="conta-detalhe">{dados}</span>}
                  <div className="aparelho-acoes">
                    {a.logado && (
                      <button type="button" onClick={() => void encerrarAparelho(a, false)} disabled={ocupado}>
                        Deslogar e apagar dados
                      </button>
                    )}
                    {a.registrado && (
                      <button type="button" className="botao-perigoso" onClick={() => void encerrarAparelho(a, true)} disabled={ocupado}>
                        Esquecer
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {online && outrosLogados > 0 && (
          <button type="button" className="botao-perigoso" onClick={() => void deslogarOutros()} disabled={ocupado}>
            Deslogar todos os outros
          </button>
        )}
      </section>
    </>
  );
}
