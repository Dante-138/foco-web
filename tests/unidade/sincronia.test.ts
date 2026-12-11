import { describe, expect, it } from 'vitest';
import {
  ESQUEMA_APP,
  ESQUEMA_WEB,
  FORMATO_SYNC,
  carimbar,
  carimboDe,
  deArquivo,
  iguais,
  lerCaminho,
  mesclar,
  paraArquivo,
  pedacos,
  remontar,
  type Copia,
} from '../../src/nucleo/sincronia.ts';

const c = (...partes: string[]): string => JSON.stringify(partes);

const estadoApp = {
  versao: 11,
  aba: 'tarefas',
  tarefas: [
    { id: 't1', titulo: 'A' },
    { id: 't2', titulo: 'B' },
  ],
  registros: { h1: { '2026-12-10': 'feito' } },
  lembretes: true,
};

describe('pedacos', () => {
  it('divide coleções, ordem, células e preferências e ignora o que é local', () => {
    const p = pedacos(estadoApp, ESQUEMA_APP);
    expect(p.get(c('item', 'tarefas', 't1'))).toBe('{"id":"t1","titulo":"A"}');
    expect(p.get(c('ordem', 'tarefas'))).toBe('["t1","t2"]');
    expect(p.get(c('celula', 'registros', 'h1', '2026-12-10'))).toBe('"feito"');
    expect(p.get(c('pref', 'lembretes'))).toBe('true');
    expect([...p.keys()].some((k) => k.includes('aba') || k.includes('versao'))).toBe(false);
    expect(p.size).toBe(5);
  });

  it('ignora itens sem id, coleção que não é lista e mapas malformados', () => {
    const p = pedacos(
      { tarefas: [{ titulo: 'sem id' }, 'x', { id: 7 }], rotinas: 'x', registros: { h1: 'x' }, notasHabito: 3 },
      ESQUEMA_APP,
    );
    expect([...p.entries()]).toEqual([
      [c('ordem', 'tarefas'), '[]'],
      [c('ordem', 'rotinas'), '[]'],
    ]);
  });

  it('divide os dicionários do site em entradas', () => {
    const p = pedacos(
      { diario: { '2026-12-11': { entregue: 'x' } }, revisoes: 'x', visao: { frase: 'f' } },
      ESQUEMA_WEB,
    );
    expect(p.get(c('entrada', 'diario', '2026-12-11'))).toBe('{"entregue":"x"}');
    expect(p.get(c('pref', 'visao'))).toBe('{"frase":"f"}');
    expect(p.size).toBe(2);
  });
});

describe('carimboDe e carimbar', () => {
  it('só aceita inteiro seguro não negativo', () => {
    expect(carimboDe(5)).toBe(5);
    expect(carimboDe(0)).toBe(0);
    expect(carimboDe(-1)).toBe(0);
    expect(carimboDe(1.5)).toBe(0);
    expect(carimboDe('5')).toBe(0);
    expect(carimboDe(Number.MAX_SAFE_INTEGER + 2)).toBe(0);
  });

  it('marca o que mudou, apareceu e sumiu, sempre acima do carimbo anterior', () => {
    const antes = new Map([
      ['a', '1'],
      ['b', '2'],
      ['c', '3'],
    ]);
    const depois = new Map([
      ['a', '1'],
      ['b', 'x'],
      ['d', '4'],
    ]);
    const novos = carimbar({ a: 10, b: 500, c: 20 }, antes, depois, 100);
    expect(novos).toEqual({ a: 10, b: 501, c: 100, d: 100 });
  });
});

describe('lerCaminho', () => {
  it.each([
    [c('item', 'tarefas', 't1'), true],
    [c('ordem', 'tarefas'), true],
    [c('celula', 'registros', 'h1', '2026-12-10'), true],
    [c('pref', 'lembretes'), true],
    [c('pref', 'aba'), false],
    [c('pref', 'tarefas'), false],
    [c('item', 'notas', 'n1'), false],
    [c('item', 'tarefas'), false],
    [c('celula', 'tarefas', 'a', 'b'), false],
    [c('entrada', 'diario', 'x'), false],
    [c('outro', 'x'), false],
    ['["item","tarefas",""]', false],
    ['["item",1,"x"]', false],
    ['{"a":1}', false],
    ['nao e json', false],
  ])('%s é %s no esquema do app', (caminho, valido) => {
    expect(lerCaminho(caminho, ESQUEMA_APP) !== null).toBe(valido);
  });

  it('aceita entrada de dicionário no esquema do site', () => {
    expect(lerCaminho(c('entrada', 'diario', '2026-12-11'), ESQUEMA_WEB)).toEqual(['entrada', 'diario', '2026-12-11']);
  });
});

const copia = (pares: [string, string][], carimbos: Record<string, unknown>): Copia => ({
  pedacos: new Map(pares),
  carimbos,
});

describe('mesclar', () => {
  const k = c('pref', 'x');

  it('vence o carimbo mais novo, dos dois lados', () => {
    const a = copia([[k, '"a"']], { [k]: 5 });
    const b = copia([[k, '"b"']], { [k]: 9 });
    expect(mesclar(a, b, ESQUEMA_APP).pedacos.get(k)).toBe('"b"');
    expect(mesclar(b, a, ESQUEMA_APP).pedacos.get(k)).toBe('"b"');
  });

  it('a lápide mais nova apaga, e a mais velha perde', () => {
    const vivo = copia([[k, '"a"']], { [k]: 5 });
    const lapideNova = copia([], { [k]: 9 });
    const lapideVelha = copia([], { [k]: 1 });
    expect(mesclar(vivo, lapideNova, ESQUEMA_APP)).toEqual({ pedacos: new Map(), carimbos: { [k]: 9 } });
    expect(mesclar(lapideVelha, vivo, ESQUEMA_APP).pedacos.get(k)).toBe('"a"');
  });

  it('no empate a lápide perde e entre conteúdos vence o maior texto', () => {
    const a = copia([[k, '"a"']], { [k]: 5 });
    const b = copia([[k, '"b"']], { [k]: 5 });
    const lapide = copia([], { [k]: 5 });
    expect(mesclar(a, b, ESQUEMA_APP).pedacos.get(k)).toBe('"b"');
    expect(mesclar(b, a, ESQUEMA_APP).pedacos.get(k)).toBe('"b"');
    expect(mesclar(lapide, a, ESQUEMA_APP).pedacos.get(k)).toBe('"a"');
    expect(mesclar(a, lapide, ESQUEMA_APP).pedacos.get(k)).toBe('"a"');
  });

  it('descarta caminho desconhecido e é idempotente', () => {
    const a = copia(
      [
        [k, '"a"'],
        ['lixo', '1'],
      ],
      { [k]: 3, outro: 4 },
    );
    const juntos = mesclar(a, copia([], {}), ESQUEMA_APP);
    expect(juntos).toEqual({ pedacos: new Map([[k, '"a"']]), carimbos: { [k]: 3 } });
    expect(mesclar(juntos, a, ESQUEMA_APP)).toEqual(juntos);
  });
});

describe('remontar', () => {
  it('ida e volta pelos pedaços devolve o estado, com os locais deste aparelho', () => {
    const p = pedacos(estadoApp, ESQUEMA_APP);
    expect(remontar(p, { aba: 'habitos', versao: 11 }, ESQUEMA_APP)).toEqual({
      versao: 11,
      aba: 'habitos',
      registros: { h1: { '2026-12-10': 'feito' } },
      notasHabito: {},
      lembretes: true,
      rotinas: [],
      habitos: [],
      pausas: [],
      listas: [],
      tarefas: estadoApp.tarefas,
    });
  });

  it('segue a ordem guardada e põe no fim, em ordem de id, quem não está nela', () => {
    const juntos = new Map([
      [c('item', 'tarefas', 'b'), '{"titulo":"B","id":"outro"}'],
      [c('item', 'tarefas', 'a'), '5'],
      [c('item', 'tarefas', 'c'), '{}'],
      [c('ordem', 'tarefas'), '["c","x","c"]'],
      [c('ordem', 'listas'), '"nao e lista"'],
    ]);
    const estado = remontar(juntos, {}, ESQUEMA_APP);
    expect(estado['tarefas']).toEqual([{ id: 'c' }, 5, { titulo: 'B', id: 'b' }]);
    expect(estado['listas']).toEqual([]);
  });

  it('ignora caminho inválido e texto que não é JSON, e guarda chaves estranhas como próprias', () => {
    const juntos = new Map([
      ['lixo', '1'],
      [c('pref', 'x'), 'nao e json'],
      [c('pref', '__proto__'), '{"poluido":true}'],
      [c('celula', 'registros', 'h1', 'd1'), '1'],
      [c('celula', 'registros', 'h1', 'd2'), '2'],
    ]);
    const estado = remontar(juntos, {}, ESQUEMA_APP);
    expect(Object.hasOwn(estado, '__proto__')).toBe(true);
    expect(({} as Record<string, unknown>)['poluido']).toBeUndefined();
    expect(estado['registros']).toEqual({ h1: { d1: 1, d2: 2 } });
    expect('x' in estado).toBe(false);
  });

  it('remonta os dicionários do site', () => {
    const juntos = new Map([[c('entrada', 'diario', '2026-12-11'), '{"entregue":"x"}']]);
    expect(remontar(juntos, {}, ESQUEMA_WEB)).toMatchObject({
      diario: { '2026-12-11': { entregue: 'x' } },
      revisoes: {},
      notas: [],
    });
  });
});

describe('arquivo', () => {
  const juntos = copia([[c('pref', 'x'), '1']], { [c('pref', 'x')]: 7 });

  it('ida e volta', () => {
    expect(deArquivo(paraArquivo(juntos))).toEqual(juntos);
  });

  it.each([
    ['nao e json'],
    ['[1]'],
    ['{"formato":"outro","versao":1}'],
    [`{"formato":"${FORMATO_SYNC}"}`],
    [`{"formato":"${FORMATO_SYNC}","versao":2}`],
  ])('recusa %s', (texto) => {
    expect(deArquivo(texto)).toBeNull();
  });

  it('partes malformadas viram vazias e pedaço que não é texto é ignorado', () => {
    expect(deArquivo(`{"formato":"${FORMATO_SYNC}","versao":1,"pedacos":[],"carimbos":3}`)).toEqual({
      pedacos: new Map(),
      carimbos: {},
    });
    const lido = deArquivo(`{"formato":"${FORMATO_SYNC}","versao":1,"pedacos":{"a":"1","b":2},"carimbos":{"a":1}}`);
    expect(lido?.pedacos).toEqual(new Map([['a', '1']]));
  });

  it('iguais compara pedaços e carimbos', () => {
    expect(iguais(juntos, copia([[c('pref', 'x'), '1']], { [c('pref', 'x')]: 7 }))).toBe(true);
    expect(iguais(juntos, copia([], {}))).toBe(false);
    expect(iguais(juntos, copia([[c('pref', 'x'), '2']], { [c('pref', 'x')]: 7 }))).toBe(false);
    expect(iguais(juntos, copia([[c('pref', 'x'), '1']], { [c('pref', 'x')]: 8 }))).toBe(false);
  });
});
