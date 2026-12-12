import { describe, expect, it } from 'vitest';
import { estadoAppVazio, type EstadoApp, type ItemRotina, type Rotina } from '../../src/nucleo/app-foco.ts';
import {
  abrirRotinaDoDia,
  adicionarItem,
  alternarDiaRotina,
  buscarRotina,
  criarRotina,
  definirDiasRotina,
  descreverDias,
  editarItem,
  emAreas,
  emBlocos,
  emQuanto,
  excluirItem,
  excluirRotina,
  horarioDaRotina,
  LIMITES_ROTINA,
  ligarItem,
  marcadosNoFim,
  marcarItem,
  marcasDoDia,
  moverItem,
  progressoDoDia,
  registroAposItem,
  renomearRotina,
  rotinaDoDia,
  selecionarRotina,
} from '../../src/nucleo/rotinas.ts';

const HOJE = '2026-12-11'; // sexta-feira (5)
const AMANHA = '2026-12-12';

const item = (id: string, texto: string, hora: string | null = null, habitoId: string | null = null): ItemRotina => ({
  id,
  tipo: 'item',
  texto,
  hora,
  habitoId,
});
const secao = (id: string, texto: string): ItemRotina => ({ id, tipo: 'secao', texto, hora: null, habitoId: null });
const rotina = (id: string, itens: ItemRotina[], dias: number[] = []): Rotina => ({
  id,
  nome: `Rotina ${id}`,
  diasDaSemana: dias,
  itens,
});

function estadoCom(rotinas: Rotina[], resto: Partial<EstadoApp> = {}): EstadoApp {
  return { ...estadoAppVazio(() => 'lista'), rotinas, rotinaAtiva: rotinas[0]?.id ?? null, ...resto };
}

const habito = (id: string, tipo: 'simnao' | 'numero' = 'simnao') => ({
  id,
  nome: id,
  cor: 'azul',
  tipo,
  unidade: null,
  meta: null,
  arquivado: false,
  diasDaSemana: [0, 1, 2, 3, 4, 5, 6],
  lembrete: null,
});

const ids = (itens: readonly ItemRotina[]): string[] => itens.map((i) => i.id);
const ref = (itemId: string, rotinaId = 'r1') => ({ rotinaId, itemId });
const itensDa = (e: EstadoApp, n = 0): ItemRotina[] => e.rotinas[n]?.itens ?? [];

describe('criar, renomear, selecionar e excluir rotina', () => {
  it('cria no fim, aberta, com nome aparado e cortado', () => {
    const base = estadoCom([rotina('r1', [])]);
    const novo = criarRotina(base, { id: 'r2', nome: `  ${'x'.repeat(80)}  ` });
    expect(novo.rotinas.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(novo.rotinas[1]).toEqual({ id: 'r2', nome: 'x'.repeat(LIMITES_ROTINA.nome), diasDaSemana: [], itens: [] });
    expect(novo.rotinaAtiva).toBe('r2');
    expect(base.rotinas).toHaveLength(1);
  });

  it('nome em branco vira Rotina e id repetido não cria', () => {
    const base = estadoCom([rotina('r1', [])]);
    expect(criarRotina(base, { id: 'r2', nome: '   ' }).rotinas[1]?.nome).toBe('Rotina');
    expect(criarRotina(base, { id: 'r1', nome: 'outra' })).toBe(base);
  });

  it('id repetido não cria, seja o primeiro ou o último da lista', () => {
    const base = estadoCom([rotina('r1', []), rotina('r2', [])]);
    expect(criarRotina(base, { id: 'r1', nome: 'outra' })).toBe(base);
    expect(criarRotina(base, { id: 'r2', nome: 'outra' })).toBe(base);
  });

  it('o corte no limite não deixa espaço no fim do nome', () => {
    const base = estadoCom([rotina('r1', [])]);
    const nome = `${'x'.repeat(LIMITES_ROTINA.nome - 1)} resto`;
    expect(criarRotina(base, { id: 'r2', nome }).rotinas[1]?.nome).toBe('x'.repeat(LIMITES_ROTINA.nome - 1));
  });

  it('renomeia; em branco, igual ou rotina inexistente não mudam nada', () => {
    const base = estadoCom([rotina('r1', [])]);
    expect(renomearRotina(base, 'r1', '  Manhã ').rotinas[0]?.nome).toBe('Manhã');
    expect(renomearRotina(base, 'r1', '   ')).toBe(base);
    expect(renomearRotina(base, 'r1', 'Rotina r1')).toBe(base);
    expect(renomearRotina(base, 'zz', 'Manhã')).toBe(base);
  });

  it('seleciona só rotina existente e diferente da aberta', () => {
    const base = estadoCom([rotina('r1', []), rotina('r2', [])]);
    expect(selecionarRotina(base, 'r2').rotinaAtiva).toBe('r2');
    expect(selecionarRotina(base, 'r1')).toBe(base);
    expect(selecionarRotina(base, 'zz')).toBe(base);
  });

  it('exclui, leva as marcas e abre a primeira que sobrar', () => {
    const base = estadoCom([rotina('r1', [item('a', 'A')]), rotina('r2', [item('b', 'B')])], {
      marcasRotina: { data: HOJE, porRotina: { r1: ['a'], r2: ['b'] } },
    });
    const novo = excluirRotina(base, 'r1');
    expect(novo.rotinas.map((r) => r.id)).toEqual(['r2']);
    expect(novo.rotinaAtiva).toBe('r2');
    expect(novo.marcasRotina).toEqual({ data: HOJE, porRotina: { r2: ['b'] } });
    expect(excluirRotina(novo, 'r2').rotinaAtiva).toBeNull();
  });

  it('excluir outra rotina mantém a aberta; inexistente não muda', () => {
    const base = estadoCom([rotina('r1', []), rotina('r2', [])]);
    expect(excluirRotina(base, 'r2').rotinaAtiva).toBe('r1');
    expect(excluirRotina(base, 'zz')).toBe(base);
  });

  it('excluir uma rotina que não é a aberta mantém a aberta, mesmo sem ser a primeira', () => {
    const base = estadoCom([rotina('r1', []), rotina('r2', []), rotina('r3', [])], { rotinaAtiva: 'r3' });
    expect(excluirRotina(base, 'r1').rotinaAtiva).toBe('r3');
    expect(excluirRotina(base, 'r2').rotinaAtiva).toBe('r3');
  });

  it('buscarRotina acha por id e devolve null sem id', () => {
    const base = estadoCom([rotina('r1', [])]);
    expect(buscarRotina(base, 'r1')?.id).toBe('r1');
    expect(buscarRotina(base, null)).toBeNull();
    expect(buscarRotina(base, 'zz')).toBeNull();
  });
});

describe('dias da semana', () => {
  it('os dias escolhidos saem das outras rotinas e ficam válidos e em ordem', () => {
    const base = estadoCom([rotina('r1', [], [1, 2, 3]), rotina('r2', [], [4])]);
    const novo = definirDiasRotina(base, 'r2', [3, 1, 1, 9, -1, 4.5, 0]);
    expect(novo.rotinas[1]?.diasDaSemana).toEqual([0, 1, 3]);
    expect(novo.rotinas[0]?.diasDaSemana).toEqual([2]);
    expect(definirDiasRotina(base, 'zz', [1])).toBe(base);
  });

  it('aceita do domingo (0) ao sábado (6)', () => {
    const base = estadoCom([rotina('r1', [])]);
    expect(definirDiasRotina(base, 'r1', [6, 5, 7, 0]).rotinas[0]?.diasDaSemana).toEqual([0, 5, 6]);
  });

  it('alterna um dia: liga e desliga', () => {
    const base = estadoCom([rotina('r1', [], [1]), rotina('r2', [], [2])]);
    const ligado = alternarDiaRotina(base, 'r1', 2);
    expect(ligado.rotinas.map((r) => r.diasDaSemana)).toEqual([[1, 2], []]);
    expect(alternarDiaRotina(ligado, 'r1', 1).rotinas[0]?.diasDaSemana).toEqual([2]);
    expect(alternarDiaRotina(base, 'zz', 1)).toBe(base);
  });

  it('descreve os dias em texto curto', () => {
    expect(descreverDias([0, 1, 2, 3, 4, 5, 6])).toBe('todo dia');
    expect(descreverDias([1, 2, 3, 4, 5])).toBe('seg a sex');
    expect(descreverDias([0, 6])).toBe('sáb e dom');
    expect(descreverDias([1, 3, 5])).toBe('seg, qua e sex');
    expect(descreverDias([2, 4])).toBe('ter e qui');
    expect(descreverDias([4])).toBe('qui');
    expect(descreverDias([])).toBe('');
    expect(descreverDias([9])).toBe('');
  });

  it('escreve o nome de cada dia, do domingo ao sábado', () => {
    expect(descreverDias([0])).toBe('dom');
    expect(descreverDias([6])).toBe('sáb');
    expect(descreverDias([0, 3])).toBe('dom e qua');
    expect(descreverDias([3, 6])).toBe('qua e sáb');
  });

  it('acha a rotina do dia pelo dia da semana de hoje', () => {
    const base = estadoCom([rotina('r1', [], [1]), rotina('r2', [], [5]), rotina('r3', [], [5])]);
    expect(rotinaDoDia(base, HOJE)?.id).toBe('r2');
    expect(rotinaDoDia(base, '2026-12-13')).toBeNull();
  });

  it('abre a rotina do dia uma vez por dia', () => {
    const base = estadoCom([rotina('r1', [], [1]), rotina('r2', [], [5])]);
    const aberto = abrirRotinaDoDia(base, HOJE);
    expect(aberto.rotinaAtiva).toBe('r2');
    expect(aberto.rotinaDoDiaEm).toBe(HOJE);
    const trocado = selecionarRotina(aberto, 'r1');
    expect(abrirRotinaDoDia(trocado, HOJE)).toBe(trocado);
  });

  it('sem rotina para o dia, a aberta continua e o dia fica anotado', () => {
    const base = estadoCom([rotina('r1', [], [1])]);
    const novo = abrirRotinaDoDia(base, HOJE);
    expect(novo.rotinaAtiva).toBe('r1');
    expect(novo.rotinaDoDiaEm).toBe(HOJE);
  });
});

describe('itens', () => {
  const base = estadoCom([rotina('r1', [item('a', 'A')])]);

  it('adiciona item no fim, com texto aparado e hora válida', () => {
    const novo = adicionarItem(base, { rotinaId: 'r1', id: 'b', tipo: 'item', texto: '  Beber água ', hora: '07:30' });
    expect(itensDa(novo)[1]).toEqual({ id: 'b', tipo: 'item', texto: 'Beber água', hora: '07:30', habitoId: null });
  });

  it('hora inválida ou ausente vira null; seção nunca tem hora', () => {
    const a = adicionarItem(base, { rotinaId: 'r1', id: 'b', tipo: 'item', texto: 'B', hora: '25:00' });
    const b = adicionarItem(base, { rotinaId: 'r1', id: 'c', tipo: 'item', texto: 'C' });
    const c = adicionarItem(base, { rotinaId: 'r1', id: 'd', tipo: 'secao', texto: 'Manhã', hora: '08:00' });
    expect(itensDa(a)[1]?.hora).toBeNull();
    expect(itensDa(b)[1]?.hora).toBeNull();
    expect(itensDa(c)[1]).toEqual({ id: 'd', tipo: 'secao', texto: 'Manhã', hora: null, habitoId: null });
  });

  it('corta o texto no limite e recusa em branco, id repetido e rotina inexistente', () => {
    const longo = adicionarItem(base, { rotinaId: 'r1', id: 'b', tipo: 'item', texto: 'x'.repeat(400) });
    expect(itensDa(longo)[1]?.texto).toHaveLength(LIMITES_ROTINA.texto);
    expect(adicionarItem(base, { rotinaId: 'r1', id: 'b', tipo: 'item', texto: '   ' })).toBe(base);
    expect(adicionarItem(base, { rotinaId: 'r1', id: 'a', tipo: 'item', texto: 'outro' })).toBe(base);
    expect(adicionarItem(base, { rotinaId: 'zz', id: 'b', tipo: 'item', texto: 'B' })).toBe(base);
  });

  it('recusa id repetido em qualquer posição da rotina', () => {
    const dois = estadoCom([rotina('r1', [item('a', 'A'), item('b', 'B')])]);
    expect(adicionarItem(dois, { rotinaId: 'r1', id: 'a', tipo: 'item', texto: 'outro' })).toBe(dois);
    expect(adicionarItem(dois, { rotinaId: 'r1', id: 'b', tipo: 'item', texto: 'outro' })).toBe(dois);
  });

  it('adiciona o primeiro item de uma rotina vazia', () => {
    const vazia = estadoCom([rotina('r1', [])]);
    expect(ids(itensDa(adicionarItem(vazia, { rotinaId: 'r1', id: 'a', tipo: 'item', texto: 'A' })))).toEqual(['a']);
  });

  it('respeita o limite de itens por rotina', () => {
    const cheia = estadoCom([
      rotina(
        'r1',
        Array.from({ length: LIMITES_ROTINA.itens }, (_, n) => item(`i${String(n)}`, 'x')),
      ),
    ]);
    expect(adicionarItem(cheia, { rotinaId: 'r1', id: 'novo', tipo: 'item', texto: 'y' })).toBe(cheia);
  });

  it('edita texto e hora, separados ou juntos', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A', '07:00')])]);
    expect(itensDa(editarItem(e, ref('a'), { texto: '  Novo ' }))[0]).toMatchObject({ texto: 'Novo', hora: '07:00' });
    expect(itensDa(editarItem(e, ref('a'), { hora: '09:15' }))[0]).toMatchObject({ texto: 'A', hora: '09:15' });
    expect(itensDa(editarItem(e, ref('a'), { hora: null }))[0]).toMatchObject({ texto: 'A', hora: null });
    expect(itensDa(editarItem(e, ref('a'), { texto: 'B', hora: '10:00' }))[0]).toMatchObject({
      texto: 'B',
      hora: '10:00',
    });
  });

  it('ignora texto em branco, hora inválida, mudança vazia ou igual, item e rotina inexistentes', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A', '07:00'), secao('s', 'Seção')])]);
    expect(editarItem(e, ref('a'), { texto: '   ' })).toBe(e);
    expect(editarItem(e, ref('a'), { hora: '99:99' })).toBe(e);
    expect(editarItem(e, ref('a'), {})).toBe(e);
    expect(editarItem(e, ref('a'), { texto: 'A', hora: '07:00' })).toBe(e);
    expect(editarItem(e, ref('zz'), { texto: 'X' })).toBe(e);
    expect(editarItem(e, ref('a', 'zz'), { texto: 'X' })).toBe(e);
  });

  it('seção edita só o texto, nunca a hora', () => {
    const e = estadoCom([rotina('r1', [secao('s', 'Manhã')])]);
    expect(itensDa(editarItem(e, ref('s'), { texto: 'Tarde', hora: '08:00' }))[0]).toEqual(secao('s', 'Tarde'));
    expect(editarItem(e, ref('s'), { hora: '08:00' })).toBe(e);
  });

  it('exclui o item e a marca dele; outras marcas ficam', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A'), item('b', 'B')])], {
      marcasRotina: { data: HOJE, porRotina: { r1: ['a', 'b'] } },
    });
    const novo = excluirItem(e, ref('a'));
    expect(ids(itensDa(novo))).toEqual(['b']);
    expect(novo.marcasRotina.porRotina['r1']).toEqual(['b']);
    expect(excluirItem(e, ref('zz'))).toBe(e);
    expect(excluirItem(e, ref('a', 'zz'))).toBe(e);
  });

  it('excluir item sem marca não mexe nas marcas', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A'), item('b', 'B')])], {
      marcasRotina: { data: HOJE, porRotina: { r1: ['b'] } },
    });
    expect(excluirItem(e, ref('a')).marcasRotina).toBe(e.marcasRotina);
    expect(itensDa(excluirItem(estadoCom([rotina('r1', [item('a', 'A')])]), ref('a')))).toEqual([]);
  });

  it('excluir seção deixa os itens dela', () => {
    const e = estadoCom([rotina('r1', [secao('s', 'S'), item('a', 'A')])]);
    expect(ids(itensDa(excluirItem(e, ref('s'))))).toEqual(['a']);
  });
});

describe('ordem', () => {
  const lista = [item('a', 'A'), item('b', 'B'), secao('s1', 'S1'), item('c', 'C'), secao('s2', 'S2'), item('d', 'D')];
  const e = estadoCom([rotina('r1', lista)]);
  const depois = (itemId: string, d: -1 | 1): string[] => ids(itensDa(moverItem(e, ref(itemId), d)));

  it('item troca de lugar com o vizinho', () => {
    expect(depois('a', 1)).toEqual(['b', 'a', 's1', 'c', 's2', 'd']);
    expect(depois('c', -1)).toEqual(['a', 'b', 'c', 's1', 's2', 'd']);
  });

  it('item nas pontas, inexistente ou em rotina inexistente não se move', () => {
    expect(moverItem(e, ref('a'), -1)).toBe(e);
    expect(moverItem(e, ref('d'), 1)).toBe(e);
    expect(moverItem(e, ref('zz'), 1)).toBe(e);
    expect(moverItem(e, ref('a', 'zz'), 1)).toBe(e);
  });

  it('seção leva o bloco inteiro e preserva os itens soltos do começo', () => {
    expect(depois('s2', -1)).toEqual(['a', 'b', 's2', 'd', 's1', 'c']);
    expect(depois('s1', 1)).toEqual(['a', 'b', 's2', 'd', 's1', 'c']);
  });

  it('seção nas pontas não se move', () => {
    expect(moverItem(e, ref('s1'), -1)).toBe(e);
    expect(moverItem(e, ref('s2'), 1)).toBe(e);
  });

  it('seção sem itens soltos antes dela', () => {
    const so = estadoCom([rotina('r1', [secao('x', 'X'), item('a', 'A'), secao('y', 'Y')])]);
    expect(ids(itensDa(moverItem(so, ref('y'), -1)))).toEqual(['y', 'x', 'a']);
  });

  it('emBlocos separa soltos, seções e seção vazia', () => {
    const blocos = emBlocos(lista);
    expect(blocos.map((b) => [b.secao?.id ?? null, ids(b.itens)])).toEqual([
      [null, ['a', 'b']],
      ['s1', ['c']],
      ['s2', ['d']],
    ]);
    expect(emBlocos([])).toEqual([]);
    expect(emBlocos([secao('x', 'X')]).map((b) => [b.secao?.id, b.itens.length])).toEqual([['x', 0]]);
  });
});

describe('mudança em rotina que não é a primeira', () => {
  it('só a rotina e o item mexidos mudam', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A')]), rotina('r2', [item('b', 'B'), item('c', 'C')])]);
    const novo = editarItem(e, ref('c', 'r2'), { texto: 'C2' });
    expect(novo.rotinas[0]).toBe(e.rotinas[0]);
    expect(novo.rotinas[1]?.itens.map((i) => i.texto)).toEqual(['B', 'C2']);
  });
});

describe('ligação com hábito', () => {
  const e = estadoCom([rotina('r1', [item('a', 'A'), secao('s', 'S')])], { habitos: [habito('h1')] });

  it('liga e desliga o item', () => {
    const ligado = ligarItem(e, ref('a'), 'h1');
    expect(itensDa(ligado)[0]?.habitoId).toBe('h1');
    expect(itensDa(ligarItem(ligado, ref('a'), null))[0]?.habitoId).toBeNull();
  });

  it('recusa hábito inexistente, seção, repetição e item ou rotina inexistentes', () => {
    expect(ligarItem(e, ref('a'), 'zz')).toBe(e);
    expect(ligarItem(e, ref('s'), 'h1')).toBe(e);
    expect(ligarItem(e, ref('a'), null)).toBe(e);
    expect(ligarItem(e, ref('zz'), 'h1')).toBe(e);
    expect(ligarItem(e, ref('a', 'zz'), 'h1')).toBe(e);
  });

  it('liga só o item pedido e aceita qualquer hábito da lista', () => {
    const dois = estadoCom([rotina('r1', [item('a', 'A'), item('b', 'B')])], { habitos: [habito('h1'), habito('h2')] });
    expect(itensDa(ligarItem(dois, ref('b'), 'h2')).map((i) => i.habitoId)).toEqual([null, 'h2']);
    expect(itensDa(ligarItem(dois, ref('a'), 'h1')).map((i) => i.habitoId)).toEqual(['h1', null]);
  });
});

describe('registroAposItem', () => {
  const sn = { tipo: 'simnao' } as const;
  const num = { tipo: 'numero' } as const;

  it('sim ou não: marcar vira feito, inclusive sobre dia pulado', () => {
    expect(registroAposItem(sn, undefined, true, 0)).toBe('feito');
    expect(registroAposItem(sn, 'pulado', true, 0)).toBe('feito');
  });

  it('sim ou não: desmarcar tira o feito, salvo se outro item segue marcado', () => {
    expect(registroAposItem(sn, 'feito', false, 0)).toBeNull();
    expect(registroAposItem(sn, 'feito', false, 1)).toBe('feito');
    expect(registroAposItem(sn, 'pulado', false, 0)).toBe('pulado');
    expect(registroAposItem(sn, undefined, false, 0)).toBeNull();
  });

  it('numérico: soma e tira 1, sem ficar negativo', () => {
    expect(registroAposItem(num, undefined, true, 0)).toBe(1);
    expect(registroAposItem(num, 2, true, 0)).toBe(3);
    expect(registroAposItem(num, 3, false, 0)).toBe(2);
    expect(registroAposItem(num, 1, false, 0)).toBeNull();
    expect(registroAposItem(num, undefined, false, 0)).toBeNull();
    expect(registroAposItem(num, 'feito', false, 0)).toBe('feito');
  });
});

describe('marcar item no dia', () => {
  const base = estadoCom([rotina('r1', [item('a', 'A'), item('b', 'B'), secao('s', 'S')])]);
  const marca = (itemId: string, marcado: boolean, hoje = HOJE, rotinaId = 'r1') => ({
    rotinaId,
    itemId,
    marcado,
    hoje,
  });

  it('marca na ordem e desmarca', () => {
    const um = marcarItem(base, marca('b', true));
    const dois = marcarItem(um, marca('a', true));
    expect(dois.marcasRotina).toEqual({ data: HOJE, porRotina: { r1: ['b', 'a'] } });
    expect(marcarItem(dois, marca('b', false)).marcasRotina.porRotina['r1']).toEqual(['a']);
    expect(base.marcasRotina.porRotina).toEqual({});
  });

  it('sem mudança, seção, item e rotina inexistentes devolvem o mesmo estado', () => {
    const um = marcarItem(base, marca('a', true));
    expect(marcarItem(um, marca('a', true))).toBe(um);
    expect(marcarItem(base, marca('a', false))).toBe(base);
    expect(marcarItem(base, marca('s', true))).toBe(base);
    expect(marcarItem(base, marca('zz', true))).toBe(base);
    expect(marcarItem(base, marca('a', true, HOJE, 'zz'))).toBe(base);
  });

  it('as marcas zeram quando a data muda, de todas as rotinas', () => {
    const dois = estadoCom([rotina('r1', [item('a', 'A')]), rotina('r2', [item('b', 'B')])], {
      marcasRotina: { data: HOJE, porRotina: { r1: ['a'], r2: ['b'] } },
    });
    expect(marcasDoDia(dois, 'r1', AMANHA)).toEqual([]);
    const novo = marcarItem(dois, marca('b', true, AMANHA, 'r2'));
    expect(novo.marcasRotina).toEqual({ data: AMANHA, porRotina: { r2: ['b'] } });
    expect(marcasDoDia(novo, 'r1', AMANHA)).toEqual([]);
  });

  it('marcasDoDia lê só o dia corrente', () => {
    const e = marcarItem(base, marca('a', true));
    expect(marcasDoDia(e, 'r1', HOJE)).toEqual(['a']);
    expect(marcasDoDia(e, 'r1', AMANHA)).toEqual([]);
    expect(marcasDoDia(e, 'zz', HOJE)).toEqual([]);
  });

  it('item ligado registra o hábito no dia e desfaz ao desmarcar', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A', null, 'h1')])], { habitos: [habito('h1')] });
    const feito = marcarItem(e, marca('a', true));
    expect(feito.registros).toEqual({ h1: { [HOJE]: 'feito' } });
    expect(marcarItem(feito, marca('a', false)).registros).toEqual({});
  });

  it('desmarcar mantém o feito se outro item ligado ao mesmo hábito segue marcado', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A', null, 'h1')]), rotina('r2', [item('b', 'B', null, 'h1')])], {
      habitos: [habito('h1')],
    });
    const dois = marcarItem(marcarItem(e, marca('a', true)), marca('b', true, HOJE, 'r2'));
    const sem = marcarItem(dois, marca('a', false));
    expect(sem.registros).toEqual({ h1: { [HOJE]: 'feito' } });
    expect(marcarItem(sem, marca('b', false, HOJE, 'r2')).registros).toEqual({});
  });

  it('hábito numérico conta os itens marcados e preserva outros dias', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A', null, 'h1'), item('b', 'B', null, 'h1')])], {
      habitos: [habito('h1', 'numero')],
      registros: { h1: { '2026-12-10': 4 }, h2: { [HOJE]: 'feito' } },
    });
    const dois = marcarItem(marcarItem(e, marca('a', true)), marca('b', true));
    expect(dois.registros).toEqual({ h1: { '2026-12-10': 4, [HOJE]: 2 }, h2: { [HOJE]: 'feito' } });
    expect(marcarItem(dois, marca('a', false)).registros['h1']).toEqual({ '2026-12-10': 4, [HOJE]: 1 });
  });

  it('vínculo com hábito que não existe mais não quebra a marca', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A', null, 'sumiu')])]);
    const novo = marcarItem(e, marca('a', true));
    expect(novo.marcasRotina.porRotina['r1']).toEqual(['a']);
    expect(novo.registros).toEqual({});
  });

  it('marcar numa rotina guarda as marcas das outras no mesmo dia', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A')]), rotina('r2', [item('c', 'C')])], {
      marcasRotina: { data: HOJE, porRotina: { r2: ['c'] } },
    });
    expect(marcarItem(e, marca('a', true)).marcasRotina).toEqual({ data: HOJE, porRotina: { r1: ['a'], r2: ['c'] } });
  });

  it('o registro vai para o hábito do item, não para o primeiro da lista', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A', null, 'h2')])], { habitos: [habito('h1'), habito('h2')] });
    expect(marcarItem(e, marca('a', true)).registros).toEqual({ h2: { [HOJE]: 'feito' } });
  });

  it('desmarcar só conta outros itens marcados do mesmo hábito', () => {
    const e = estadoCom(
      [
        rotina('r1', [
          item('a', 'A', null, 'h1'),
          item('c', 'C'),
          item('d', 'D', null, 'h2'),
          item('f', 'F', null, 'h1'),
        ]),
        rotina('r2', [item('g', 'G', null, 'h1')]),
      ],
      { habitos: [habito('h1'), habito('h2')] },
    );
    const marcados = ['a', 'c', 'd'].reduce((acc, id) => marcarItem(acc, marca(id, true)), e);
    expect(marcados.registros).toEqual({ h1: { [HOJE]: 'feito' }, h2: { [HOJE]: 'feito' } });
    expect(marcarItem(marcados, marca('a', false)).registros).toEqual({ h2: { [HOJE]: 'feito' } });
  });

  it('id repetido em outra rotina conta como o mesmo item, não como outro', () => {
    const e = estadoCom([rotina('r1', [item('a', 'A', null, 'h1')]), rotina('r2', [item('a', 'A', null, 'h1')])], {
      habitos: [habito('h1')],
    });
    const dois = marcarItem(marcarItem(e, marca('a', true)), marca('a', true, HOJE, 'r2'));
    expect(marcarItem(dois, marca('a', false)).registros).toEqual({});
  });
});

describe('progresso e opções', () => {
  it('conta só itens, não seções', () => {
    const e = estadoCom([rotina('r1', [secao('s', 'S'), item('a', 'A'), item('b', 'B'), item('c', 'C')])], {
      marcasRotina: { data: HOJE, porRotina: { r1: ['a', 'c', 'fantasma'] } },
    });
    expect(progressoDoDia(e, 'r1', HOJE)).toEqual({ total: 3, feitos: 2, percentual: 67 });
    expect(progressoDoDia(e, 'r1', AMANHA)).toEqual({ total: 3, feitos: 0, percentual: 0 });
  });

  it('rotina vazia ou inexistente tem progresso zero', () => {
    const e = estadoCom([rotina('r1', [])]);
    expect(progressoDoDia(e, 'r1', HOJE)).toEqual({ total: 0, feitos: 0, percentual: 0 });
    expect(progressoDoDia(e, 'zz', HOJE)).toEqual({ total: 0, feitos: 0, percentual: 0 });
  });

  it('marcadosNoFim é verdadeiro salvo se o app desligou', () => {
    expect(marcadosNoFim(estadoCom([]))).toBe(true);
    expect(marcadosNoFim(estadoCom([], { extras: { marcadosNoFim: false } }))).toBe(false);
    expect(marcadosNoFim(estadoCom([], { extras: { marcadosNoFim: true } }))).toBe(true);
  });
});

describe('emAreas', () => {
  const lista = [item('a', 'A'), secao('s1', 'S1'), item('b', 'B'), item('c', 'C'), secao('s2', 'S2')];
  const resumo = (blocos: { secao: ItemRotina | null; itens: ItemRotina[] }[]): unknown[] =>
    blocos.map((b) => [b.secao?.id ?? null, ids(b.itens)]);

  it('separa o que falta do que foi marcado, repetindo a seção', () => {
    const { pendentes, marcados } = emAreas(lista, ['a', 'b'], true);
    expect(resumo(pendentes)).toEqual([
      ['s1', ['c']],
      ['s2', []],
    ]);
    expect(resumo(marcados)).toEqual([
      [null, ['a']],
      ['s1', ['b']],
    ]);
  });

  it('tudo pendente quando nada foi marcado; seção vazia fica em pendentes', () => {
    const { pendentes, marcados } = emAreas(lista, [], true);
    expect(resumo(pendentes)).toEqual([
      [null, ['a']],
      ['s1', ['b', 'c']],
      ['s2', []],
    ]);
    expect(marcados).toEqual([]);
  });

  it('bloco todo marcado sai de pendentes', () => {
    const { pendentes, marcados } = emAreas([item('a', 'A')], ['a'], true);
    expect(pendentes).toEqual([]);
    expect(resumo(marcados)).toEqual([[null, ['a']]]);
  });

  it('com a opção desligada, tudo fica em pendentes na ordem escrita', () => {
    const { pendentes, marcados } = emAreas(lista, ['a'], false);
    expect(resumo(pendentes)).toEqual([
      [null, ['a']],
      ['s1', ['b', 'c']],
      ['s2', []],
    ]);
    expect(marcados).toEqual([]);
  });
});

describe('horário da rotina', () => {
  const lista = [
    item('a', 'A', '07:00'),
    secao('s', 'S'),
    item('b', 'B', '09:00'),
    item('c', 'C', '12:30'),
    item('d', 'D', '15:00'),
    item('e', 'E'),
  ];

  it('acha o atual, o próximo, quanto falta e os atrasados', () => {
    const h = horarioDaRotina(lista, ['b'], '12:45');
    expect(h.atual?.id).toBe('c');
    expect(h.atualFeito).toBe(false);
    expect(h.proximo?.id).toBe('d');
    expect(h.faltam).toBe(135);
    expect(h.atrasados).toBe(1);
  });

  it('atual marcado e nenhum atrasado', () => {
    const h = horarioDaRotina(lista, ['a', 'b', 'c'], '12:30');
    expect(h.atual?.id).toBe('c');
    expect(h.atualFeito).toBe(true);
    expect(h.atrasados).toBe(0);
  });

  it('antes do primeiro horário não há atual', () => {
    const h = horarioDaRotina(lista, [], '06:00');
    expect(h).toEqual({ atual: null, atualFeito: false, proximo: lista[0], faltam: 60, atrasados: 0 });
  });

  it('depois do último horário não há próximo', () => {
    const h = horarioDaRotina(lista, [], '23:00');
    expect(h.atual?.id).toBe('d');
    expect(h.proximo).toBeNull();
    expect(h.faltam).toBeNull();
    expect(h.atrasados).toBe(3);
  });

  it('com horários iguais, o atual é o último e o próximo o primeiro', () => {
    const iguais = [item('x', 'X', '10:00'), item('y', 'Y', '10:00'), item('z', 'Z', '11:00'), item('w', 'W', '11:00')];
    expect(horarioDaRotina(iguais, [], '10:30').atual?.id).toBe('y');
    expect(horarioDaRotina(iguais, [], '10:30').proximo?.id).toBe('z');
  });

  it('atual é o de horário mais tarde mesmo fora de ordem', () => {
    const fora = [item('x', 'X', '10:00'), item('y', 'Y', '08:00')];
    expect(horarioDaRotina(fora, [], '11:00').atual?.id).toBe('x');
  });

  it('próximo é o de horário mais cedo mesmo fora de ordem', () => {
    const fora = [item('x', 'X', '18:00'), item('y', 'Y', '14:00')];
    expect(horarioDaRotina(fora, [], '08:00').proximo?.id).toBe('y');
  });

  it('rotina sem horário devolve tudo vazio', () => {
    expect(horarioDaRotina([item('a', 'A'), secao('s', 'S')], [], '10:00')).toEqual({
      atual: null,
      atualFeito: false,
      proximo: null,
      faltam: null,
      atrasados: 0,
    });
  });

  it('seção com hora no dado é ignorada', () => {
    const itens = [{ ...secao('s', 'S'), hora: '08:00' }, item('a', 'A', '10:00')];
    expect(horarioDaRotina(itens, [], '09:00')).toEqual({
      atual: null,
      atualFeito: false,
      proximo: itens[1],
      faltam: 60,
      atrasados: 0,
    });
  });

  it('escreve quanto falta', () => {
    expect(emQuanto(40)).toBe('em 40 min');
    expect(emQuanto(60)).toBe('em 1 h');
    expect(emQuanto(125)).toBe('em 2 h 05');
  });
});
