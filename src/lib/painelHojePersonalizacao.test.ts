import { describe, expect, it } from 'vitest';
import {
  ASSUNTOS_HOJE,
  blocosPadraoHoje,
  comprasParceladasEmAndamento,
  comprasTerminandoEmBreve,
  diasDesdeBackup,
  faturasDoMes,
  garantiasVencendo,
  mesclarBlocosHoje,
  projetosEmAndamento,
  proximosDias,
  saldoDoMes,
} from './painelHoje';
import type { Conta, Lancamento, Projeto } from '../types';

function lanc(extra: Partial<Lancamento>): Lancamento {
  return {
    id: Math.random().toString(), conta_id: 'c1', importacao_id: null, data: '2026-12-01', descricao_original: 'X', descricao_normalizada: 'x',
    valor: 10, tipo: 'saida', categoria_id: null, parcela_atual: null, parcela_total: null, observacao: null, conjunto: false, conjunto_com: null,
    pagador_id: null, divisao_percentual: 50, ...extra,
  };
}

describe('mesclarBlocosHoje', () => {
  it('sem nada salvo devolve o padrão', () => {
    expect(mesclarBlocosHoje(null)).toEqual(blocosPadraoHoje());
    expect(blocosPadraoHoje()).toHaveLength(ASSUNTOS_HOJE.length);
  });

  it('mantém ordem e modo salvos e acrescenta no fim os que faltam', () => {
    const r = mesclarBlocosHoje([{ chave: 'backup', modo: 'cartao' }, { chave: 'tarefas', modo: 'oculto' }]);
    expect(r[0]).toEqual({ chave: 'backup', modo: 'cartao' });
    expect(r[1]).toEqual({ chave: 'tarefas', modo: 'oculto' });
    expect(r).toHaveLength(ASSUNTOS_HOJE.length);
    expect(r.find((b) => b.chave === 'gatos')?.modo).toBe('ambos');
  });

  it('ignora chave desconhecida, modo inválido e repetidos', () => {
    const r = mesclarBlocosHoje([{ chave: 'xyz', modo: 'cartao' }, { chave: 'gatos', modo: 'grande' }, { chave: 'projetos', modo: 'secao' }, { chave: 'projetos', modo: 'cartao' }, 'lixo']);
    expect(r[0]).toEqual({ chave: 'projetos', modo: 'secao' });
    expect(r.filter((b) => b.chave === 'projetos')).toHaveLength(1);
    expect(r.find((b) => b.chave === 'gatos')?.modo).toBe('ambos');
  });
});

describe('parcelamentos', () => {
  const lista = [
    lanc({ descricao_normalizada: 'tv', descricao_original: 'TV', valor: 100, parcela_atual: 9, parcela_total: 10, data: '2026-11-05' }),
    lanc({ descricao_normalizada: 'tv', descricao_original: 'TV', valor: 100, parcela_atual: 10, parcela_total: 10, data: '2026-12-05' }),
    lanc({ descricao_normalizada: 'sofa', descricao_original: 'Sofá', valor: 300, parcela_atual: 2, parcela_total: 12, data: '2026-12-02' }),
    lanc({ descricao_normalizada: 'mesa', descricao_original: 'Mesa', valor: 50, parcela_atual: 5, parcela_total: 6, data: '2026-12-03' }),
  ];

  it('agrupa por compra e tira as que já terminaram', () => {
    const compras = comprasParceladasEmAndamento(lista);
    expect(compras.map((c) => c.descricao)).toEqual(['Mesa', 'Sofá']);
  });

  it('terminando em breve: faltam no máximo 2 parcelas', () => {
    expect(comprasTerminandoEmBreve(comprasParceladasEmAndamento(lista)).map((c) => c.descricao)).toEqual(['Mesa']);
  });
});

describe('saldoDoMes', () => {
  it('soma entradas, saídas e ordena as maiores categorias de despesa', () => {
    const r = saldoDoMes([
      lanc({ tipo: 'entrada', valor: 1000 }),
      lanc({ valor: 200, categoria_id: 'mercado' }),
      lanc({ valor: 50, categoria_id: 'lazer' }),
      lanc({ valor: 100, categoria_id: 'mercado' }),
      lanc({ valor: 80, categoria_id: null }),
    ]);
    expect(r).toMatchObject({ entradas: 1000, saidas: 430, saldo: 570 });
    expect(r.maioresCategorias.map((c) => c.categoriaId)).toEqual(['mercado', null, 'lazer']);
  });
});

describe('faturasDoMes', () => {
  it('soma só cartões de crédito, descontando entradas', () => {
    const contas = [{ id: 'cc', tipo: 'cartao_credito' }, { id: 'corrente', tipo: 'conta_corrente' }] as Conta[];
    const r = faturasDoMes([lanc({ conta_id: 'cc', valor: 300 }), lanc({ conta_id: 'cc', valor: 50, tipo: 'entrada' }), lanc({ conta_id: 'corrente', valor: 999 })], contas);
    expect(r).toEqual([{ contaId: 'cc', total: 250 }]);
  });
});

describe('proximosDias', () => {
  it('agrupa por dia de amanhã até o limite', () => {
    const r = proximosDias(
      [
        { data: '2026-12-15', tipo: 'tarefa', titulo: 'Hoje', para: '/' },
        { data: '2026-12-17', tipo: 'gato', titulo: 'Vacina', para: '/' },
        { data: '2026-12-16', tipo: 'tarefa', titulo: 'Regar', para: '/' },
        { data: '2026-12-17', tipo: 'documento', titulo: 'RG', para: '/' },
        { data: '2026-12-30', tipo: 'tarefa', titulo: 'Longe', para: '/' },
      ],
      '2026-12-15',
      '2026-12-22'
    );
    expect(r.map((d) => d.data)).toEqual(['2026-12-16', '2026-12-17']);
    expect(r[1].eventos.map((e) => e.titulo)).toEqual(['RG', 'Vacina']);
  });
});

describe('garantias e projetos', () => {
  it('garantias entre hoje e o limite, da mais próxima', () => {
    const itens = ['Geladeira', 'TV', 'Velho', 'Sem', 'Longe'].map((nome, i) => ({ id: String(i + 1), nome }));
    const garantias = [
      { item_id: '1', fim: '2027-01-30' },
      { item_id: '2', fim: '2026-12-20' },
      { item_id: '3', fim: '2026-01-01' },
      { item_id: '5', fim: '2026-12-31' },
      { item_id: '5', fim: '2028-01-01' },
    ];
    expect(garantiasVencendo(itens, garantias, '2026-12-15', '2027-02-13').map((g) => [g.item.nome, g.ate])).toEqual([['TV', '2026-12-20'], ['Geladeira', '2027-01-30']]);
  });

  it('projetos em andamento, do mais antigo', () => {
    const projetos = [
      { id: '1', nome: 'B', status: 'andamento', data_inicio: '2026-10-01' },
      { id: '2', nome: 'A', status: 'andamento', data_inicio: null },
      { id: '3', nome: 'C', status: 'concluido', data_inicio: '2026-01-01' },
      { id: '4', nome: 'D', status: 'andamento', data_inicio: '2026-05-01' },
    ] as Projeto[];
    expect(projetosEmAndamento(projetos).map((p) => p.nome)).toEqual(['D', 'B', 'A']);
  });
});

describe('diasDesdeBackup', () => {
  it('conta dias inteiros', () => {
    expect(diasDesdeBackup('2026-12-13T06:00:00Z', new Date('2026-12-15T12:00:00Z'))).toBe(2);
    expect(diasDesdeBackup('2026-12-15T06:00:00Z', new Date('2026-12-15T07:00:00Z'))).toBe(0);
  });
});
