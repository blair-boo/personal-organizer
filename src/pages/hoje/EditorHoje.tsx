import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { IconeFuncao, IconeUso } from '../../components/IconeUso';
import { assuntoHoje, ROTULO_MODO_HOJE } from '../../lib/painelHoje';
import type { BlocoHoje, ModoBlocoHoje } from '../../types';

const MODOS: ModoBlocoHoje[] = ['cartao', 'secao', 'ambos', 'oculto'];

function LinhaAssunto({ bloco, onModo }: { bloco: BlocoHoje; onModo: (modo: ModoBlocoHoje) => void }) {
  const sortable = useSortable({ id: bloco.chave });
  const style = { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition };
  const assunto = assuntoHoje(bloco.chave);
  return (
    <li ref={sortable.setNodeRef} style={style} className={`hoje-editor-item${bloco.modo === 'oculto' ? ' hoje-editor-oculto' : ''}`}>
      <button
        type="button"
        className="btn-icone hoje-editor-arrastar"
        title={`Arrastar ${assunto.rotulo}`}
        aria-label={`Arrastar ${assunto.rotulo}`}
        {...sortable.attributes}
        {...sortable.listeners}
      >
        <IconeFuncao funcao="mover" tamanho={14} />
      </button>
      <span className="hoje-editor-nome">
        <IconeUso alvoTipo="aba" alvoId={assunto.aba} rotulo={assunto.rotulo} tamanhoBase={20} />
        {assunto.rotulo}
      </span>
      <span className="escopo-seletor hoje-editor-modos" role="group" aria-label={`Como mostrar ${assunto.rotulo}`}>
        {MODOS.map((modo) => (
          <button key={modo} type="button" className={bloco.modo === modo ? 'active' : undefined} aria-pressed={bloco.modo === modo} onClick={() => onModo(modo)}>
            {ROTULO_MODO_HOJE[modo]}
          </button>
        ))}
      </span>
    </li>
  );
}

/**
 * Arrumação do Hoje (modo de edição da vassoura): arrastar para mudar a ordem e escolher,
 * para cada assunto, cartão, seção, os dois ou esconder. Mostra só os assuntos que a pessoa pode ver,
 * mas devolve a lista inteira (os outros ficam onde estavam).
 */
export function EditorHoje({ blocos, visiveis, onChange }: { blocos: BlocoHoje[]; visiveis: BlocoHoje[]; onChange: (blocos: BlocoHoje[]) => void }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const de = blocos.findIndex((b) => b.chave === active.id);
    const para = blocos.findIndex((b) => b.chave === over.id);
    if (de < 0 || para < 0) return;
    onChange(arrayMove(blocos, de, para));
  }

  function mudarModo(chave: BlocoHoje['chave'], modo: ModoBlocoHoje) {
    onChange(blocos.map((b) => (b.chave === chave ? { ...b, modo } : b)));
  }

  return (
    <section className="hoje-cartao hoje-editor" aria-label="Arrumar o Hoje">
      <h3>Arrumar o Hoje</h3>
      <p className="hierarquia-vazio">Arraste para mudar a ordem e escolha como cada assunto aparece. Nada muda até salvar.</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={visiveis.map((b) => b.chave)} strategy={verticalListSortingStrategy}>
          <ul className="hoje-editor-lista">
            {visiveis.map((b) => (
              <LinhaAssunto key={b.chave} bloco={b} onModo={(modo) => mudarModo(b.chave, modo)} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
}
