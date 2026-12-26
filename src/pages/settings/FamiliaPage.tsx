import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { AdicionarPessoaModal } from '../../components/AdicionarPessoaModal';
import { BotaoIconePessoa } from '../../components/BotaoIconePessoa';
import { useDialogos } from '../../components/Dialogo';
import { IconeFuncao } from '../../components/IconeUso';
import { PreencherDocumentos } from '../../components/ModalDocumentoPessoal';
import { BotaoSalvarModal, ModalBase } from '../../components/ModalBase';
import { Pilulas } from '../../components/Pilulas';
import { useToast } from '../../components/Toast';
import { EM_COMUM, useAcessoFamilia, useAtualizarPessoaFamilia, useDocumentos, useExcluirPessoaDocumentos, type DadosPessoaFamilia } from '../../hooks/useDocumentos';
import { useDefinirAcessoDocumentos, useDocumentosAcessos } from '../../hooks/useDocumentosAcessos';
import { usePerfis } from '../../hooks/useUsuarios';
import { mensagemDeErro } from '../../lib/erros';
import { NIVEIS_ACESSO, NIVEL_CRIAR, PAPEIS_FAMILIA, podeEditarCadastro, podeExcluirCadastro, rotuloDoPapelNaFamilia, type Nivel } from '../../lib/pessoasVisiveis';
import { nomesDosParticipantes } from '../../lib/vencimentos';
import type { Documento, NivelAcessoDocumentos, Perfil, PessoaDocumentos } from '../../types';

const NINGUEM = 'ninguem';

/** "Parceiro(a) · tem login · cria e edita". */
function descricaoDaPessoa(pessoa: PessoaDocumentos, perfil: Perfil | undefined, ehVoce: boolean): string {
  const partes = [ehVoce ? 'Você' : null, rotuloDoPapelNaFamilia(pessoa.papel)];
  if (!pessoa.usuario_id) partes.push('sem login', 'a família vê');
  else if (perfil?.papel === 'admin') partes.push('admin', 'tudo liberado');
  else partes.push(perfil && !perfil.confirmado ? 'convite pendente' : 'tem login', NIVEIS_ACESSO.find((n) => n.valor === pessoa.nivel_acesso)?.resumo ?? null);
  if (pessoa.participa_tarefas) partes.push('participa das tarefas');
  return partes.filter(Boolean).join(' · ');
}

function EditarPessoaModal({ pessoa, perfil, souAdmin, onFechar }: { pessoa: PessoaDocumentos; perfil: Perfil | undefined; souAdmin: boolean; onFechar: () => void }) {
  const { mostrarToast } = useToast();
  const atualizar = useAtualizarPessoaFamilia();
  const [nome, setNome] = useState(pessoa.nome);
  const [papel, setPapel] = useState(pessoa.papel);
  const [participa, setParticipa] = useState(pessoa.participa_tarefas);
  const [nivel, setNivel] = useState<NivelAcessoDocumentos>(pessoa.nivel_acesso);
  const ehAdmin = perfil?.papel === 'admin';
  const mostraNivel = !!pessoa.usuario_id && !ehAdmin;

  async function salvar() {
    const mudancas: DadosPessoaFamilia = { nome: nome.trim(), papel, participa_tarefas: participa };
    if (mostraNivel && souAdmin && nivel !== pessoa.nivel_acesso) mudancas.nivel_acesso = nivel;
    try {
      await atualizar.mutateAsync({ id: pessoa.id, mudancas });
      mostrarToast(`${nome.trim()} salvo.`);
      onFechar();
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <ModalBase aberto rotulo={pessoa.nome} onFechar={onFechar} classe="modal-edicao" titulo={pessoa.nome} rodape={<BotaoSalvarModal onClick={() => void salvar()} disabled={!nome.trim()} salvando={atualizar.isPending} />}>
      <label>
        Nome
        <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} />
      </label>
      <Pilulas rotulo="Papel na família" opcoes={PAPEIS_FAMILIA} selecionadas={[papel]} onTocar={setPapel} />
      {pessoa.usuario_id && (
        <div className="familia-niveis" role="radiogroup" aria-label="O que pode fazer na família">
          <span className="pilulas-rotulo">O que pode fazer na família</span>
          {ehAdmin ? (
            <p>O admin tem sempre "Editar tudo".</p>
          ) : (
            <>
              {NIVEIS_ACESSO.map((n) => (
                <label key={n.valor} className={`familia-nivel${nivel === n.valor ? ' familia-nivel-ativo' : ''}`}>
                  <input type="radio" name="nivel-familia" checked={nivel === n.valor} onChange={() => setNivel(n.valor)} disabled={!souAdmin} />
                  <span>
                    <strong>{n.rotulo}</strong>
                    <span className="conta-detalhe">{n.explicacao}</span>
                  </span>
                </label>
              ))}
              <p className="conta-detalhe">
                Vale para quem não tem login e para os documentos em comum. Nos próprios documentos, cada um sempre pode tudo.
                {!souAdmin && ' Só o admin muda o acesso.'}
              </p>
            </>
          )}
        </div>
      )}
      <label className="documentos-checkbox-linha">
        <input type="checkbox" checked={participa} onChange={(e) => setParticipa(e.target.checked)} />
        Participa das tarefas da casa
      </label>
      <p className="conta-detalhe">Quem participa aparece como responsável e entra nas tarefas "Qualquer um" e "Juntos".</p>
    </ModalBase>
  );
}

function PessoaLinha({ pessoa, perfil, ehVoce, podeEditar, podeExcluir, onEditar }: { pessoa: PessoaDocumentos; perfil: Perfil | undefined; ehVoce: boolean; podeEditar: boolean; podeExcluir: boolean; onEditar: () => void }) {
  const { mostrarToast } = useToast();
  const { confirmar } = useDialogos();
  const excluir = useExcluirPessoaDocumentos();

  async function excluirPessoa() {
    const ok = await confirmar({
      titulo: `Excluir ${pessoa.nome}?`,
      mensagem: `Isso apaga também os documentos, vistos e anexos de ${pessoa.nome}. Os documentos em comum continuam com quem mais participa deles. Essa ação não pode ser desfeita.`,
      confirmarRotulo: 'Excluir',
      perigoso: true,
    });
    if (!ok) return;
    try {
      await excluir.mutateAsync(pessoa.id);
      mostrarToast(`${pessoa.nome} saiu da família.`);
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <li className="usuarios-linha">
      <BotaoIconePessoa pessoa={pessoa} desativado={!podeEditar} />
      <div className="usuarios-identidade">
        <span className="usuarios-nome">{pessoa.nome}</span>
        <span className="conta-detalhe">{descricaoDaPessoa(pessoa, perfil, ehVoce)}</span>
      </div>
      <div className="usuarios-acoes">
        {podeEditar && (
          <button type="button" className="btn-icone" onClick={onEditar} title={`Editar ${pessoa.nome}`} aria-label={`Editar ${pessoa.nome}`}>
            <IconeFuncao funcao="editar" />
          </button>
        )}
        {podeExcluir && !ehVoce && (
          <button type="button" className="btn-icone btn-icone-perigo" onClick={() => void excluirPessoa()} disabled={excluir.isPending} title={`Excluir ${pessoa.nome}`} aria-label={`Excluir ${pessoa.nome}`}>
            <IconeFuncao funcao="excluir" />
          </button>
        )}
      </div>
    </li>
  );
}

function EmComum({ pessoas }: { pessoas: PessoaDocumentos[] }) {
  const { data: documentos, isLoading, isError } = useDocumentos('pessoais', EM_COMUM);
  return (
    <section className="compartilhar-financas">
      <h3>Documentos em comum</h3>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar os documentos em comum.</p>
      ) : (documentos ?? []).length === 0 ? (
        <p className="hierarquia-vazio">Nenhum documento em comum ainda.</p>
      ) : (
        <ul className="lista-contas">
          {(documentos ?? []).map((d) => (
            <li key={d.id}>
              <div>
                <Link to={`/documentos/pessoais?pessoa=${EM_COMUM}&doc=${d.id}`}>{d.titulo}</Link>
                <span className="conta-detalhe">{nomesDosParticipantes(d.participantes ?? [], pessoas)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Com quem eu divido os meus documentos e quem liberou os dele para mim. */
function LiberarMeusDocumentos({ pessoas }: { pessoas: PessoaDocumentos[] }) {
  const meuId = useAuth().session?.user.id;
  const { mostrarToast } = useToast();
  const { data: acessos, isLoading, isError } = useDocumentosAcessos();
  const definir = useDefinirAcessoDocumentos();
  const outros = pessoas.filter((p) => p.usuario_id && p.usuario_id !== meuId);
  const recebidos = (acessos ?? []).filter((a) => a.convidado_id === meuId);

  async function mudar(convidadoId: string, valor: string) {
    try {
      await definir.mutateAsync({ convidadoId, nivel: valor === NINGUEM ? null : (valor as NivelAcessoDocumentos) });
      mostrarToast('Acesso atualizado.');
    } catch (err) {
      mostrarToast(mensagemDeErro(err), 'erro');
    }
  }

  return (
    <section className="compartilhar-financas">
      <h3>Quem vê os meus documentos</h3>
      <p className="conta-detalhe">Quem tem login guarda os próprios documentos só para si, nem o admin vê. Aqui você libera os seus.</p>
      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar os acessos.</p>
      ) : outros.length === 0 ? (
        <p className="hierarquia-vazio">Ninguém mais da família tem login ainda.</p>
      ) : (
        <ul className="lista-contas">
          {outros.map((p) => (
            <li key={p.id}>
              <strong>{p.nome}</strong>
              <select
                value={(acessos ?? []).find((a) => a.dono_id === meuId && a.convidado_id === p.usuario_id)?.nivel ?? NINGUEM}
                onChange={(e) => void mudar(p.usuario_id ?? '', e.target.value)}
                disabled={definir.isPending}
                aria-label={`Acesso de ${p.nome} aos meus documentos`}
              >
                <option value={NINGUEM}>Não vê</option>
                {NIVEIS_ACESSO.map((n) => (
                  <option key={n.valor} value={n.valor}>
                    {n.rotulo}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}
      {recebidos.length > 0 && (
        <>
          <h4>Liberados para mim</h4>
          <ul className="lista-contas">
            {recebidos.map((a) => (
              <li key={a.dono_id}>
                <strong>{pessoas.find((p) => p.usuario_id === a.dono_id)?.nome ?? 'Outro login'}</strong>
                <span className="conta-detalhe">{NIVEIS_ACESSO.find((n) => n.valor === a.nivel)?.rotulo}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/**
 * Settings > Usuários > Família: as pessoas, com ou sem login, o papel (só um rótulo) e o que cada login pode fazer.
 * Os documentos ficam em Documentos > Pessoais. As regras valem no banco (migration 0041).
 */
export function FamiliaPage() {
  const { pessoas, quem, nivelFamilia, nivelDe, nivelEmComum, isLoading, isError } = useAcessoFamilia();
  const { data: perfis = [] } = usePerfis();
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [preenchendo, setPreenchendo] = useState<Documento[]>([]);

  const perfilDe = (p: PessoaDocumentos) => perfis.find((x) => x.usuario_id === p.usuario_id);
  const editando = pessoas.find((p) => p.id === editandoId);
  const nivelNoDocumento = (d: Documento): Nivel => {
    if (d.participantes) return nivelEmComum(d.participantes);
    const dono = pessoas.find((p) => p.id === d.pessoa_id);
    return dono ? nivelDe(dono) : 0;
  };

  return (
    <div className="usuarios">
      <div className="usuarios-topo">
        <p className="conta-detalhe">Pessoas da família, com ou sem login. Os documentos de cada uma ficam em Documentos &gt; Pessoais.</p>
        {nivelFamilia >= NIVEL_CRIAR && (
          <button type="button" onClick={() => setCriando(true)}>
            + Pessoa
          </button>
        )}
      </div>

      {isLoading ? (
        <p>Carregando…</p>
      ) : isError ? (
        <p role="alert">Não foi possível carregar a família.</p>
      ) : pessoas.length === 0 ? (
        <p className="hierarquia-vazio">Nenhuma pessoa ainda.</p>
      ) : (
        <ul className="usuarios-lista">
          {pessoas.map((p) => (
            <PessoaLinha
              key={p.id}
              pessoa={p}
              perfil={perfilDe(p)}
              ehVoce={p.usuario_id === quem.usuarioId}
              podeEditar={podeEditarCadastro(p, pessoas, quem)}
              podeExcluir={podeExcluirCadastro(p, pessoas, quem)}
              onEditar={() => setEditandoId(p.id)}
            />
          ))}
        </ul>
      )}

      <EmComum pessoas={pessoas} />
      <LiberarMeusDocumentos pessoas={pessoas} />

      {editando && <EditarPessoaModal key={editando.id} pessoa={editando} perfil={perfilDe(editando)} souAdmin={quem.admin} onFechar={() => setEditandoId(null)} />}
      {criando && (
        <AdicionarPessoaModal
          pessoas={pessoas}
          onCriada={(_, documentos) => {
            setCriando(false);
            setPreenchendo(documentos);
          }}
          onFechar={() => setCriando(false)}
        />
      )}
      {preenchendo.length > 0 && <PreencherDocumentos documentos={preenchendo} pessoas={pessoas} nivelDe={nivelNoDocumento} onFim={() => setPreenchendo([])} />}
    </div>
  );
}
