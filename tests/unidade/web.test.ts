import { describe, expect, test } from 'vitest';
import { CORES_NOTA, HORIZONTES, REPETICOES, VERSAO_WEB, estadoWebVazio, sanearWeb } from '../../src/nucleo/web.ts';

const vazio = {
  versao: 1,
  notas: [],
  eventos: [],
  diario: {},
  metas: [],
  revisoes: {},
  alarmes: [],
  sessoesFoco: [],
  visao: { frase: '', direcao: '', secoes: [] },
};
const evento = (extra: Record<string, unknown>) =>
  sanearWeb({ eventos: [{ id: 'e', data: '2026-12-10', ...extra }] }).eventos[0];
const alarme = (extra: Record<string, unknown>) =>
  sanearWeb({ alarmes: [{ id: 'a', hora: '06:30', ...extra }] }).alarmes[0];
const meta = (extra: Record<string, unknown>) => sanearWeb({ metas: [{ id: 'm', ...extra }] }).metas[0];
const nota = (extra: Record<string, unknown>) => sanearWeb({ notas: [{ id: 'n', ...extra }] }).notas[0];

describe('constantes', () => {
  test('valores', () => {
    expect(VERSAO_WEB).toBe(1);
    expect(CORES_NOTA).toEqual(['padrao', 'vermelho', 'laranja', 'amarelo', 'verde', 'ciano', 'azul', 'roxo', 'rosa']);
    expect(REPETICOES).toEqual(['nao', 'diaria', 'semanal', 'mensal', 'anual']);
    expect(HORIZONTES).toEqual(['ano', 'trimestre', 'mes', 'semana']);
  });
});

describe('sanearWeb: entrada e coleções', () => {
  test.each([null, undefined, 3, 'x', true, [], [1]])('entrada não objeto %j', (entrada) => {
    expect(sanearWeb(entrada)).toEqual(vazio);
  });

  test('coleções de tipo errado', () => {
    expect(
      sanearWeb({
        notas: 'x',
        eventos: {},
        diario: [],
        metas: 3,
        revisoes: 'x',
        alarmes: null,
        sessoesFoco: true,
        visao: 'x',
        versao: 9,
      }),
    ).toEqual(vazio);
  });

  test('estadoWebVazio', () => {
    expect(estadoWebVazio()).toEqual(vazio);
  });

  test('itens sem id, não objeto e repetidos são ignorados', () => {
    const itens = [{ id: 'a' }, { titulo: 'x' }, { id: '' }, { id: 4 }, null, 'x', [], { id: 'a' }, { id: 'b' }];
    const com = (campos: Record<string, unknown>) =>
      itens.map((i) => (i !== null && typeof i === 'object' && !Array.isArray(i) ? { ...i, ...campos } : i));
    const ids = (lista: { id: string }[]) => lista.map((i) => i.id);
    expect(ids(sanearWeb({ notas: itens }).notas)).toEqual(['a', 'b']);
    expect(ids(sanearWeb({ metas: itens }).metas)).toEqual(['a', 'b']);
    expect(ids(sanearWeb({ sessoesFoco: itens }).sessoesFoco)).toEqual(['a', 'b']);
    expect(ids(sanearWeb({ eventos: com({ data: '2026-12-10' }) }).eventos)).toEqual(['a', 'b']);
    expect(ids(sanearWeb({ alarmes: com({ hora: '07:00' }) }).alarmes)).toEqual(['a', 'b']);
  });
});

describe('sanearWeb: notas', () => {
  test('nota completa', () => {
    expect(
      sanearWeb({
        notas: [
          {
            id: 'n1',
            titulo: 'T',
            texto: 'x',
            checklist: [{ id: 'c1', texto: 'a', feito: true }, { id: 'c2' }, { texto: 'sem id' }],
            cor: 'roxo',
            fixada: true,
            arquivada: true,
            etiquetas: ['a', 3, 'b'],
            criadaEm: 10,
            editadaEm: 20,
          },
        ],
      }).notas,
    ).toEqual([
      {
        id: 'n1',
        titulo: 'T',
        texto: 'x',
        checklist: [
          { id: 'c1', texto: 'a', feito: true },
          { id: 'c2', texto: '', feito: false },
        ],
        cor: 'roxo',
        fixada: true,
        arquivada: true,
        etiquetas: ['a', 'b'],
        criadaEm: 10,
        editadaEm: 20,
      },
    ]);
  });

  test('campos inválidos viram o padrão', () => {
    expect(
      nota({
        titulo: 1,
        texto: 2,
        checklist: 'x',
        cor: 'preto',
        fixada: 'sim',
        arquivada: 1,
        etiquetas: 'x',
        criadaEm: 'x',
        editadaEm: NaN,
      }),
    ).toEqual({
      id: 'n',
      titulo: '',
      texto: '',
      checklist: null,
      cor: 'padrao',
      fixada: false,
      arquivada: false,
      etiquetas: [],
      criadaEm: 0,
      editadaEm: 0,
    });
  });

  test('checklist vazio é diferente de ausente; cor de tipo errado vira padrao', () => {
    expect(nota({ checklist: [], cor: 5 })).toMatchObject({ checklist: [], cor: 'padrao' });
    expect(nota({ checklist: null })?.checklist).toBeNull();
    expect(nota({})?.checklist).toBeNull();
  });

  test.each(CORES_NOTA)('cor %s é mantida', (cor) => {
    expect(nota({ cor })?.cor).toBe(cor);
  });

  test('criadaEm e editadaEm numéricos, inclusive zero e negativo', () => {
    expect(nota({ criadaEm: -5, editadaEm: 0 })).toMatchObject({ criadaEm: -5, editadaEm: 0 });
    expect(nota({ criadaEm: Infinity })?.criadaEm).toBe(0);
  });
});

describe('sanearWeb: eventos', () => {
  test('evento completo', () => {
    const completo = {
      id: 'e1',
      titulo: 'Reunião',
      data: '2026-12-10',
      inicio: '09:00',
      fim: '10:30',
      local: 'Sala',
      notas: 'n',
      repete: 'semanal',
      alarmeMin: 15,
      cor: 'verde',
    };
    expect(sanearWeb({ eventos: [completo] }).eventos).toEqual([completo]);
  });

  test('padrões', () => {
    expect(
      sanearWeb({
        eventos: [
          {
            id: 'e',
            titulo: '',
            data: '2026-12-10',
            inicio: 'x',
            fim: '10:00',
            local: 1,
            notas: 2,
            repete: 'sempre',
            alarmeMin: 'x',
            cor: 'preto',
          },
        ],
      }).eventos,
    ).toEqual([
      {
        id: 'e',
        titulo: 'Evento',
        data: '2026-12-10',
        inicio: null,
        fim: null,
        local: '',
        notas: '',
        repete: 'nao',
        alarmeMin: null,
        cor: 'azul',
      },
    ]);
  });

  test('filtros: evento sem data ou com data inválida é descartado', () => {
    const r = sanearWeb({
      eventos: [
        { id: 'a' },
        { id: 'b', data: '2026-02-30' },
        { id: 'c', data: 20261210 },
        { id: 'd', data: '2026-12-10' },
      ],
    });
    expect(r.eventos.map((e) => e.id)).toEqual(['d']);
  });

  test('fim só vale com início válido; fim inválido vira nulo', () => {
    expect(evento({ inicio: '09:00', fim: '10:00' })).toMatchObject({ inicio: '09:00', fim: '10:00' });
    expect(evento({ inicio: undefined, fim: '10:00' })).toMatchObject({ inicio: null, fim: null });
    expect(evento({ inicio: '09:00', fim: '25:00' })).toMatchObject({ inicio: '09:00', fim: null });
    expect(evento({ inicio: '09:00' })).toMatchObject({ fim: null });
  });

  test('alarmeMin: zero e positivos valem, negativo e não número viram nulo', () => {
    expect(evento({ alarmeMin: 0 })?.alarmeMin).toBe(0);
    expect(evento({ alarmeMin: 30 })?.alarmeMin).toBe(30);
    expect(evento({ alarmeMin: -1 })?.alarmeMin).toBeNull();
    expect(evento({ alarmeMin: '5' })?.alarmeMin).toBeNull();
    expect(evento({})?.alarmeMin).toBeNull();
  });

  test.each(REPETICOES)('repetição %s é mantida', (repete) => {
    expect(evento({ repete })?.repete).toBe(repete);
  });

  test('cor de evento válida e de tipo errado', () => {
    expect(evento({ cor: 'rosa' })?.cor).toBe('rosa');
    expect(evento({ cor: 7 })?.cor).toBe('azul');
  });
});

describe('sanearWeb: diário', () => {
  test('entradas válidas e descartes', () => {
    const { diario } = sanearWeb({
      diario: {
        '2026-12-10': { entregue: 'a', otimizado: 'b', texto: 'c', humor: 4, editadaEm: 7 },
        '2026-12-09': { humor: 1 },
        '2026-12-08': { humor: 5 },
        '2026-02-30': { texto: 'x' },
        hoje: { texto: 'x' },
        '2026-12-07': 'x',
        '2026-12-06': [],
        '2026-12-05': null,
      },
    });
    expect(diario).toEqual({
      '2026-12-10': { dia: '2026-12-10', entregue: 'a', otimizado: 'b', texto: 'c', humor: 4, editadaEm: 7 },
      '2026-12-09': { dia: '2026-12-09', entregue: '', otimizado: '', texto: '', humor: 1, editadaEm: 0 },
      '2026-12-08': { dia: '2026-12-08', entregue: '', otimizado: '', texto: '', humor: 5, editadaEm: 0 },
    });
  });

  test.each([0, 6, -1, 2.5, '3', null, NaN, Infinity, undefined])('humor fora de 1..5 (%j) vira nulo', (humor) => {
    expect(sanearWeb({ diario: { '2026-12-10': { humor } } }).diario['2026-12-10']?.humor).toBeNull();
  });

  test.each([1, 2, 3, 4, 5])('humor %i é mantido', (humor) => {
    expect(sanearWeb({ diario: { '2026-12-10': { humor } } }).diario['2026-12-10']?.humor).toBe(humor);
  });

  test('campos de texto inválidos viram vazio', () => {
    const r = sanearWeb({ diario: { '2026-12-10': { entregue: 1, otimizado: 2, texto: 3, editadaEm: 'x' } } });
    expect(r.diario['2026-12-10']).toEqual({
      dia: '2026-12-10',
      entregue: '',
      otimizado: '',
      texto: '',
      humor: null,
      editadaEm: 0,
    });
  });
});

describe('sanearWeb: metas', () => {
  test('meta completa', () => {
    const completa = {
      id: 'm1',
      titulo: 'Ler',
      horizonte: 'ano',
      periodo: '2026',
      progresso: 40,
      feita: true,
      notas: 'n',
      criadaEm: 5,
    };
    expect(sanearWeb({ metas: [completa] }).metas).toEqual([completa]);
  });

  test('padrões', () => {
    expect(
      meta({ titulo: '', horizonte: 'década', periodo: 1, progresso: 'x', feita: 'sim', notas: 2, criadaEm: 'x' }),
    ).toEqual({
      id: 'm',
      titulo: 'Meta',
      horizonte: 'mes',
      periodo: '',
      progresso: 0,
      feita: false,
      notas: '',
      criadaEm: 0,
    });
  });

  test.each(HORIZONTES)('horizonte %s é mantido', (horizonte) => {
    expect(meta({ horizonte })?.horizonte).toBe(horizonte);
  });

  test('progresso é limitado a 0..100 e arredondado', () => {
    const p = (progresso: unknown) => meta({ progresso })?.progresso;
    expect(p(-10)).toBe(0);
    expect(p(0)).toBe(0);
    expect(p(100)).toBe(100);
    expect(p(150)).toBe(100);
    expect(p(33.4)).toBe(33);
    expect(p(33.5)).toBe(34);
    expect(p(99.6)).toBe(100);
    expect(p(NaN)).toBe(0);
    expect(p(undefined)).toBe(0);
  });
});

describe('sanearWeb: revisões', () => {
  test('semana válida mantida, inválida descartada', () => {
    const { revisoes } = sanearWeb({
      revisoes: {
        '2026-W50': { bem: 'a', melhorar: 'b', foco: 'c', editadaEm: 9 },
        '2026-W01': {},
        '2026-W5': { bem: 'x' },
        '26-W50': { bem: 'x' },
        '2026-50': { bem: 'x' },
        'x2026-W50': { bem: 'x' },
        '2026-W50x': { bem: 'x' },
        '2026-W51': 'x',
        '2026-W52': [],
        '2026-W53': null,
      },
    });
    expect(revisoes).toEqual({
      '2026-W50': { semana: '2026-W50', bem: 'a', melhorar: 'b', foco: 'c', editadaEm: 9 },
      '2026-W01': { semana: '2026-W01', bem: '', melhorar: '', foco: '', editadaEm: 0 },
    });
  });

  test('campos inválidos viram o padrão', () => {
    const r = sanearWeb({ revisoes: { '2026-W50': { bem: 1, melhorar: 2, foco: 3, editadaEm: 'x' } } });
    expect(r.revisoes['2026-W50']).toEqual({ semana: '2026-W50', bem: '', melhorar: '', foco: '', editadaEm: 0 });
  });
});

describe('sanearWeb: alarmes', () => {
  test('alarme completo', () => {
    const completo = { id: 'a1', rotulo: 'Acordar', hora: '06:30', dias: [1, 2, 3], data: '2026-12-10', ligado: false };
    expect(sanearWeb({ alarmes: [completo] }).alarmes).toEqual([completo]);
  });

  test('padrões: ligado, rótulo, sem dias nem data', () => {
    expect(alarme({ rotulo: '', dias: 'x', data: '2026-02-30' })).toEqual({
      id: 'a',
      rotulo: 'Alarme',
      hora: '06:30',
      dias: [],
      data: null,
      ligado: true,
    });
  });

  test('ligado só é falso quando é exatamente false', () => {
    expect(alarme({ ligado: false })?.ligado).toBe(false);
    expect(alarme({ ligado: true })?.ligado).toBe(true);
    expect(alarme({ ligado: 0 })?.ligado).toBe(true);
    expect(alarme({ ligado: null })?.ligado).toBe(true);
    expect(alarme({})?.ligado).toBe(true);
  });

  test('alarme sem hora ou com hora inválida é descartado', () => {
    const r = sanearWeb({
      alarmes: [
        { id: 'a' },
        { id: 'b', hora: '24:00' },
        { id: 'c', hora: 630 },
        { id: 'd', hora: '6:30' },
        { id: 'e', hora: '06:30' },
      ],
    });
    expect(r.alarmes.map((a) => a.id)).toEqual(['e']);
  });

  test('dias: só 0..6 inteiros, sem repetir, ordenados', () => {
    expect(alarme({ dias: [6, 0, 3, 3, 7, -1, 2.5, '1', null] })?.dias).toEqual([0, 3, 6]);
  });
});

describe('sanearWeb: sessões de foco', () => {
  test('sessão completa e padrões', () => {
    expect(
      sanearWeb({
        sessoesFoco: [
          { id: 's1', inicio: 1000, minutos: 25, rotulo: 'Estudo' },
          { id: 's2', inicio: 'x', minutos: 'x', rotulo: 3 },
        ],
      }).sessoesFoco,
    ).toEqual([
      { id: 's1', inicio: 1000, minutos: 25, rotulo: 'Estudo' },
      { id: 's2', inicio: 0, minutos: 0, rotulo: '' },
    ]);
  });

  test('minutos limitados a 0..1440 sem arredondar', () => {
    const m = (minutos: unknown) => sanearWeb({ sessoesFoco: [{ id: 's', minutos }] }).sessoesFoco[0]?.minutos;
    expect(m(-5)).toBe(0);
    expect(m(0)).toBe(0);
    expect(m(25.5)).toBe(25.5);
    expect(m(1440)).toBe(1440);
    expect(m(5000)).toBe(1440);
    expect(m(Infinity)).toBe(0);
  });
});

describe('sanearWeb: visão', () => {
  test('visão completa', () => {
    expect(
      sanearWeb({
        visao: {
          frase: 'F',
          direcao: 'D',
          secoes: [
            { id: 's1', titulo: 'Saúde', itens: ['a', 2, 'b'] },
            { id: 's2', titulo: '', itens: 'x' },
            { id: 's3' },
            { titulo: 'sem id' },
          ],
        },
      }).visao,
    ).toEqual({
      frase: 'F',
      direcao: 'D',
      secoes: [
        { id: 's1', titulo: 'Saúde', itens: ['a', 'b'] },
        { id: 's2', titulo: 'Seção', itens: [] },
        { id: 's3', titulo: 'Seção', itens: [] },
      ],
    });
  });

  test.each([null, 'x', 4, [], undefined])('visão %j vira vazia', (visao) => {
    expect(sanearWeb({ visao }).visao).toEqual({ frase: '', direcao: '', secoes: [] });
  });

  test('frase e direção de tipo errado viram vazias; seções de tipo errado, lista vazia', () => {
    expect(sanearWeb({ visao: { frase: 1, direcao: 2, secoes: 'x' } }).visao).toEqual({
      frase: '',
      direcao: '',
      secoes: [],
    });
  });
});
