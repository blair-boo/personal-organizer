import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useEsquemasPersonalizados } from '../../hooks/useEsquemasPersonalizados';
import { useDialogos } from '../../components/Dialogo';
import { limparFila, pedirEnvioDaFila, usePendentes } from '../../lib/offline/fila';
import { useOffline } from '../../components/OfflineContext';
import { useToast } from '../../components/Toast';
import { formatarBytes } from '../../lib/backup';
import { verificarAtualizacaoApp } from '../../lib/atualizacaoApp';
import { limparCachesApp } from '../../lib/cacheApp';
import { mensagemDeErro } from '../../lib/erros';
import { atualizarCorDaBarra, chavePersonalizado, ESQUEMAS_CORES, idDoPersonalizado, lerEsquemaSalvo, salvarEsquema, type EsquemaCores } from '../../lib/esquemasCores';
import { useTemaEfetivo } from '../../hooks/useTema';

function formatarDataHora(data: Date): string {
  return data.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/**
 * Settings > App: versão e atualização do app, esvaziar o cache e os dados
 * guardados no aparelho pra uso offline (Apartamento e Documentos).
 */
export function AppPage() {
  const { confirmar } = useDialogos();
  const { mostrarToast } = useToast();
  const { online, sincronizando, ultimaSincronizacao, arquivos, armazenamentoProtegido, sincronizarAgora, apagarDadosOffline, aparelhoConfiavel, definirAparelhoConfiavel } =
    useOffline();
  const pendentes = usePendentes();
  const [verificando, setVerificando] = useState(false);
  const [esquema, setEsquema] = useState<EsquemaCores>(lerEsquemaSalvo);
  const temaEfetivo = useTemaEfetivo();
  const navigate = useNavigate();
  const { data: personalizados, isLoading: carregandoPersonalizados, isError: erroPersonalizados } = useEsquemasPersonalizados();
  const opcoesEsquema = [
    ...ESQUEMAS_CORES.map((e) => ({ chave: e.chave as EsquemaCores, nome: e.nome, criado: false })),
    ...(personalizados ?? []).map((e) => ({ chave: chavePersonalizado(e.id), nome: e.nome, criado: true })),
  ];
  const idEmUso = idDoPersonalizado(esquema);

  function escolherEsquema(chave: EsquemaCores, nome: string) {
    salvarEsquema(chave);
    atualizarCorDaBarra(temaEfetivo === 'escuro');
    setEsquema(chave);
    mostrarToast(`Esquema de cores: ${nome}.`);
  }
  const [ocupado, setOcupado] = useState(false);

  async function verificarAtualizacao() {
    if (!online) {
      mostrarToast('Sem conexão: não dá para verificar atualização agora.', 'erro');
      return;
    }
    setVerificando(true);
    try {
      const resultado = await verificarAtualizacaoApp();
      if (resultado === 'atual') mostrarToast('O app já está na versão mais recente.');
      else if (resultado === 'indisponivel') mostrarToast('Este navegador não usa atualização automática do app.', 'info');
      // 'atualizando': a página recarrega sozinha
    } catch (erro) {
      mostrarToast(mensagemDeErro(erro), 'erro');
    } finally {
      setVerificando(false);
    }
  }

  async function sincronizar(recarregarTudo: boolean) {
    if (!online) {
      mostrarToast('Sem conexão: não dá para sincronizar agora.', 'erro');
      return;
    }
    if (recarregarTudo) {
      const ok = await confirmar({
        titulo: 'Recarregar tudo',
        mensagem: 'Isso apaga os arquivos guardados no aparelho e baixa tudo de novo do servidor, dados e arquivos. Pode levar alguns minutos e precisa de internet até terminar.',
        confirmarRotulo: 'Recarregar tudo',
        perigoso: true,
      });
      if (!ok) return;
    }
    setOcupado(true);
    try {
      await sincronizarAgora({ recarregarTudo });
      mostrarToast(recarregarTudo ? 'Tudo recarregado.' : 'Sincronizado.');
    } catch (erro) {
      mostrarToast(mensagemDeErro(erro), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  async function alternarAparelhoConfiavel() {
    const confiavel = !aparelhoConfiavel;
    const ok = await confirmar(
      confiavel
        ? {
            titulo: 'Confiar neste aparelho',
            mensagem:
              'Os arquivos confidenciais (anexos de documentos, exames e fotos dos gatos, anexos do Storage) passam a ficar guardados neste aparelho para abrir sem internet. Use só em aparelho seu, com bloqueio de tela.',
            confirmarRotulo: 'Confiar',
          }
        : {
            titulo: 'Deixar de confiar neste aparelho',
            mensagem: 'Os arquivos confidenciais guardados neste aparelho são apagados agora. Eles continuam no servidor e abrem com internet.',
            confirmarRotulo: 'Apagar e deixar de confiar',
            perigoso: true,
          }
    );
    if (!ok) return;
    setOcupado(true);
    try {
      await definirAparelhoConfiavel(confiavel);
      mostrarToast(confiavel ? 'Aparelho marcado como confiável.' : 'Arquivos confidenciais apagados deste aparelho.');
    } catch (erro) {
      mostrarToast(mensagemDeErro(erro), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  async function apagarOffline() {
    const ok = await confirmar({
      titulo: 'Apagar dados offline',
      mensagem: 'Isso apaga do aparelho os dados e arquivos guardados para uso sem internet. Nada é apagado do servidor. Eles voltam a ser guardados na próxima sincronização.',
      confirmarRotulo: 'Apagar',
      perigoso: true,
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await apagarDadosOffline();
      mostrarToast('Dados offline apagados deste aparelho.');
    } catch (erro) {
      mostrarToast(mensagemDeErro(erro), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  async function esvaziarCache() {
    // Sem internet não dá para o app se baixar de novo depois: ficaria sem abrir.
    if (!online) {
      mostrarToast('Sem conexão: o cache não foi esvaziado, para o app continuar abrindo.', 'erro');
      return;
    }
    const ok = await confirmar({
      titulo: 'Esvaziar cache',
      mensagem: 'Isso apaga os arquivos do app guardados no aparelho e recarrega a página. O app baixa tudo de novo (precisa de internet). Os dados e arquivos para uso offline não são apagados.',
      confirmarRotulo: 'Esvaziar cache',
      perigoso: true,
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await limparCachesApp();
      window.location.reload();
    } catch (erro) {
      mostrarToast(mensagemDeErro(erro), 'erro');
      setOcupado(false);
    }
  }

  async function descartarPendentes() {
    const ok = await confirmar({
      titulo: 'Descartar alterações pendentes',
      mensagem: `${pendentes === 1 ? '1 alteração feita' : `${pendentes} alterações feitas`} sem internet ${pendentes === 1 ? 'será descartada' : 'serão descartadas'} e não ${pendentes === 1 ? 'chegará' : 'chegarão'} ao servidor. Essa ação não pode ser desfeita.`,
      confirmarRotulo: 'Descartar',
      perigoso: true,
    });
    if (!ok) return;
    try {
      await limparFila();
      mostrarToast('Alterações pendentes descartadas. Sincronize para voltar ao que está no servidor.');
    } catch (erro) {
      mostrarToast(mensagemDeErro(erro), 'erro');
    }
  }

  const desabilitado = ocupado || sincronizando;

  return (
    <div className="settings-secao">
      <h2>App</h2>
      <p className="settings-secao-ajuda">Versão do app e dados guardados no aparelho para uso sem internet.</p>

      <section>
        <h3>Esquema de cores</h3>
        <p className="settings-secao-ajuda">Vale para o tema claro e o escuro, só neste aparelho. Os que você cria ficam no seu login.</p>
        <div className="esquemas-lista" role="group" aria-label="Esquema de cores">
          {opcoesEsquema.map((e) => (
            <button
              key={e.chave}
              type="button"
              className={`esquema-opcao${esquema === e.chave ? ' esquema-opcao-ativa' : ''}`}
              onClick={() => escolherEsquema(e.chave, e.nome)}
              aria-pressed={esquema === e.chave}
              title={`Usar o esquema ${e.nome}`}
            >
              <span className="esquema-amostras" aria-hidden="true">
                {(['light', 'dark'] as const).map((modo) => (
                  <span key={modo} className="esquema-amostra" data-tema-previa={modo} data-esquema-previa={e.chave}>
                    <i className="esquema-cor-card" />
                    <i className="esquema-cor-primario" />
                    <i className="esquema-cor-accent" />
                    <i className="esquema-cor-titulo" />
                  </span>
                ))}
              </span>
              <span>{e.nome}</span>
              {e.criado && <span className="esquema-opcao-criado">criado por você</span>}
            </button>
          ))}
        </div>
        {carregandoPersonalizados && <p className="backup-nota">Carregando os esquemas criados…</p>}
        {erroPersonalizados && <p role="alert">Não foi possível carregar os esquemas que você criou.</p>}
        <div className="esquemas-acoes">
          <button
            type="button"
            className="cores-botao-principal"
            onClick={() => navigate(`/settings/app/cores/novo?base=${encodeURIComponent(esquema)}`)}
            disabled={!online}
            title={online ? 'Criar um esquema a partir do que está em uso' : 'Sem conexão: criar esquema precisa de internet'}
          >
            + Novo esquema
          </button>
          <button
            type="button"
            onClick={() => idEmUso && navigate(`/settings/app/cores/${idEmUso}`)}
            disabled={!idEmUso || !online}
            title={!idEmUso ? 'Os esquemas padrão não mudam: crie um novo a partir deles.' : online ? 'Editar as cores do esquema em uso' : 'Sem conexão: editar precisa de internet'}
          >
            Editar cores
          </button>
        </div>
        {!idEmUso && <p className="backup-nota">Os esquemas padrão não mudam. Para mudar cores, crie um novo a partir do que está em uso.</p>}
      </section>

      <section>
        <h3>Atualização</h3>
        <p className="backup-nota">Versão carregada: build de {formatarDataHora(new Date(__BUILD_ISO__))}.</p>
        <button type="button" onClick={() => void verificarAtualizacao()} disabled={verificando || !online}>
          {verificando ? 'Verificando…' : 'Verificar atualização'}
        </button>
      </section>

      <section>
        <h3>Uso offline</h3>
        <p className="backup-nota">
          Apartamento e Documentos ficam guardados no aparelho e abrem sem internet, anexos incluídos. Finanças abre só para leitura; alterar e importar precisam de internet. Os arquivos confidenciais só ficam guardados em aparelho marcado como confiável.
        </p>
        <ul className="lista-contas">
          <li>
            <span>Última sincronização</span>
            <span className="backup-item-info">{ultimaSincronizacao ? formatarDataHora(ultimaSincronizacao) : 'Ainda não sincronizou'}</span>
          </li>
          <li>
            <span>Arquivos guardados</span>
            <span className="backup-item-info">
              {arquivos.arquivos.toLocaleString('pt-BR')} ({formatarBytes(arquivos.bytes)})
            </span>
          </li>
          <li>
            <span>Aparelho confiável (guarda arquivos confidenciais)</span>
            <span className="backup-item-info">{aparelhoConfiavel ? 'Sim' : 'Não'}</span>
          </li>
          <li>
            <span>Armazenamento protegido contra limpeza</span>
            <span className="backup-item-info">{armazenamentoProtegido === null ? 'Não informado pelo navegador' : armazenamentoProtegido ? 'Sim' : 'Não'}</span>
          </li>
        </ul>
        <div className="modal-acoes">
          <button type="button" onClick={() => void sincronizar(false)} disabled={desabilitado || !online}>
            {sincronizando ? 'Sincronizando…' : 'Sincronizar agora'}
          </button>
          <button type="button" onClick={() => void sincronizar(true)} disabled={desabilitado || !online}>
            Recarregar tudo
          </button>
          <button
            type="button"
            className={aparelhoConfiavel ? 'botao-perigoso' : undefined}
            onClick={() => void alternarAparelhoConfiavel()}
            disabled={desabilitado}
          >
            {aparelhoConfiavel ? 'Deixar de confiar neste aparelho' : 'Confiar neste aparelho'}
          </button>
          <button type="button" className="botao-perigoso" onClick={() => void apagarOffline()} disabled={desabilitado}>
            Apagar dados offline
          </button>
        </div>
      </section>

      <section>
        <h3>Alterações pendentes</h3>
        <p className="backup-nota">
          Storage e as Tarefas (feita hoje e histórico) aceitam alterações sem internet. Elas ficam guardadas no aparelho e são enviadas, em ordem, quando a conexão volta.
        </p>
        <ul className="lista-contas">
          <li>
            <span>Esperando envio</span>
            <span className="backup-item-info">{pendentes.toLocaleString('pt-BR')}</span>
          </li>
        </ul>
        <div className="modal-acoes">
          <button type="button" onClick={pedirEnvioDaFila} disabled={pendentes === 0 || !online || desabilitado}>
            Enviar agora
          </button>
          <button type="button" className="botao-perigoso" onClick={() => void descartarPendentes()} disabled={pendentes === 0}>
            Descartar pendências
          </button>
        </div>
      </section>

      <section>
        <h3>Cache do app</h3>
        <p className="backup-nota">Se o app estiver se comportando de um jeito estranho ou preso numa versão antiga.</p>
        <button type="button" className="botao-perigoso" onClick={() => void esvaziarCache()} disabled={desabilitado || !online}>
          Esvaziar cache
        </button>
      </section>
    </div>
  );
}
