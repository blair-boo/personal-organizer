import { useState } from 'react';
import { BotaoSalvarModal, ModalBase } from '../../components/ModalBase';
import { Pilulas } from '../../components/Pilulas';
import { formatarMoeda } from '../../lib/datas';
import type { NotaFiscalLida, ProdutoDaNota } from '../../lib/leitorNotaFiscal';

/** Nota com mais de um produto: o que entra e se vira um item só ou um para cada. */
export function NotaFiscalModal({
  nota,
  podeSeparar,
  onContinuar,
  onFechar,
}: {
  nota: NotaFiscalLida;
  /** Editando um item que já existe não dá para separar em vários. */
  podeSeparar: boolean;
  onContinuar: (escolhidos: ProdutoDaNota[], separados: boolean) => void;
  onFechar: () => void;
}) {
  const [marcados, setMarcados] = useState<Set<number>>(() => new Set(nota.produtos.keys()));
  const [separados, setSeparados] = useState(false);
  const escolhidos = nota.produtos.filter((_, i) => marcados.has(i));

  function alternar(i: number) {
    const novos = new Set(marcados);
    if (!novos.delete(i)) novos.add(i);
    setMarcados(novos);
  }

  return (
    <ModalBase
      aberto
      rotulo="O que veio nesta nota?"
      titulo="O que veio nesta nota?"
      classe="modal-edicao"
      perguntarAoDescartar={false}
      onFechar={onFechar}
      rodape={<BotaoSalvarModal onClick={() => onContinuar(escolhidos, separados)} funcao="confirmar" rotulo="Continuar" disabled={escolhidos.length === 0} />}
    >
      <ul className="nota-produtos">
        {nota.produtos.map((p, i) => (
          <li key={i}>
            <label className="documentos-checkbox-linha">
              <input type="checkbox" checked={marcados.has(i)} onChange={() => alternar(i)} />
              <span className="nota-produto">
                <span>{p.nome}</span>
                <span className="conta-detalhe">
                  {[p.quantidade && p.quantidade !== 1 ? `${String(p.quantidade).replace('.', ',')} unidades` : '', p.valor !== null ? formatarMoeda(p.valor) : 'Sem valor'].filter(Boolean).join(' · ')}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {podeSeparar && escolhidos.length > 1 && (
        <Pilulas
          rotulo="Cadastrar como"
          opcoes={[
            { valor: 'um', rotulo: 'Um item só' },
            { valor: 'varios', rotulo: 'Um item para cada produto' },
          ]}
          selecionadas={[separados ? 'varios' : 'um']}
          onTocar={(valor) => setSeparados(valor === 'varios')}
        />
      )}
      {!!nota.frete && (
        <p className="leitor-aviso">
          {separados && podeSeparar && escolhidos.length > 1 ? `O frete de ${formatarMoeda(nota.frete)} não é dividido entre os itens.` : `O frete de ${formatarMoeda(nota.frete)} entra no valor do item.`}
        </p>
      )}
    </ModalBase>
  );
}
