import { IconeDoUso, IconeUso } from './IconeUso';
import { useIconesUsos } from '../hooks/useIconesUsos';
import { useTemaEfetivo } from '../hooks/useTema';
import { usoPadraoDaFuncao } from '../lib/iconesFuncoes';
import { resolverUso } from '../lib/iconesUsos';
import type { PessoaDocumentos } from '../types';

/** Ícone de quem ainda não tem um escolhido. Troca-se em Settings > Ícones > Ícones (Settings). */
export function IconePessoaPadrao({ nome, tamanho = 16 }: { nome: string; tamanho?: number }) {
  const { data: usos = [] } = useIconesUsos();
  const tema = useTemaEfetivo();
  const uso = resolverUso(usos, 'funcao', 'pessoa_padrao', tema) ?? usoPadraoDaFuncao('pessoa_padrao');
  return (
    <span className="icone-uso" title={nome}>
      {uso && <IconeDoUso uso={uso} tamanhoBase={tamanho} />}
    </span>
  );
}

/** Ícone da pessoa para telas com pouco espaço; sem ícone escolhido aparece o ícone padrão. */
export function IconePessoa({ pessoa, tamanho = 16 }: { pessoa: Pick<PessoaDocumentos, 'id' | 'nome'>; tamanho?: number }) {
  const { data: usos = [] } = useIconesUsos();
  const tema = useTemaEfetivo();
  if (resolverUso(usos, 'pessoa', pessoa.id, tema)) return <IconeUso alvoTipo="pessoa" alvoId={pessoa.id} rotulo={pessoa.nome} tamanhoBase={tamanho} />;
  return <IconePessoaPadrao nome={pessoa.nome} tamanho={tamanho} />;
}
