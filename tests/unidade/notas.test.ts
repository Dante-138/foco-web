import { describe, expect, test } from 'vitest';
import {
  adicionarEtiqueta,
  adicionarItem,
  alternarChecklist,
  arquivar,
  buscarNotas,
  criarNota,
  definirCor,
  editarItem,
  editarNota,
  excluirItem,
  excluirNota,
  fixar,
  listarEtiquetas,
  marcadosAoFim,
  marcarItem,
  montarSecoes,
  normalizar,
  notaVazia,
  ordenarNotas,
  removerEtiqueta,
  restaurarNota,
  temEtiqueta,
  type DadosNovaNota,
} from '../../src/nucleo/notas.ts';
import type { Nota } from '../../src/nucleo/web.ts';

const nota = (id: string, extra: Partial<Nota> = {}): Nota => ({
  id,
  titulo: '',
  texto: '',
  checklist: null,
  cor: 'padrao',
  fixada: false,
  arquivada: false,
  etiquetas: [],
  criadaEm: 1,
  editadaEm: 1,
  ...extra,
});

const dados = (extra: Partial<DadosNovaNota> = {}): DadosNovaNota => ({
  id: 'n1',
  checklist: false,
  titulo: '  Compras  ',
  texto: 'leite',
  itens: [],
  cor: 'verde',
  etiquetas: [],
  agora: 100,
  ...extra,
});

const lista = (id: string, ...itens: [string, string, boolean][]): Nota =>
  nota(id, { checklist: itens.map(([i, texto, feito]) => ({ id: i, texto, feito })) });

describe('normalizar', () => {
  test('tira acento, caixa e espaço repetido', () => {
    expect(normalizar('  AÇÃO   Média ')).toBe('acao media');
  });
});

describe('criarNota', () => {
  test('nota de texto entra no início, com título aparado', () => {
    const antiga = nota('a');
    const r = criarNota([antiga], dados());
    expect(r).toHaveLength(2);
    expect(r[1]).toBe(antiga);
    expect(r[0]).toEqual({
      id: 'n1',
      titulo: 'Compras',
      texto: 'leite',
      checklist: null,
      cor: 'verde',
      fixada: false,
      arquivada: false,
      etiquetas: [],
      criadaEm: 100,
      editadaEm: 100,
    });
  });

  test('checklist ignora o texto e os itens em branco, e numera os ids', () => {
    const r = criarNota([], dados({ checklist: true, itens: ['pão', '  ', 'ovo'], etiquetas: ['Casa', 'casa', ' '] }));
    expect(r[0]?.texto).toBe('');
    expect(r[0]?.checklist).toEqual([
      { id: 'n1-1', texto: 'pão', feito: false },
      { id: 'n1-3', texto: 'ovo', feito: false },
    ]);
    expect(r[0]?.etiquetas).toEqual(['Casa']);
  });
});

describe('notaVazia', () => {
  test('vazia, com título, com texto, com item', () => {
    expect(notaVazia(nota('a', { titulo: ' ', texto: '\n' }))).toBe(true);
    expect(notaVazia(nota('a', { checklist: [{ id: 'i', texto: ' ', feito: false }] }))).toBe(true);
    expect(notaVazia(nota('a', { titulo: 'x' }))).toBe(false);
    expect(notaVazia(nota('a', { texto: 'x' }))).toBe(false);
    expect(notaVazia(lista('a', ['i', 'x', false]))).toBe(false);
  });
});

describe('excluir e restaurar', () => {
  const a = nota('a');
  const b = nota('b');
  test('exclui pelo id', () => {
    expect(excluirNota([a, b], 'a')).toEqual([b]);
  });
  test('id inexistente devolve a mesma lista', () => {
    const l = [a];
    expect(excluirNota(l, 'x')).toBe(l);
  });
  test('restaura no início quando o id não existe', () => {
    expect(restaurarNota([b], a)).toEqual([a, b]);
  });
  test('restaura no lugar, sem duplicar, quando o id existe', () => {
    const antes = nota('a', { titulo: 'antes' });
    expect(restaurarNota([nota('a', { titulo: 'depois' }), b], antes)).toEqual([antes, b]);
  });
});

describe('editarNota', () => {
  test('muda só o que veio e carimba editadaEm', () => {
    const r = editarNota([nota('a', { titulo: 't', texto: 'x' })], 'a', { titulo: 'novo' }, 50);
    expect(r[0]).toMatchObject({ titulo: 'novo', texto: 'x', editadaEm: 50, criadaEm: 1 });
    const s = editarNota(r, 'a', { texto: 'y' }, 60);
    expect(s[0]).toMatchObject({ titulo: 'novo', texto: 'y', editadaEm: 60 });
  });
  test('id inexistente não muda nada', () => {
    const l = [nota('a')];
    expect(editarNota(l, 'x', { titulo: 'z' }, 9)).toBe(l);
  });
});

describe('alternarChecklist', () => {
  test('texto vira itens, um por linha não vazia', () => {
    let n = 0;
    const gerar = (): string => `g${String(++n)}`;
    const r = alternarChecklist([nota('a', { texto: 'pão\r\n\n  leite  \novo' })], 'a', gerar, 7);
    expect(r[0]?.texto).toBe('');
    expect(r[0]?.editadaEm).toBe(7);
    expect(r[0]?.checklist).toEqual([
      { id: 'g1', texto: 'pão', feito: false },
      { id: 'g2', texto: 'leite', feito: false },
      { id: 'g3', texto: 'ovo', feito: false },
    ]);
  });
  test('checklist vira texto, um item por linha', () => {
    const r = alternarChecklist([lista('a', ['1', 'pão', true], ['2', 'leite', false])], 'a', () => 'x', 8);
    expect(r[0]?.checklist).toBeNull();
    expect(r[0]?.texto).toBe('pão\nleite');
  });
  test('ida e volta devolve as linhas', () => {
    const ida = alternarChecklist([nota('a', { texto: 'a\nb' })], 'a', () => 'i', 1);
    expect(alternarChecklist(ida, 'a', () => 'i', 2)[0]?.texto).toBe('a\nb');
  });
});

describe('mudança isolada', () => {
  test('só a nota do id muda; as outras seguem idênticas', () => {
    const outra = nota('b', { editadaEm: 3 });
    const r = definirCor([nota('a'), outra], 'a', 'azul', 50);
    expect(r[0]).toMatchObject({ id: 'a', cor: 'azul', editadaEm: 50 });
    expect(r[1]).toBe(outra);
  });
});

describe('cor, fixar e arquivar', () => {
  test('cor', () => {
    expect(definirCor([nota('a')], 'a', 'roxo', 5)[0]).toMatchObject({ cor: 'roxo', editadaEm: 5 });
  });
  test('fixar desarquiva e desafixar mantém o arquivo', () => {
    const r = fixar([nota('a', { arquivada: true })], 'a', true, 5);
    expect(r[0]).toMatchObject({ fixada: true, arquivada: false, editadaEm: 5 });
    const s = fixar([nota('a', { arquivada: true })], 'a', false, 6);
    expect(s[0]).toMatchObject({ fixada: false, arquivada: true });
  });
  test('arquivar solta a fixação; desarquivar preserva', () => {
    const r = arquivar([nota('a', { fixada: true })], 'a', true, 5);
    expect(r[0]).toMatchObject({ arquivada: true, fixada: false, editadaEm: 5 });
    const s = arquivar([nota('a', { fixada: true })], 'a', false, 6);
    expect(s[0]).toMatchObject({ arquivada: false, fixada: true });
  });
});

describe('itens do checklist', () => {
  const base = (): Nota[] => [lista('a', ['1', 'pão', false], ['2', 'leite', false], ['3', 'ovo', false])];

  test('marcadosAoFim é estável', () => {
    const itens = [
      { id: '1', texto: 'a', feito: true },
      { id: '2', texto: 'b', feito: false },
      { id: '3', texto: 'c', feito: true },
      { id: '4', texto: 'd', feito: false },
    ];
    expect(marcadosAoFim(itens).map((i) => i.id)).toEqual(['2', '4', '1', '3']);
  });
  test('marcar manda o item para o fim e desmarcar traz de volta ao grupo dos abertos', () => {
    const r = marcarItem(base(), { id: 'a', itemId: '1' }, true, 9);
    expect(r[0]?.checklist?.map((i) => [i.id, i.feito])).toEqual([
      ['2', false],
      ['3', false],
      ['1', true],
    ]);
    expect(r[0]?.editadaEm).toBe(9);
    const s = marcarItem(r, { id: 'a', itemId: '1' }, false, 10);
    expect(s[0]?.checklist?.map((i) => i.id)).toEqual(['2', '3', '1']);
    expect(s[0]?.checklist?.every((i) => !i.feito)).toBe(true);
  });
  test('adicionar entra antes dos marcados', () => {
    const marcada = marcarItem(base(), { id: 'a', itemId: '1' }, true, 2);
    const r = adicionarItem(marcada, 'a', { id: '4', texto: 'café' }, 3);
    expect(r[0]?.checklist?.map((i) => i.texto)).toEqual(['leite', 'ovo', 'café', 'pão']);
  });
  test('editar muda só o item pedido', () => {
    const r = editarItem(base(), { id: 'a', itemId: '2' }, 'leite integral', 4);
    expect(r[0]?.checklist?.map((i) => i.texto)).toEqual(['pão', 'leite integral', 'ovo']);
  });
  test('excluir remove o item', () => {
    const r = excluirItem(base(), { id: 'a', itemId: '2' }, 4);
    expect(r[0]?.checklist?.map((i) => i.id)).toEqual(['1', '3']);
    expect(r[0]?.editadaEm).toBe(4);
  });
  test('nota de texto ignora operações de item, só carimbando a data', () => {
    const l = [nota('a', { texto: 'x' })];
    const r = adicionarItem(l, 'a', { id: 'i', texto: 'y' }, 5);
    expect(r[0]).toMatchObject({ checklist: null, texto: 'x', editadaEm: 5 });
  });
  test('item inexistente não altera a lista de itens', () => {
    const r = marcarItem(base(), { id: 'a', itemId: 'zzz' }, true, 5);
    expect(r[0]?.checklist?.map((i) => i.feito)).toEqual([false, false, false]);
  });
});

describe('etiquetas', () => {
  test('adiciona aparando espaços', () => {
    const r = adicionarEtiqueta([nota('a')], 'a', '  Trabalho  extra ', 5);
    expect(r[0]).toMatchObject({ etiquetas: ['Trabalho extra'], editadaEm: 5 });
  });
  test('adiciona na nota do id, mesmo que outra já tenha a etiqueta', () => {
    const l = [nota('a', { etiquetas: ['casa'] }), nota('b')];
    const r = adicionarEtiqueta(l, 'b', 'casa', 5);
    expect(r[0]).toBe(l[0]);
    expect(r[1]).toMatchObject({ etiquetas: ['casa'], editadaEm: 5 });
  });
  test('etiqueta nova entra depois das que a nota já tem', () => {
    const l = [nota('a', { etiquetas: ['Ação'] })];
    expect(adicionarEtiqueta(l, 'a', 'nova', 5)[0]).toMatchObject({ etiquetas: ['Ação', 'nova'], editadaEm: 5 });
  });
  test('ignora vazia, repetida (sem acento e caixa) e id inexistente', () => {
    const l = [nota('a', { etiquetas: ['Ação'] })];
    expect(adicionarEtiqueta(l, 'a', '   ', 5)).toBe(l);
    expect(adicionarEtiqueta(l, 'a', 'acao', 5)).toBe(l);
    expect(adicionarEtiqueta(l, 'x', 'nova', 5)).toBe(l);
  });
  test('remove sem diferenciar acento', () => {
    const l = [nota('a', { etiquetas: ['Ação', 'casa'] })];
    const r = removerEtiqueta(l, 'a', 'ACAO', 8);
    expect(r[0]).toMatchObject({ etiquetas: ['casa'], editadaEm: 8 });
  });
  test('remove na nota do id, e não na primeira da lista', () => {
    const l = [nota('a'), nota('b', { etiquetas: ['casa', 'rua'] })];
    const r = removerEtiqueta(l, 'b', 'casa', 8);
    expect(r[0]).toBe(l[0]);
    expect(r[1]).toMatchObject({ etiquetas: ['rua'], editadaEm: 8 });
  });
  test('remover o que não existe devolve a mesma lista', () => {
    const l = [nota('a', { etiquetas: ['casa'] })];
    expect(removerEtiqueta(l, 'a', 'outra', 8)).toBe(l);
    expect(removerEtiqueta(l, 'x', 'casa', 8)).toBe(l);
  });
  test('listar conta por etiqueta em ordem alfabética, juntando variações', () => {
    const l = [
      nota('a', { etiquetas: ['Zeta', 'casa', 'casa'] }),
      nota('b', { etiquetas: ['Casa', 'Ágata'] }),
      nota('c', { etiquetas: [] }),
    ];
    expect(listarEtiquetas(l)).toEqual([
      { etiqueta: 'Ágata', contagem: 1 },
      { etiqueta: 'casa', contagem: 2 },
      { etiqueta: 'Zeta', contagem: 1 },
    ]);
  });
  test('temEtiqueta', () => {
    expect(temEtiqueta(nota('a', { etiquetas: ['Ação'] }), 'acao')).toBe(true);
    expect(temEtiqueta(nota('a'), 'acao')).toBe(false);
    expect(temEtiqueta(nota('a', { etiquetas: ['Ação'] }), 'outra')).toBe(false);
  });
});

describe('buscarNotas', () => {
  const l = [
    nota('t', { titulo: 'Reunião', texto: 'pauta' }),
    nota('x', { texto: 'Lista de AÇÕES' }),
    lista('c', ['1', 'comprar pão', false]),
    nota('e', { titulo: 'outra', etiquetas: ['Trabalho'] }),
  ];
  const ids = (r: Nota[]): string[] => r.map((n) => n.id);
  test('consulta vazia devolve tudo', () => {
    expect(buscarNotas(l, '   ')).toBe(l);
  });
  test('acha por título, texto, item e etiqueta sem acento nem caixa', () => {
    expect(ids(buscarNotas(l, 'reuniao'))).toEqual(['t']);
    expect(ids(buscarNotas(l, 'acoes'))).toEqual(['x']);
    expect(ids(buscarNotas(l, 'PAO'))).toEqual(['c']);
    expect(ids(buscarNotas(l, 'trabalho'))).toEqual(['e']);
  });
  test('a busca não junta o fim de um campo com o começo do próximo', () => {
    expect(buscarNotas(l, 'reuniaopauta')).toEqual([]);
    const dois = [lista('d', ['1', 'comprar', false], ['2', 'pão', false])];
    expect(buscarNotas(dois, 'comprarpao')).toEqual([]);
    expect(ids(buscarNotas(dois, 'comprar pao'))).toEqual(['d']);
  });
  test('todas as palavras precisam aparecer', () => {
    expect(ids(buscarNotas(l, 'comprar pao'))).toEqual(['c']);
    expect(buscarNotas(l, 'comprar reuniao')).toEqual([]);
  });
});

describe('ordenação e seções', () => {
  const l = [
    nota('velha', { editadaEm: 1 }),
    nota('fixa-velha', { fixada: true, editadaEm: 2 }),
    nota('nova', { editadaEm: 9 }),
    nota('fixa-nova', { fixada: true, editadaEm: 5 }),
  ];
  test('fixadas primeiro e depois editadaEm decrescente, sem mutar a entrada', () => {
    const copia = [...l];
    expect(ordenarNotas(l).map((n) => n.id)).toEqual(['fixa-nova', 'fixa-velha', 'nova', 'velha']);
    expect(l).toEqual(copia);
  });
  test('seções das ativas', () => {
    const r = montarSecoes([...l, nota('arq', { arquivada: true })], {
      arquivadas: false,
      etiqueta: null,
      consulta: '',
    });
    expect(r.fixadas.map((n) => n.id)).toEqual(['fixa-nova', 'fixa-velha']);
    expect(r.outras.map((n) => n.id)).toEqual(['nova', 'velha']);
  });
  test('seções das arquivadas com etiqueta e busca', () => {
    const arq = [
      nota('a', { arquivada: true, etiquetas: ['casa'], titulo: 'Pintura' }),
      nota('b', { arquivada: true, etiquetas: ['casa'], titulo: 'Reforma' }),
      nota('c', { arquivada: true, titulo: 'Pintura' }),
      nota('d', { titulo: 'Pintura', etiquetas: ['casa'] }),
    ];
    const r = montarSecoes(arq, { arquivadas: true, etiqueta: 'Casa', consulta: 'pintura' });
    expect(r.fixadas).toEqual([]);
    expect(r.outras.map((n) => n.id)).toEqual(['a']);
  });
});
