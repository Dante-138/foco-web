import { afterEach, describe, expect, it } from 'vitest';
import { planoApp, sanearApp, type EstadoApp } from '../../src/nucleo/app-foco.ts';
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
  type Pedacos,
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

  it('ignora item, dono ou mapa nulo e mapa que é lista', () => {
    const p = pedacos(
      {
        tarefas: [null, { id: 't1' }],
        registros: { h1: null, h2: { '2026-12-10': 'feito' } },
        notasHabito: [{ '2026-12-10': 'x' }],
        habitos: null,
      },
      ESQUEMA_APP,
    );
    expect([...p.entries()]).toEqual([
      [c('item', 'tarefas', 't1'), '{"id":"t1"}'],
      [c('ordem', 'tarefas'), '["t1"]'],
      [c('celula', 'registros', 'h2', '2026-12-10'), '"feito"'],
      [c('ordem', 'habitos'), '[]'],
    ]);
  });

  it.each(['versao', 'aba', 'listaAtiva', 'rotinaAtiva', 'rotinaDoDiaEm'])(
    'no app, %s é só deste aparelho e não vira pedaço',
    (chave) => {
      expect(pedacos({ [chave]: 'x' }, ESQUEMA_APP).size).toBe(0);
    },
  );

  it.each(['rotinas', 'habitos', 'pausas', 'listas', 'tarefas', 'gruposDeAlarme', 'alarmes'])(
    'no app, %s é uma coleção',
    (chave) => {
      const p = pedacos({ [chave]: [{ id: 'i1' }] }, ESQUEMA_APP);
      expect([...p.keys()]).toEqual([c('item', chave, 'i1'), c('ordem', chave)]);
    },
  );

  it.each(['registros', 'notasHabito'])('no app, %s é um mapa de dias', (chave) => {
    const p = pedacos({ [chave]: { h1: { d1: 1 } } }, ESQUEMA_APP);
    expect([...p.keys()]).toEqual([c('celula', chave, 'h1', 'd1')]);
  });

  it.each(['notas', 'eventos', 'metas', 'alarmes', 'sessoesFoco'])('no site, %s é uma coleção', (chave) => {
    const p = pedacos({ [chave]: [{ id: 'i1' }] }, ESQUEMA_WEB);
    expect([...p.keys()]).toEqual([c('item', chave, 'i1'), c('ordem', chave)]);
  });

  it.each(['diario', 'revisoes'])('no site, %s é um dicionário', (chave) => {
    const p = pedacos({ [chave]: { k1: 1 } }, ESQUEMA_WEB);
    expect([...p.keys()]).toEqual([c('entrada', chave, 'k1')]);
  });

  it('no site, só a versão é local', () => {
    expect(pedacos({ versao: 3 }, ESQUEMA_WEB).size).toBe(0);
    expect([...pedacos({ aba: 'x' }, ESQUEMA_WEB).keys()]).toEqual([c('pref', 'aba')]);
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
    expect(carimboDe(NaN)).toBe(0);
    expect(carimboDe(undefined)).toBe(0);
    expect(carimboDe(null)).toBe(0);
    expect(carimboDe(-5)).toBe(0);
    expect(carimboDe(7)).toBe(7);
    expect(Object.is(carimboDe(-0), 0)).toBe(true);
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
    ['["item","tarefas",1]', false],
    ['["ordem",1]', false],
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

  it('no empate, lápide de um lado só perde nas duas ordens e o carimbo fica', () => {
    const lapide = copia([], { [k]: 5 });
    const vivo = copia([[k, '"a"']], { [k]: 5 });
    const esperado = { pedacos: new Map([[k, '"a"']]), carimbos: { [k]: 5 } };
    expect(mesclar(lapide, vivo, ESQUEMA_APP)).toEqual(esperado);
    expect(mesclar(vivo, lapide, ESQUEMA_APP)).toEqual(esperado);
  });

  it('no empate entre dois conteúdos vence o maior em unidades UTF-16, nas duas ordens', () => {
    const maiuscula = copia([[k, '"Z"']], { [k]: 5 });
    const minuscula = copia([[k, '"a"']], { [k]: 5 });
    const esperado = { pedacos: new Map([[k, '"a"']]), carimbos: { [k]: 5 } };
    expect(mesclar(maiuscula, minuscula, ESQUEMA_APP)).toEqual(esperado);
    expect(mesclar(minuscula, maiuscula, ESQUEMA_APP)).toEqual(esperado);
  });

  it('no empate com conteúdos iguais o resultado é esse conteúdo, nas duas ordens', () => {
    const um = copia([[k, '"a"']], { [k]: 5 });
    const outro = copia([[k, '"a"']], { [k]: 5 });
    const esperado = { pedacos: new Map([[k, '"a"']]), carimbos: { [k]: 5 } };
    expect(mesclar(um, outro, ESQUEMA_APP)).toEqual(esperado);
    expect(mesclar(outro, um, ESQUEMA_APP)).toEqual(esperado);
  });

  it('carimbo maior vence nos dois sentidos, mesmo com o texto menor', () => {
    const novo = copia([[k, '"a"']], { [k]: 9 });
    const velho = copia([[k, '"z"']], { [k]: 5 });
    const esperado = { pedacos: new Map([[k, '"a"']]), carimbos: { [k]: 9 } };
    expect(mesclar(novo, velho, ESQUEMA_APP)).toEqual(esperado);
    expect(mesclar(velho, novo, ESQUEMA_APP)).toEqual(esperado);
  });

  it('pedaço que não é texto conta como lápide', () => {
    const bruta = { pedacos: new Map<string, unknown>([[k, 5]]) as unknown as Pedacos, carimbos: { [k]: 5 } };
    expect(mesclar(bruta, copia([], {}), ESQUEMA_APP)).toEqual({ pedacos: new Map(), carimbos: { [k]: 5 } });
  });

  it('o resultado sai em ordem de caminho, seja qual for a ordem de entrada', () => {
    const ka = c('pref', 'a');
    const kb = c('pref', 'b');
    const a = copia(
      [
        [kb, '1'],
        [ka, '1'],
      ],
      { [kb]: 1, [ka]: 1 },
    );
    const b = copia(
      [
        [ka, '1'],
        [kb, '1'],
      ],
      { [ka]: 1, [kb]: 1 },
    );
    const ab = mesclar(a, b, ESQUEMA_APP);
    expect([...ab.pedacos.keys()]).toEqual([ka, kb]);
    expect(Object.keys(ab.carimbos)).toEqual([ka, kb]);
    expect(paraArquivo(ab)).toBe(paraArquivo(mesclar(b, a, ESQUEMA_APP)));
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
      gruposDeAlarme: [],
      alarmes: [],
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

  describe('com dono de célula "__proto__"', () => {
    // Se um teste falhar com o protótipo sujo, o resto não pode herdar a sujeira.
    afterEach(() => {
      Reflect.deleteProperty(Object.prototype, 'zz');
      Reflect.deleteProperty(Object.prototype, 'yy');
    });

    it('guarda a célula como propriedade própria do mapa, sem tocar em Object.prototype', () => {
      const juntos = new Map([
        [c('celula', 'registros', '__proto__', 'zz'), '"feito"'],
        [c('celula', 'registros', '__proto__', 'yy'), '"outro"'],
      ]);
      const estado = remontar(juntos, {}, ESQUEMA_APP);
      expect(Object.hasOwn(Object.prototype, 'zz')).toBe(false);
      expect(({} as Record<string, unknown>)['zz']).toBeUndefined();
      const registros = estado['registros'] as Record<string, unknown>;
      expect(Object.hasOwn(registros, '__proto__')).toBe(true);
      expect(Object.getOwnPropertyDescriptor(registros, '__proto__')?.value).toEqual({ zz: 'feito', yy: 'outro' });
    });
  });

  describe('cadeia inteira com "__proto__" vindo da junção', () => {
    afterEach(() => {
      Reflect.deleteProperty(Object.prototype, '2026-01-01');
      Reflect.deleteProperty(Object.prototype, 'marcadosNoFim');
    });

    const dono = (mapa: object): unknown => Object.getOwnPropertyDescriptor(mapa, '__proto__')?.value;

    it('célula de registros com dono "__proto__" chega ao estado saneado como campo comum', () => {
      const juntos = new Map([[c('celula', 'registros', '__proto__', '2026-01-01'), '"feito"']]);
      const { estado } = sanearApp(remontar(juntos, {}, ESQUEMA_APP), () => 'id-novo');
      expect(Object.getPrototypeOf(estado.registros)).toBe(Object.prototype);
      expect(Object.hasOwn(estado.registros, '__proto__')).toBe(true);
      expect(dono(estado.registros)).toEqual({ '2026-01-01': 'feito' });
      expect(estado.registros['2026-01-01']).toBeUndefined();
      expect(Object.hasOwn(Object.prototype, '2026-01-01')).toBe(false);
    });

    it('preferência "__proto__" chega a extras como campo comum e não empresta as chaves dela', () => {
      const juntos = new Map([[c('pref', '__proto__'), '{"marcadosNoFim":false}']]);
      const { estado } = sanearApp(remontar(juntos, {}, ESQUEMA_APP), () => 'id-novo');
      expect(estado.extras['marcadosNoFim']).toBeUndefined();
      expect(Object.getPrototypeOf(estado.extras)).toBe(Object.prototype);
      expect(dono(estado.extras)).toEqual({ marcadosNoFim: false });
      expect(Object.hasOwn(Object.prototype, 'marcadosNoFim')).toBe(false);
    });
  });

  it('não cria chave local que o aparelho não tem', () => {
    expect(Object.keys(remontar(new Map(), {}, ESQUEMA_APP)).sort()).toEqual([
      'alarmes',
      'gruposDeAlarme',
      'habitos',
      'listas',
      'notasHabito',
      'pausas',
      'registros',
      'rotinas',
      'tarefas',
    ]);
    const herdado = Object.create({ aba: 'x' }) as Record<string, unknown>;
    expect(Object.hasOwn(remontar(new Map(), herdado, ESQUEMA_APP), 'aba')).toBe(false);
  });

  it('o estado remontado do site só tem coleções e dicionários', () => {
    expect(Object.keys(remontar(new Map(), {}, ESQUEMA_WEB)).sort()).toEqual([
      'alarmes',
      'diario',
      'eventos',
      'metas',
      'notas',
      'revisoes',
      'sessoesFoco',
    ]);
  });

  it('deixa graváveis os campos que remonta', () => {
    const app = remontar(
      new Map([
        [c('pref', 'x'), '1'],
        [c('celula', 'registros', 'h1', 'd1'), '1'],
      ]),
      {},
      ESQUEMA_APP,
    );
    app['x'] = 2;
    const registros = app['registros'] as { h1: Record<string, unknown> };
    registros.h1['d1'] = 3;
    registros.h1 = {};
    expect(app['x']).toBe(2);
    expect(registros.h1).toEqual({});
    const web = remontar(new Map([[c('entrada', 'diario', 'd1'), '1']]), {}, ESQUEMA_WEB);
    const diario = web['diario'] as Record<string, unknown>;
    diario['d1'] = 4;
    expect(diario['d1']).toBe(4);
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

// Alarmes e grupos do app (formato v12): cada um é um pedaço, e a junção segue a regra de sempre.
describe('alarmes com grupos na junção', () => {
  const gerar = () => 'id-novo';
  const grupo = (id: string, nome: string) => ({ id, nome, ligado: true });
  const alarme = (id: string, rotulo: string) => ({ id, grupoId: null, rotulo, hora: '06:30', dias: [1], data: null });
  const estado = (grupos: unknown[], alarmes: unknown[]): EstadoApp =>
    sanearApp({ listas: [{ id: 'l1' }], gruposDeAlarme: grupos, alarmes }, gerar).estado;
  const pedacosDe = (e: EstadoApp): Pedacos => pedacos(planoApp(e), ESQUEMA_APP);
  // O aparelho que partiu de `antes` (com `carimbos`) e gravou `depois` no instante `agora`.
  const gravou = (antes: EstadoApp, carimbos: Record<string, unknown>, depois: EstadoApp, agora: number): Copia => ({
    pedacos: pedacosDe(depois),
    carimbos: carimbar(carimbos, pedacosDe(antes), pedacosDe(depois), agora),
  });
  const junta = (a: Copia, b: Copia, local: EstadoApp): EstadoApp =>
    sanearApp(remontar(mesclar(a, b, ESQUEMA_APP).pedacos, planoApp(local), ESQUEMA_APP), gerar).estado;
  const ids = (itens: { id: string }[]): string[] => itens.map((i) => i.id);

  const vazio = estado([], []);

  it('o esquema do app guarda as duas coleções depois das cinco de antes, nesta ordem', () => {
    expect(ESQUEMA_APP.colecoes).toEqual([
      'rotinas',
      'habitos',
      'pausas',
      'listas',
      'tarefas',
      'gruposDeAlarme',
      'alarmes',
    ]);
  });

  it('alarme criado de um lado e outro criado do outro ficam os dois', () => {
    const a = estado([], [alarme('a1', 'Aula')]);
    const b = estado([], [alarme('a2', 'Treino')]);
    const lado1 = gravou(vazio, {}, a, 100);
    const lado2 = gravou(vazio, {}, b, 200);
    const juntos = junta(lado1, lado2, a);
    expect(ids(juntos.alarmes)).toEqual(['a2', 'a1']);
    expect(juntos.alarmes.map((x) => x.rotulo)).toEqual(['Treino', 'Aula']);
    expect(ids(junta(lado2, lado1, b).alarmes)).toEqual(['a2', 'a1']);
  });

  it('grupo criado de um lado e outro do outro ficam os dois, e o alarme segue o grupo dele', () => {
    const a = estado([grupo('g1', 'Facul')], [{ ...alarme('a1', 'Aula'), grupoId: 'g1' }]);
    const b = estado([grupo('g2', 'Trabalho')], []);
    const juntos = junta(gravou(vazio, {}, a, 100), gravou(vazio, {}, b, 200), b);
    expect(ids(juntos.gruposDeAlarme)).toEqual(['g2', 'g1']);
    expect(juntos.alarmes.map((x) => x.grupoId)).toEqual(['g1']);
  });

  it('a exclusão de um lado vence a edição mais antiga do outro', () => {
    const com = estado([], [alarme('a1', 'Aula')]);
    const base = gravou(vazio, {}, com, 50);
    const apagou = gravou(com, base.carimbos, vazio, 100);
    const editou = gravou(com, base.carimbos, estado([], [alarme('a1', 'Aula nova')]), 80);
    expect(junta(apagou, editou, vazio).alarmes).toEqual([]);
    expect(junta(editou, apagou, vazio).alarmes).toEqual([]);
  });

  it('a edição mais nova vence a exclusão mais antiga', () => {
    const com = estado([], [alarme('a1', 'Aula')]);
    const base = gravou(vazio, {}, com, 50);
    const apagou = gravou(com, base.carimbos, vazio, 80);
    const editou = gravou(com, base.carimbos, estado([], [alarme('a1', 'Aula nova')]), 100);
    expect(junta(apagou, editou, vazio).alarmes.map((x) => x.rotulo)).toEqual(['Aula nova']);
  });

  it('a ordem das listas viaja', () => {
    const grupos = [grupo('g1', 'A'), grupo('g2', 'B'), grupo('g3', 'C')];
    const antes = estado(grupos, []);
    const base = gravou(vazio, {}, antes, 50);
    const trocou = gravou(antes, base.carimbos, estado([grupos[2], grupos[0], grupos[1]], []), 100);
    expect(ids(junta(base, trocou, antes).gruposDeAlarme)).toEqual(['g3', 'g1', 'g2']);
    expect(ids(junta(trocou, base, antes).gruposDeAlarme)).toEqual(['g3', 'g1', 'g2']);
    const alarmes = [alarme('a1', 'x'), alarme('a2', 'y')];
    const alarmesAntes = estado([], alarmes);
    const baseAlarmes = gravou(vazio, {}, alarmesAntes, 50);
    const inverteu = gravou(alarmesAntes, baseAlarmes.carimbos, estado([], [alarmes[1], alarmes[0]]), 100);
    expect(ids(junta(baseAlarmes, inverteu, alarmesAntes).alarmes)).toEqual(['a2', 'a1']);
  });

  it('cópia de um lado antigo, sem os pedaços das coleções novas e sem lápide deles, não apaga os alarmes', () => {
    const novo = estado([grupo('g1', 'Facul')], [{ ...alarme('a1', 'Aula'), grupoId: 'g1' }]);
    const local = gravou(vazio, {}, novo, 100);
    const antigo: Copia = {
      pedacos: new Map([[c('item', 'tarefas', 't1'), '{"id":"t1","titulo":"A"}']]),
      carimbos: { [c('item', 'tarefas', 't1')]: 300 },
    };
    const caminhos = [
      c('item', 'gruposDeAlarme', 'g1'),
      c('ordem', 'gruposDeAlarme'),
      c('item', 'alarmes', 'a1'),
      c('ordem', 'alarmes'),
    ];
    for (const [x, y] of [
      [local, antigo],
      [antigo, local],
    ] as const) {
      const juntos = mesclar(x, y, ESQUEMA_APP);
      for (const caminho of caminhos) {
        expect(juntos.pedacos.has(caminho)).toBe(true);
        expect(juntos.carimbos[caminho]).toBe(local.carimbos[caminho]);
      }
      const lido = sanearApp(remontar(juntos.pedacos, planoApp(novo), ESQUEMA_APP), gerar).estado;
      expect(ids(lido.gruposDeAlarme)).toEqual(['g1']);
      expect(lido.alarmes).toEqual(novo.alarmes);
      expect(ids(lido.tarefas)).toEqual(['t1']);
    }
  });

  it('o lado novo repõe no arquivo o que um lado antigo regravou sem os alarmes', () => {
    const novo = estado([], [alarme('a1', 'Aula')]);
    const local = gravou(vazio, {}, novo, 100);
    const antigoRegravou: Copia = { pedacos: new Map(), carimbos: {} };
    const juntos = mesclar(local, antigoRegravou, ESQUEMA_APP);
    expect(juntos.pedacos.get(c('item', 'alarmes', 'a1'))).toBe(local.pedacos.get(c('item', 'alarmes', 'a1')));
  });

  it('o caminho de coleção nova é válido no app e não é uma preferência', () => {
    expect(lerCaminho(c('item', 'alarmes', 'a1'), ESQUEMA_APP)).toEqual(['item', 'alarmes', 'a1']);
    expect(lerCaminho(c('ordem', 'gruposDeAlarme'), ESQUEMA_APP)).toEqual(['ordem', 'gruposDeAlarme']);
    expect(lerCaminho(c('pref', 'alarmes'), ESQUEMA_APP)).toBeNull();
    expect(lerCaminho(c('pref', 'gruposDeAlarme'), ESQUEMA_APP)).toBeNull();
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

  it('o arquivo usa o formato e a versão que o app lê', () => {
    expect(JSON.parse(paraArquivo(juntos))).toEqual({
      formato: 'foco-sync',
      versao: 1,
      pedacos: { [c('pref', 'x')]: '1' },
      carimbos: { [c('pref', 'x')]: 7 },
    });
    expect(deArquivo('{"formato":"foco-sync","versao":1}')).toEqual({ pedacos: new Map(), carimbos: {} });
    expect(deArquivo('{"formato":"","versao":1}')).toBeNull();
  });

  it('iguais compara pedaços e carimbos', () => {
    expect(iguais(juntos, copia([[c('pref', 'x'), '1']], { [c('pref', 'x')]: 7 }))).toBe(true);
    expect(iguais(juntos, copia([], {}))).toBe(false);
    expect(iguais(juntos, copia([[c('pref', 'x'), '2']], { [c('pref', 'x')]: 7 }))).toBe(false);
    expect(iguais(juntos, copia([[c('pref', 'x'), '1']], { [c('pref', 'x')]: 8 }))).toBe(false);
    const maisUm = copia(
      [
        [c('pref', 'x'), '1'],
        [c('pref', 'y'), '2'],
      ],
      { [c('pref', 'x')]: 7 },
    );
    expect(iguais(juntos, maisUm)).toBe(false);
    expect(iguais(maisUm, juntos)).toBe(false);
  });
});
