import { afterEach, describe, expect, test } from 'vitest';
import {
  COR_HABITO_PADRAO,
  CORES_APP,
  NOME_LISTA_PADRAO,
  VERSAO_APP,
  estadoAppVazio,
  gerarBackupApp,
  lerBackupApp,
  resumoApp,
  sanearApp,
} from '../../src/nucleo/app-foco.ts';

const gerar = () => 'id-novo';
const sanear = (bruto: unknown) => sanearApp(bruto, gerar);
const comLista = (extra: Record<string, unknown>) => ({ listas: [{ id: 'l1', nome: 'A' }], ...extra });
const AVISO = (nome: string) => `${nome}: item sem id válido ou repetido, ignorado`;

describe('constantes', () => {
  test('valores do formato v11', () => {
    expect(VERSAO_APP).toBe(11);
    expect(NOME_LISTA_PADRAO).toBe('Minhas tarefas');
    expect(COR_HABITO_PADRAO).toBe('azul');
    expect(CORES_APP).toEqual(['amarelo', 'laranja', 'vermelho', 'rosa', 'lilas', 'azul', 'ciano', 'verde', 'neutro']);
  });
});

describe('sanearApp: entrada e coleções', () => {
  test.each([null, undefined, 42, 'texto', true, [], [1, 2]])('entrada não objeto %j vira estado vazio', (entrada) => {
    const { estado, avisos } = sanear(entrada);
    expect(avisos).toEqual([]);
    expect(estado).toEqual({
      versao: 11,
      rotinas: [],
      rotinaAtiva: null,
      rotinaDoDiaEm: null,
      marcasRotina: { data: null, porRotina: {} },
      habitos: [],
      registros: {},
      notasHabito: {},
      pausas: [],
      listas: [{ id: 'id-novo', nome: 'Minhas tarefas' }],
      listaAtiva: 'id-novo',
      tarefas: [],
      extras: {},
    });
  });

  test('coleções de tipo errado viram vazias', () => {
    const { estado, avisos } = sanear({
      rotinas: 'x',
      habitos: {},
      pausas: 3,
      tarefas: null,
      listas: 'x',
      registros: [],
      notasHabito: 'x',
      marcasRotina: 5,
    });
    expect(estado.rotinas).toEqual([]);
    expect(estado.habitos).toEqual([]);
    expect(estado.pausas).toEqual([]);
    expect(estado.tarefas).toEqual([]);
    expect(estado.registros).toEqual({});
    expect(estado.notasHabito).toEqual({});
    expect(estado.marcasRotina).toEqual({ data: null, porRotina: {} });
    expect(estado.listas).toEqual([{ id: 'id-novo', nome: NOME_LISTA_PADRAO }]);
    expect(avisos).toEqual([]);
  });

  test('versão sempre é a atual', () => {
    expect(sanear({ versao: 3 }).estado.versao).toBe(VERSAO_APP);
  });

  test('itens sem id, não objeto e ids repetidos geram aviso e são ignorados', () => {
    const { estado, avisos } = sanear({
      listas: [
        { id: 'l1', nome: 'A' },
        { nome: 'sem id' },
        { id: '' },
        { id: 5 },
        null,
        'x',
        [],
        { id: 'l1', nome: 'B' },
      ],
    });
    expect(estado.listas).toEqual([{ id: 'l1', nome: 'A' }]);
    expect(avisos).toEqual(Array<string>(7).fill(AVISO('listas')));
  });

  test('o aviso leva o nome de cada coleção', () => {
    const lixo = [{ nome: 'x' }];
    const { avisos } = sanear({
      rotinas: [{ id: 'r', itens: lixo }, ...lixo],
      habitos: lixo,
      pausas: lixo,
      tarefas: [{ id: 't', subtarefas: lixo }, ...lixo],
      listas: [{ id: 'l' }, ...lixo],
    });
    expect(avisos).toEqual([
      AVISO('listas'),
      AVISO('hábitos'),
      AVISO('rotinas'),
      AVISO('itens de rotina'),
      AVISO('pausas'),
      AVISO('tarefas'),
      AVISO('subtarefas'),
    ]);
  });

  test('extras: chaves desconhecidas ficam, as conhecidas não', () => {
    const { estado } = sanear({
      aba: 'tarefas',
      ordemTarefas: [1, 2],
      lembretes: { a: 1 },
      versao: 11,
      rotinas: [],
      rotinaAtiva: null,
      rotinaDoDiaEm: null,
      marcasRotina: {},
      habitos: [],
      registros: {},
      notasHabito: {},
      pausas: [],
      listas: [],
      listaAtiva: 'x',
      tarefas: [],
    });
    expect(estado.extras).toEqual({ aba: 'tarefas', ordemTarefas: [1, 2], lembretes: { a: 1 } });
  });
});

describe('sanearApp: listas', () => {
  test('nome vazio ou ausente vira Lista', () => {
    const { estado } = sanear({
      listas: [{ id: 'a' }, { id: 'b', nome: '' }, { id: 'c', nome: 7 }, { id: 'd', nome: 'Casa' }],
    });
    expect(estado.listas.map((l) => l.nome)).toEqual(['Lista', 'Lista', 'Lista', 'Casa']);
  });

  test('listaAtiva válida, estrela, inexistente e de tipo errado', () => {
    const base = {
      listas: [
        { id: 'a', nome: 'A' },
        { id: 'b', nome: 'B' },
      ],
    };
    expect(sanear({ ...base, listaAtiva: 'b' }).estado.listaAtiva).toBe('b');
    expect(sanear({ ...base, listaAtiva: 'estrela' }).estado.listaAtiva).toBe('estrela');
    expect(sanear({ ...base, listaAtiva: 'z' }).estado.listaAtiva).toBe('a');
    expect(sanear({ ...base, listaAtiva: 3 }).estado.listaAtiva).toBe('a');
    expect(sanear(base).estado.listaAtiva).toBe('a');
  });

  test('estrela vale mesmo sem listas no backup', () => {
    expect(sanear({ listaAtiva: 'estrela' }).estado.listaAtiva).toBe('estrela');
  });
});

describe('sanearApp: rotinas', () => {
  test('campos válidos são mantidos', () => {
    const rotina = {
      id: 'r1',
      nome: 'Manhã',
      diasDaSemana: [1, 3],
      itens: [
        { id: 'i1', tipo: 'secao', texto: 'Bloco', hora: '07:30', habitoId: 'h1' },
        { id: 'i2', tipo: 'item', texto: 'Água', hora: null, habitoId: null },
      ],
    };
    const habitos = [{ id: 'h1', nome: 'Água' }];
    expect(sanear({ habitos, rotinas: [rotina] }).estado.rotinas).toEqual([rotina]);
  });

  test('ligação com hábito que não existe vira null, como no app', () => {
    const itens = [{ id: 'i1', tipo: 'item', texto: 'Água', habitoId: 'h-sumiu' }];
    const { estado } = sanear({ habitos: [{ id: 'h1' }], rotinas: [{ id: 'r1', itens }] });
    expect(estado.rotinas[0]?.itens[0]?.habitoId).toBeNull();
  });

  test('cada campo inválido vira o padrão', () => {
    const { estado } = sanear({
      rotinas: [
        {
          id: 'r1',
          nome: 7,
          diasDaSemana: 'x',
          itens: [{ id: 'i1', tipo: 'outro', texto: 5, hora: '25:00', habitoId: '' }],
        },
        { id: 'r2', nome: '' },
      ],
    });
    expect(estado.rotinas).toEqual([
      {
        id: 'r1',
        nome: 'Rotina',
        diasDaSemana: [],
        itens: [{ id: 'i1', tipo: 'item', texto: '', hora: null, habitoId: null }],
      },
      { id: 'r2', nome: 'Rotina', diasDaSemana: [], itens: [] },
    ]);
  });

  test('dias da semana: filtra inválidos, remove repetidos e ordena', () => {
    const { estado } = sanear({ rotinas: [{ id: 'r', diasDaSemana: [6, 0, 3, 3, 7, -1, 1.5, '2', null, 0] }] });
    expect(estado.rotinas[0]?.diasDaSemana).toEqual([0, 3, 6]);
  });

  test('rotinaAtiva, rotinaDoDiaEm', () => {
    const rotinas = [{ id: 'r1' }];
    expect(sanear({ rotinas, rotinaAtiva: 'r1', rotinaDoDiaEm: '2026-12-10' }).estado).toMatchObject({
      rotinaAtiva: 'r1',
      rotinaDoDiaEm: '2026-12-10',
    });
    expect(sanear({ rotinas, rotinaAtiva: 'r-sumiu' }).estado.rotinaAtiva).toBeNull();
    const duas = [{ id: 'r1' }, { id: 'r2' }];
    expect(sanear({ rotinas: duas, rotinaAtiva: 'r2' }).estado.rotinaAtiva).toBe('r2');
    expect(sanear({ rotinas: duas, rotinaAtiva: 'r1' }).estado.rotinaAtiva).toBe('r1');
    expect(sanear({ rotinaAtiva: '', rotinaDoDiaEm: '2026-02-30' }).estado).toMatchObject({
      rotinaAtiva: null,
      rotinaDoDiaEm: null,
    });
    expect(sanear({ rotinaAtiva: 3, rotinaDoDiaEm: 5 }).estado).toMatchObject({
      rotinaAtiva: null,
      rotinaDoDiaEm: null,
    });
  });

  test('marcasRotina', () => {
    const marcas = (m: unknown) => sanear({ marcasRotina: m }).estado.marcasRotina;
    expect(marcas({ data: '2026-12-10', porRotina: { r1: ['a', 3, 'b'], r2: 'x', r3: [] } })).toEqual({
      data: '2026-12-10',
      porRotina: { r1: ['a', 'b'], r3: [] },
    });
    expect(marcas({ data: '2026-13-10', porRotina: 'x' })).toEqual({ data: null, porRotina: {} });
    expect(marcas({ data: '2026-12-10' })).toEqual({ data: '2026-12-10', porRotina: {} });
    expect(marcas([])).toEqual({ data: null, porRotina: {} });
  });
});

describe('sanearApp: hábitos', () => {
  test('sim/não: ignora unidade e meta', () => {
    const { estado } = sanear({
      habitos: [
        {
          id: 'h1',
          nome: 'Ler',
          cor: 'verde',
          tipo: 'simnao',
          unidade: 'pág',
          meta: 10,
          arquivado: true,
          diasDaSemana: [2, 4],
          lembrete: '08:00',
        },
      ],
    });
    expect(estado.habitos).toEqual([
      {
        id: 'h1',
        nome: 'Ler',
        cor: 'verde',
        tipo: 'simnao',
        unidade: null,
        meta: null,
        arquivado: true,
        diasDaSemana: [2, 4],
        lembrete: '08:00',
      },
    ]);
  });

  test('numérico: mantém unidade e meta', () => {
    const { estado } = sanear({ habitos: [{ id: 'h1', tipo: 'numero', unidade: 'copos', meta: 8 }] });
    expect(estado.habitos[0]).toMatchObject({ tipo: 'numero', unidade: 'copos', meta: 8 });
  });

  test('numérico com unidade ou meta inválidas usa os padrões', () => {
    const { estado } = sanear({
      habitos: [
        { id: 'a', tipo: 'numero', unidade: '', meta: 'x' },
        { id: 'b', tipo: 'numero', unidade: 3, meta: Infinity },
        { id: 'c', tipo: 'numero', meta: NaN },
        { id: 'd', tipo: 'numero', meta: 0 },
      ],
    });
    expect(estado.habitos.map((h) => [h.unidade, h.meta])).toEqual([
      [null, 1],
      [null, 1],
      [null, 1],
      [null, 0],
    ]);
  });

  test('cada campo inválido vira o padrão', () => {
    const { estado } = sanear({
      habitos: [
        { id: 'h', nome: 3, cor: 'roxo', tipo: 'qualquer', arquivado: 'sim', diasDaSemana: [], lembrete: '9:00' },
      ],
    });
    expect(estado.habitos).toEqual([
      {
        id: 'h',
        nome: 'Hábito',
        cor: 'azul',
        tipo: 'simnao',
        unidade: null,
        meta: null,
        arquivado: false,
        diasDaSemana: [0, 1, 2, 3, 4, 5, 6],
        lembrete: null,
      },
    ]);
  });

  test('nome vazio vira Hábito e cor de tipo errado vira azul', () => {
    const { estado } = sanear({ habitos: [{ id: 'a', nome: '', cor: 5 }] });
    expect(estado.habitos[0]).toMatchObject({ nome: 'Hábito', cor: 'azul' });
  });

  test.each(CORES_APP)('cor %s da paleta é mantida', (cor) => {
    expect(sanear({ habitos: [{ id: 'h', cor }] }).estado.habitos[0]?.cor).toBe(cor);
  });

  test('cor fora da paleta, mesmo com nome de propriedade do array', () => {
    expect(sanear({ habitos: [{ id: 'h', cor: 'length' }] }).estado.habitos[0]?.cor).toBe('azul');
  });
});

describe('sanearApp: tarefas', () => {
  const completa = {
    id: 't1',
    listaId: 'l1',
    titulo: 'Pagar',
    notas: 'n',
    prazo: '2026-12-10',
    hora: '09:00',
    repeticao: { cada: 2, unidade: 'semana' },
    avisos: [1, 15],
    estrela: true,
    feita: true,
    criadaEm: 100,
    feitaEm: 200,
    subtarefas: [{ id: 's1', titulo: 'a', feita: true }, { id: 's2' }],
  };

  test('tarefa completa é mantida', () => {
    const { estado } = sanear(comLista({ tarefas: [completa] }));
    expect(estado.tarefas).toEqual([
      {
        ...completa,
        subtarefas: [
          { id: 's1', titulo: 'a', feita: true },
          { id: 's2', titulo: '', feita: false },
        ],
      },
    ]);
  });

  test('sem prazo zera hora, repetição e avisos', () => {
    const { estado } = sanear(
      comLista({
        tarefas: [
          { ...completa, prazo: null },
          { ...completa, id: 't2', prazo: '2026-02-30' },
        ],
      }),
    );
    expect(estado.tarefas).toHaveLength(2);
    for (const t of estado.tarefas) {
      expect(t.prazo).toBeNull();
      expect(t.hora).toBeNull();
      expect(t.repeticao).toBeNull();
      expect(t.avisos).toEqual([]);
    }
  });

  test('campos inválidos viram o padrão', () => {
    const { estado } = sanear(
      comLista({
        tarefas: [{ id: 't', titulo: 4, notas: 4, hora: 4, estrela: 'x', feita: 1, criadaEm: 'x', feitaEm: 'x' }],
      }),
    );
    expect(estado.tarefas).toEqual([
      {
        id: 't',
        listaId: 'l1',
        titulo: 'Tarefa',
        notas: '',
        prazo: null,
        hora: null,
        repeticao: null,
        avisos: [],
        estrela: false,
        feita: false,
        criadaEm: 0,
        feitaEm: null,
        subtarefas: [],
      },
    ]);
  });

  test('título vazio vira Tarefa; hora inválida com prazo vira nula', () => {
    const t = sanear(comLista({ tarefas: [{ id: 't', titulo: '', prazo: '2026-12-10', hora: '24:00' }] })).estado
      .tarefas[0];
    expect(t).toMatchObject({ titulo: 'Tarefa', hora: null, prazo: '2026-12-10' });
  });

  test('criadaEm e feitaEm numéricos', () => {
    const t = sanear(comLista({ tarefas: [{ id: 't', criadaEm: 5, feitaEm: 0 }] })).estado.tarefas[0];
    expect(t).toMatchObject({ criadaEm: 5, feitaEm: 0 });
    expect(sanear(comLista({ tarefas: [{ id: 't', criadaEm: NaN }] })).estado.tarefas[0]?.criadaEm).toBe(0);
    expect(sanear(comLista({ tarefas: [{ id: 't', criadaEm: Infinity }] })).estado.tarefas[0]?.criadaEm).toBe(0);
  });

  test('lista inexistente ou de tipo errado vai para a primeira', () => {
    const { estado } = sanear({
      listas: [
        { id: 'a', nome: 'A' },
        { id: 'b', nome: 'B' },
      ],
      tarefas: [{ id: '1', listaId: 'b' }, { id: '2', listaId: 'z' }, { id: '3', listaId: 9 }, { id: '4' }],
    });
    expect(estado.tarefas.map((t) => t.listaId)).toEqual(['b', 'a', 'a', 'a']);
  });

  test('sem listas, a tarefa vai para a lista padrão criada', () => {
    const { estado } = sanear({ tarefas: [{ id: '1', listaId: 'z' }] });
    expect(estado.tarefas[0]?.listaId).toBe('id-novo');
  });

  test('repetição segue o app: cada inteiro de 1 a 99 e unidade dia, semana, mes ou ano', () => {
    const rep = (repeticao: unknown) =>
      sanear(comLista({ tarefas: [{ id: 't', prazo: '2026-12-10', repeticao }] })).estado.tarefas[0]?.repeticao;
    expect(rep({ cada: 1, unidade: 'dia' })).toEqual({ cada: 1, unidade: 'dia' });
    expect(rep({ cada: 2, unidade: 'semana' })).toEqual({ cada: 2, unidade: 'semana' });
    expect(rep({ cada: 5, unidade: 'mes' })).toEqual({ cada: 5, unidade: 'mes' });
    expect(rep({ cada: 99, unidade: 'ano' })).toEqual({ cada: 99, unidade: 'ano' });
    expect(rep({ cada: 0, unidade: 'dia' })).toBeNull();
    expect(rep({ cada: 100, unidade: 'dia' })).toBeNull();
    expect(rep({ cada: 1.5, unidade: 'dia' })).toBeNull();
    expect(rep({ cada: 'x', unidade: 'dia' })).toBeNull();
    expect(rep({ cada: '3', unidade: 'dia' })).toBeNull();
    expect(rep({ cada: 1e15, unidade: 'dia' })).toBeNull();
    expect(rep({ cada: 1, unidade: 'x' })).toBeNull();
    expect(rep({ unidade: 'ano' })).toBeNull();
    expect(rep({ cada: 2 })).toBeNull();
    expect(rep({ cada: 2, unidade: 3 })).toBeNull();
    expect(rep(null)).toBeNull();
    expect(rep('x')).toBeNull();
    expect(rep([])).toBeNull();
  });

  test('avisos seguem o app: inteiros de 1 a 30, sem repetir, em ordem', () => {
    const av = (avisos: unknown) =>
      sanear(comLista({ tarefas: [{ id: 't', prazo: '2026-12-10', avisos }] })).estado.tarefas[0]?.avisos;
    expect(av([7, 0, 5, -1, 1.5, '3', null, 60, 1, 30, 31, 7])).toEqual([1, 5, 7, 30]);
    expect(av('x')).toEqual([]);
    expect(av(undefined)).toEqual([]);
  });

  test('subtarefas repetidas ou sem id são ignoradas com aviso', () => {
    const { estado, avisos } = sanear(
      comLista({ tarefas: [{ id: 't', subtarefas: [{ id: 's' }, { id: 's' }, 'x'] }] }),
    );
    expect(estado.tarefas[0]?.subtarefas).toEqual([{ id: 's', titulo: '', feita: false }]);
    expect(avisos).toEqual([AVISO('subtarefas'), AVISO('subtarefas')]);
  });
});

describe('sanearApp: registros, notas e pausas', () => {
  test('registro em texto, mesmo numérico, é recusado', () => {
    const { estado } = sanear({ registros: { h1: { '2026-12-10': '5', '2026-12-09': '0', '2026-12-08': 5 } } });
    expect(estado.registros).toEqual({ h1: { '2026-12-08': 5 } });
  });

  test('registros: feito, pulado e números não negativos em dias válidos', () => {
    const { estado } = sanear({
      registros: {
        h1: {
          '2026-12-10': 'feito',
          '2026-12-09': 'pulado',
          '2026-12-08': 3,
          '2026-12-07': 0,
          '2026-12-06': -1,
          '2026-12-05': 'talvez',
          '2026-12-04': NaN,
          '2026-12-03': null,
          '2026-02-30': 'feito',
          hoje: 'feito',
        },
        h2: 'x',
        h3: [],
        h4: {},
      },
    });
    expect(estado.registros).toEqual({
      h1: { '2026-12-10': 'feito', '2026-12-09': 'pulado', '2026-12-08': 3, '2026-12-07': 0 },
      h4: {},
    });
  });

  test('notas de hábito: só texto não vazio em dia válido', () => {
    const { estado } = sanear({
      notasHabito: { h1: { '2026-12-10': 'foi bem', '2026-12-09': '', '2026-12-08': 3, '2026-31-31': 'x' }, h2: 7 },
    });
    expect(estado.notasHabito).toEqual({ h1: { '2026-12-10': 'foi bem' } });
  });

  test('pausas: datas válidas, nome padrão, sem data ignorada sem aviso', () => {
    const { estado, avisos } = sanear({
      pausas: [
        { id: 'p1', nome: 'Férias', de: '2026-12-20', ate: '2027-01-05' },
        { id: 'p2', de: '2026-12-20', ate: '2026-12-21' },
        { id: 'p3', nome: '', de: '2026-12-20', ate: '2026-12-21' },
        { id: 'p4', nome: 'sem fim', de: '2026-12-20' },
        { id: 'p5', nome: 'sem início', ate: '2026-12-20' },
        { id: 'p6', nome: 'inválida', de: '2026-02-30', ate: '2026-12-20' },
      ],
    });
    expect(estado.pausas).toEqual([
      { id: 'p1', nome: 'Férias', de: '2026-12-20', ate: '2027-01-05' },
      { id: 'p2', nome: 'Pausa', de: '2026-12-20', ate: '2026-12-21' },
      { id: 'p3', nome: 'Pausa', de: '2026-12-20', ate: '2026-12-21' },
    ]);
    expect(avisos).toEqual([]);
  });

  test('pausas: datas invertidas viram o intervalo em ordem, como no app', () => {
    const { estado } = sanear({ pausas: [{ id: 'p', nome: 'Feriado', de: '2026-12-26', ate: '2026-12-24' }] });
    expect(estado.pausas).toEqual([{ id: 'p', nome: 'Feriado', de: '2026-12-24', ate: '2026-12-26' }]);
  });
});

// A entrada vem de JSON.parse: um literal `{ __proto__: ... }` no teste trocaria o protótipo em vez
// de criar o campo, como faz o arquivo de verdade.
describe('sanearApp: chave "__proto__" vinda de fora', () => {
  afterEach(() => {
    Reflect.deleteProperty(Object.prototype, '2026-01-01');
    Reflect.deleteProperty(Object.prototype, '0');
    Reflect.deleteProperty(Object.prototype, 'marcadosNoFim');
  });

  const dono = (mapa: object): unknown => Object.getOwnPropertyDescriptor(mapa, '__proto__')?.value;

  test('registros: o dono "__proto__" fica como campo comum e não vira o protótipo do mapa', () => {
    const { estado } = sanear(JSON.parse('{"registros":{"__proto__":{"2026-01-01":"feito"},"h1":{"2026-01-02":3}}}'));
    expect(Object.getPrototypeOf(estado.registros)).toBe(Object.prototype);
    expect(Object.hasOwn(estado.registros, '__proto__')).toBe(true);
    expect(dono(estado.registros)).toEqual({ '2026-01-01': 'feito' });
    expect(estado.registros['2026-01-01']).toBeUndefined();
    expect(estado.registros['h1']).toEqual({ '2026-01-02': 3 });
  });

  test('notasHabito: o mesmo vale para o outro mapa por dia', () => {
    const { estado } = sanear(JSON.parse('{"notasHabito":{"__proto__":{"2026-01-01":"nota"}}}'));
    expect(Object.getPrototypeOf(estado.notasHabito)).toBe(Object.prototype);
    expect(dono(estado.notasHabito)).toEqual({ '2026-01-01': 'nota' });
    expect(estado.notasHabito['2026-01-01']).toBeUndefined();
  });

  test('marcasRotina.porRotina: a rotina "__proto__" fica como campo comum', () => {
    const { estado } = sanear(JSON.parse('{"marcasRotina":{"data":"2026-01-01","porRotina":{"__proto__":["a"]}}}'));
    const { porRotina } = estado.marcasRotina;
    expect(Object.getPrototypeOf(porRotina)).toBe(Object.prototype);
    expect(Object.hasOwn(porRotina, '__proto__')).toBe(true);
    expect(dono(porRotina)).toEqual(['a']);
    expect(porRotina['0']).toBeUndefined();
  });

  test('campo desconhecido "__proto__" na raiz não empresta as chaves dele a extras', () => {
    const { estado } = sanear(JSON.parse('{"__proto__":{"marcadosNoFim":false}}'));
    expect(estado.extras['marcadosNoFim']).toBeUndefined();
    expect(Object.getPrototypeOf(estado.extras)).toBe(Object.prototype);
    expect(dono(estado.extras)).toEqual({ marcadosNoFim: false });
    expect(Object.hasOwn(Object.prototype, 'marcadosNoFim')).toBe(false);
  });

  test('campo "__proto__" nulo na raiz não tira o protótipo de extras', () => {
    const { estado } = sanear(JSON.parse('{"__proto__":null}'));
    expect(Object.getPrototypeOf(estado.extras)).toBe(Object.prototype);
    expect(Object.hasOwn(estado.extras, '__proto__')).toBe(true);
    expect(dono(estado.extras)).toBe(null);
  });
});

describe('estadoAppVazio e resumoApp', () => {
  test('cria a lista padrão com o id gerado', () => {
    const e = estadoAppVazio(() => 'abc');
    expect(e.listas).toEqual([{ id: 'abc', nome: 'Minhas tarefas' }]);
    expect(e.listaAtiva).toBe('abc');
    expect(e.versao).toBe(11);
    expect(resumoApp(e)).toEqual({ rotinas: 0, habitos: 0, registros: 0, listas: 1, tarefas: 0 });
  });

  test('só chama o gerador de id quando precisa', () => {
    let chamadas = 0;
    const g = () => `x${++chamadas}`;
    sanearApp({ listas: [{ id: 'a' }] }, g);
    expect(chamadas).toBe(0);
    sanearApp({}, g);
    expect(chamadas).toBe(1);
  });

  test('resumo conta cada coleção e soma os registros de todos os hábitos', () => {
    const { estado } = sanear({
      rotinas: [{ id: 'r1' }, { id: 'r2' }],
      habitos: [{ id: 'h1' }, { id: 'h2' }, { id: 'h3' }],
      registros: { h1: { '2026-12-10': 'feito', '2026-12-09': 2 }, h2: { '2026-12-10': 'pulado' } },
      listas: [{ id: 'l1' }, { id: 'l2' }],
      tarefas: [{ id: 't1' }, { id: 't2' }, { id: 't3' }, { id: 't4' }],
    });
    expect(resumoApp(estado)).toEqual({ rotinas: 2, habitos: 3, registros: 3, listas: 2, tarefas: 4 });
  });
});

describe('lerBackupApp', () => {
  test.each(['', '   ', '\n\t '])('texto vazio %j', (entrada) => {
    expect(lerBackupApp(entrada, gerar)).toEqual({ ok: false, motivo: 'vazio' });
  });

  test.each(['{', 'abc', '{"a":'])('JSON inválido %j', (entrada) => {
    expect(lerBackupApp(entrada, gerar)).toEqual({ ok: false, motivo: 'ilegivel' });
  });

  test.each(['[]', '[1]', '42', '"texto"', 'null', 'true'])('JSON que não é objeto %s', (entrada) => {
    expect(lerBackupApp(entrada, gerar)).toEqual({ ok: false, motivo: 'ilegivel' });
  });

  test.each(['{}', '{"versao":11}', '{"rotinas":"x","habitos":{},"listas":null,"tarefas":1}', '{"outra":[]}'])(
    'sem coleções %s',
    (entrada) => {
      expect(lerBackupApp(entrada, gerar)).toEqual({ ok: false, motivo: 'nao-e-backup' });
    },
  );

  test('versão mais nova é recusada', () => {
    expect(lerBackupApp('{"versao":12,"tarefas":[]}', gerar)).toEqual({ ok: false, motivo: 'versao-mais-nova' });
    expect(lerBackupApp('{"versao":99,"habitos":[]}', gerar)).toEqual({ ok: false, motivo: 'versao-mais-nova' });
  });

  test('versão igual, menor, ausente ou de tipo errado é aceita', () => {
    for (const versao of ['11', '10', '1', '"12"', 'null']) {
      expect(lerBackupApp(`{"versao":${versao},"tarefas":[]}`, gerar).ok).toBe(true);
    }
    expect(lerBackupApp('{"tarefas":[]}', gerar).ok).toBe(true);
  });

  test('qualquer uma das quatro coleções basta', () => {
    for (const c of ['rotinas', 'habitos', 'listas', 'tarefas']) {
      expect(lerBackupApp(`{"${c}":[]}`, gerar).ok).toBe(true);
    }
  });

  test('sucesso devolve o estado saneado e os avisos', () => {
    const json = JSON.stringify({
      versao: 11,
      listas: [{ id: 'l1', nome: 'A' }, { nome: 'x' }],
      tarefas: [{ id: 't', titulo: 'Oi' }],
      aba: 'x',
    });
    const r = lerBackupApp(`  ${json}\n`, gerar);
    expect(r).toMatchObject({
      ok: true,
      avisos: [AVISO('listas')],
      estado: { listas: [{ id: 'l1', nome: 'A' }], extras: { aba: 'x' } },
    });
    if (r.ok) expect(r.estado.tarefas.map((t) => t.titulo)).toEqual(['Oi']);
  });
});

describe('gerarBackupApp', () => {
  test('ida e volta mantém o estado e os extras', () => {
    const original = sanear({
      aba: 'habitos',
      ordemTarefas: ['t1'],
      lembretes: { x: [1, 2] },
      rotinas: [
        {
          id: 'r1',
          nome: 'M',
          diasDaSemana: [1],
          itens: [{ id: 'i1', tipo: 'item', texto: 'a', hora: '07:00', habitoId: 'h1' }],
        },
      ],
      rotinaAtiva: 'r1',
      rotinaDoDiaEm: '2026-12-10',
      marcasRotina: { data: '2026-12-10', porRotina: { r1: ['i1'] } },
      habitos: [
        { id: 'h1', nome: 'Água', cor: 'ciano', tipo: 'numero', unidade: 'copos', meta: 8, diasDaSemana: [1, 2] },
      ],
      registros: { h1: { '2026-12-10': 5 } },
      notasHabito: { h1: { '2026-12-10': 'ok' } },
      pausas: [{ id: 'p1', nome: 'Férias', de: '2026-12-20', ate: '2026-12-30' }],
      listas: [
        { id: 'l1', nome: 'A' },
        { id: 'l2', nome: 'B' },
      ],
      listaAtiva: 'l2',
      tarefas: [
        {
          id: 't1',
          listaId: 'l2',
          titulo: 'x',
          prazo: '2026-12-10',
          hora: '10:00',
          repeticao: { cada: 1, unidade: 'dia' },
          avisos: [5],
          subtarefas: [{ id: 's', titulo: 'y', feita: true }],
        },
      ],
    }).estado;
    const texto = gerarBackupApp(original);
    expect(lerBackupApp(texto, gerar)).toEqual({ ok: true, estado: original, avisos: [] });
    expect(JSON.parse(texto)).toMatchObject({
      aba: 'habitos',
      ordemTarefas: ['t1'],
      lembretes: { x: [1, 2] },
      versao: 11,
    });
    expect(JSON.parse(texto)).not.toHaveProperty('extras');
  });

  test('o estado vence um extra de mesmo nome', () => {
    const estado = { ...estadoAppVazio(gerar), extras: { versao: 3, tarefas: 'x' } };
    expect(JSON.parse(gerarBackupApp(estado))).toMatchObject({ versao: 11, tarefas: [] });
  });
});
