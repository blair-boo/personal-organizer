import { useEffect, useRef, useState } from 'react';
import { useBlocker, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDialogos } from '../../components/Dialogo';
import { IconeFuncao } from '../../components/IconeUso';
import { useToast } from '../../components/Toast';
import {
  useAtualizarEsquemaPersonalizado,
  useCriarEsquemaPersonalizado,
  useEsquemasPersonalizados,
  useExcluirEsquemaPersonalizado,
} from '../../hooks/useEsquemasPersonalizados';
import { useTemaEfetivo } from '../../hooks/useTema';
import { mensagemDeErro } from '../../lib/erros';
import {
  atualizarCorDaBarra,
  chavePersonalizado,
  coresDoPadrao,
  ehPadrao,
  ESQUEMAS_CORES,
  esquemaValido,
  hexValido,
  idDoPersonalizado,
  lerEsquemaSalvo,
  normalizarCores,
  salvarEsquema,
  TOKENS_CALCULADOS,
  TOKENS_CORES,
  type CoresDoTema,
  type TokenCor,
} from '../../lib/esquemasCores';
import type { EsquemaPersonalizado } from '../../types';

type Modo = 'claro' | 'escuro';
const ROTULO_MODO: Record<Modo, string> = { claro: 'Claro', escuro: 'Escuro' };
const TOKENS_EDITAVEIS = TOKENS_CORES.filter((t) => !TOKENS_CALCULADOS.includes(t.token));

interface Inicial {
  id: string | null;
  nome: string;
  claro: CoresDoTema;
  escuro: CoresDoTema;
}

/** Prévia de uma tela com as cores do rascunho (as variáveis vão direto no elemento, sem style inline no JSX). */
function Previa({ cores, rotulo }: { cores: CoresDoTema; rotulo: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    for (const { token } of TOKENS_CORES) el.style.setProperty(`--${token}`, cores[token]);
  }, [cores]);
  return (
    <div ref={ref} className="cores-previa" aria-hidden="true">
      <span className="cores-previa-rotulo">{rotulo}</span>
      <strong className="cores-previa-titulo">Hoje</strong>
      <span className="cores-previa-cartao">
        <b>2</b> atrasadas
      </span>
      <span className="cores-previa-pilulas">
        <i className="cores-previa-pilula-ativa">Resumo</i>
        <i className="cores-previa-pilula-destaque">Cartão</i>
      </span>
      <span className="cores-previa-botao">Salvar</span>
      <span className="cores-previa-aba">aba ativa</span>
    </div>
  );
}

function LinhaCor({ token, rotulo, valor, onMudar }: { token: TokenCor; rotulo: string; valor: string; onMudar: (v: string) => void }) {
  const [texto, setTexto] = useState(valor);
  const [ultimoValor, setUltimoValor] = useState(valor);
  // O seletor mudou a cor: o campo de texto acompanha.
  if (valor !== ultimoValor) {
    setUltimoValor(valor);
    setTexto(valor);
  }
  const textoValido = hexValido(texto.startsWith('#') ? texto : `#${texto}`);
  return (
    <li className="cores-linha">
      <input type="color" className="cores-seletor" value={valor} onChange={(e) => onMudar(e.target.value.toLowerCase())} title={`Escolher a cor de ${rotulo}`} aria-label={`Escolher a cor de ${rotulo}`} />
      <span className="cores-linha-nome">
        <strong>{rotulo}</strong>
        <small>--{token}</small>
      </span>
      <input
        className={`cores-hex${textoValido ? '' : ' cores-hex-invalido'}`}
        value={texto}
        spellCheck={false}
        maxLength={7}
        aria-label={`Código hex de ${rotulo}`}
        aria-invalid={!textoValido}
        onChange={(e) => {
          const v = e.target.value.trim().toLowerCase();
          setTexto(v);
          const comCerquilha = v.startsWith('#') ? v : `#${v}`;
          if (hexValido(comCerquilha)) onMudar(comCerquilha);
        }}
        onBlur={() => setTexto(valor)}
      />
    </li>
  );
}

function Editor({ inicial }: { inicial: Inicial }) {
  const navigate = useNavigate();
  const { confirmar } = useDialogos();
  const { mostrarToast } = useToast();
  const escuroAgora = useTemaEfetivo() === 'escuro';
  const criar = useCriarEsquemaPersonalizado();
  const atualizar = useAtualizarEsquemaPersonalizado();
  const excluir = useExcluirEsquemaPersonalizado();
  const [nome, setNome] = useState(inicial.nome);
  const [cores, setCores] = useState<Record<Modo, CoresDoTema>>({ claro: inicial.claro, escuro: inicial.escuro });
  const [modo, setModo] = useState<Modo>(escuroAgora ? 'escuro' : 'claro');
  const [ocupado, setOcupado] = useState(false);
  const liberado = useRef(false);

  const sujo = nome.trim() !== inicial.nome || (['claro', 'escuro'] as const).some((m) => TOKENS_CORES.some(({ token }) => cores[m][token] !== inicial[m][token]));
  const bloqueio = useBlocker(({ currentLocation, nextLocation }) => sujo && !liberado.current && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (bloqueio.state !== 'blocked') return;
    void confirmar({ titulo: 'Sair sem salvar?', mensagem: 'As mudanças nas cores serão perdidas.', confirmarRotulo: 'Sair sem salvar', perigoso: true }).then((ok) =>
      ok ? bloqueio.proceed() : bloqueio.reset()
    );
  }, [bloqueio, confirmar]);

  function mudarCor(token: TokenCor, valor: string) {
    setCores((atual) => ({ ...atual, [modo]: normalizarCores({ ...atual[modo], [token]: valor }, modo) }));
  }

  function voltar() {
    liberado.current = true;
    navigate('/settings/app');
  }

  async function descartar() {
    if (sujo && !(await confirmar({ titulo: 'Descartar as mudanças?', mensagem: 'As cores voltam a ser como estavam.', confirmarRotulo: 'Descartar', perigoso: true }))) return;
    voltar();
  }

  async function salvar() {
    const nomeLimpo = nome.trim();
    if (!nomeLimpo) {
      mostrarToast('Dê um nome ao esquema antes de salvar.', 'erro');
      return;
    }
    const ok = await confirmar({
      titulo: inicial.id ? `Salvar as cores de ${nomeLimpo}?` : `Criar o esquema ${nomeLimpo}?`,
      mensagem: inicial.id ? 'Muda onde este esquema estiver em uso, nos aparelhos do seu login.' : 'Ele fica no seu login e passa a ser usado neste aparelho.',
      confirmarRotulo: inicial.id ? 'Salvar' : 'Criar',
    });
    if (!ok) return;
    setOcupado(true);
    try {
      if (inicial.id) {
        await atualizar.mutateAsync({ id: inicial.id, nome: nomeLimpo, claro: cores.claro, escuro: cores.escuro });
        mostrarToast('Esquema salvo.');
      } else {
        const id = await criar.mutateAsync({ nome: nomeLimpo, claro: cores.claro, escuro: cores.escuro });
        salvarEsquema(chavePersonalizado(id));
        atualizarCorDaBarra(escuroAgora);
        mostrarToast(`Esquema ${nomeLimpo} criado e em uso.`);
      }
      voltar();
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  async function apagar() {
    if (!inicial.id) return;
    const ok = await confirmar({
      titulo: `Excluir o esquema ${inicial.nome}?`,
      mensagem: 'Onde ele estiver em uso, o app volta para o Original. Não dá para desfazer.',
      confirmarRotulo: 'Excluir',
      perigoso: true,
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await excluir.mutateAsync(inicial.id);
      if (idDoPersonalizado(lerEsquemaSalvo()) === inicial.id) {
        salvarEsquema('original');
        atualizarCorDaBarra(escuroAgora);
      }
      mostrarToast('Esquema excluído.');
      voltar();
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="settings-secao cores-editor">
      <h2>{inicial.id ? 'Editar cores' : 'Novo esquema'}</h2>
      <div className="cores-nome">
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} aria-label="Nome do esquema" placeholder="Nome do esquema" data-autofocus={inicial.id ? undefined : true} />
        {inicial.id && (
          <button type="button" className="btn-icone btn-icone-perigo" onClick={() => void apagar()} disabled={ocupado} title="Excluir este esquema" aria-label="Excluir este esquema">
            <IconeFuncao funcao="excluir" />
          </button>
        )}
      </div>

      <div className="cores-previas">
        <Previa cores={cores.claro} rotulo="Prévia claro" />
        <Previa cores={cores.escuro} rotulo="Prévia escuro" />
      </div>

      <div className="escopo-seletor cores-modos" role="group" aria-label="Tema que está sendo editado">
        {(['claro', 'escuro'] as const).map((m) => (
          <button key={m} type="button" className={modo === m ? 'active' : undefined} aria-pressed={modo === m} onClick={() => setModo(m)}>
            {ROTULO_MODO[m]}
          </button>
        ))}
      </div>

      <ul className="cores-lista">
        {TOKENS_EDITAVEIS.map(({ token, rotulo }) => (
          <LinhaCor key={`${modo}-${token}`} token={token} rotulo={rotulo} valor={cores[modo][token]} onMudar={(v) => mudarCor(token, v)} />
        ))}
      </ul>
      <p className="backup-nota">O fundo e a borda do destaque são calculados a partir da cor de destaque.</p>

      <div className="cores-rodape">
        <button type="button" onClick={() => void descartar()} disabled={ocupado}>
          Descartar
        </button>
        <button type="button" className="cores-botao-principal" onClick={() => void salvar()} disabled={ocupado || !nome.trim() || (!sujo && !!inicial.id)}>
          {ocupado ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </div>
  );
}

/** Settings > App > Novo esquema / Editar cores. Os esquemas padrão não mudam: um novo sempre parte de outro. */
export function EditarCoresPage() {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const { data: personalizados, isLoading, isError } = useEsquemasPersonalizados();

  if (isLoading) return <p>Carregando…</p>;
  if (isError) return <p role="alert">Não foi possível carregar os seus esquemas de cores.</p>;

  const lista: EsquemaPersonalizado[] = personalizados ?? [];
  let inicial: Inicial | null = null;
  if (id === 'novo') {
    const base = params.get('base');
    const chaveBase = esquemaValido(base) ? base : lerEsquemaSalvo();
    const idBase = idDoPersonalizado(chaveBase);
    const criado = idBase ? lista.find((e) => e.id === idBase) : undefined;
    if (criado) {
      inicial = { id: null, nome: `${criado.nome} (cópia)`, claro: normalizarCores(criado.claro, 'claro'), escuro: normalizarCores(criado.escuro, 'escuro') };
    } else {
      const padrao = ehPadrao(chaveBase) ? chaveBase : 'original';
      const nomePadrao = ESQUEMAS_CORES.find((e) => e.chave === padrao)!.nome;
      inicial = { id: null, nome: `${nomePadrao} (cópia)`, ...coresDoPadrao(padrao) };
    }
  } else {
    const existente = lista.find((e) => e.id === id);
    if (existente) inicial = { id: existente.id, nome: existente.nome, claro: normalizarCores(existente.claro, 'claro'), escuro: normalizarCores(existente.escuro, 'escuro') };
  }

  if (!inicial) return <p className="hierarquia-vazio">Esquema não encontrado. Ele pode ter sido excluído.</p>;
  return <Editor key={id} inicial={inicial} />;
}
