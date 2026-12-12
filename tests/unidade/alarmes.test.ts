import { describe, expect, it } from 'vitest';
import {
  agendadosNaJanela,
  criarAlarme,
  disparosDevidos,
  editarAlarme,
  excluirAlarme,
  ligarAlarme,
  proximoAlarme,
} from '../../src/nucleo/alarmes.ts';
import { estadoWebVazio, type Alarme, type EstadoWeb, type Evento } from '../../src/nucleo/web.ts';

// 2026-12-11 é sexta (5), 12-12 sábado (6), 12-13 domingo (0), 12-14 segunda (1).
const alarme = (id: string, extra: Partial<Alarme> = {}): Alarme => ({
  id,
  rotulo: `Alarme ${id}`,
  hora: '07:00',
  dias: [],
  data: null,
  ligado: true,
  ...extra,
});
const evento = (id: string, extra: Partial<Evento> = {}): Evento => ({
  id,
  titulo: `Evento ${id}`,
  data: '2026-12-11',
  inicio: '10:00',
  fim: null,
  local: '',
  notas: '',
  repete: 'nao',
  alarmeMin: 15,
  cor: 'azul',
  ...extra,
});
const web = (alarmes: Alarme[] = [], eventos: Evento[] = []): EstadoWeb => ({ ...estadoWebVazio(), alarmes, eventos });
const em = (dia: string, h: number, m = 0) => ({ dia, minutos: h * 60 + m });

describe('disparos de alarmes', () => {
  it('alarme semanal dispara só nos dias marcados e só dentro da janela', () => {
    const w = web([alarme('a', { dias: [1, 5] })]);
    const d = disparosDevidos(w, em('2026-12-11', 6, 59), em('2026-12-11', 7, 0));
    expect(d).toEqual([
      {
        id: 'alarme:a:2026-12-11:07:00',
        titulo: 'Alarme a',
        texto: 'Alarme das 07:00',
        origem: 'alarme',
        origemId: 'a',
        unico: false,
      },
    ]);
    expect(disparosDevidos(w, em('2026-12-12', 6, 59), em('2026-12-12', 7, 0))).toEqual([]);
  });

  it('a janela exclui o início e inclui o fim: janelas seguidas não repetem nem perdem', () => {
    const w = web([alarme('a', { dias: [5] })]);
    expect(disparosDevidos(w, em('2026-12-11', 7, 0), em('2026-12-11', 7, 1))).toEqual([]);
    expect(disparosDevidos(w, em('2026-12-11', 6, 58), em('2026-12-11', 6, 59))).toEqual([]);
    expect(disparosDevidos(w, em('2026-12-11', 6, 59), em('2026-12-11', 7, 0))).toHaveLength(1);
  });

  it('janela vazia ou invertida não dispara nada', () => {
    const w = web([alarme('a', { dias: [5] })]);
    expect(disparosDevidos(w, em('2026-12-11', 7, 0), em('2026-12-11', 7, 0))).toEqual([]);
    expect(disparosDevidos(w, em('2026-12-11', 8, 0), em('2026-12-11', 7, 0))).toEqual([]);
  });

  it('alarme de data única dispara só nela e fica marcado como único', () => {
    const w = web([alarme('u', { data: '2026-12-12', hora: '09:30' })]);
    const [d] = disparosDevidos(w, em('2026-12-12', 9, 29), em('2026-12-12', 9, 30));
    expect(d).toMatchObject({ id: 'alarme:u:2026-12-12:09:30', unico: true });
    expect(disparosDevidos(w, em('2026-12-11', 9, 29), em('2026-12-11', 9, 30))).toEqual([]);
  });

  it('alarme sem dias e sem data nunca dispara; desligado também não', () => {
    const w = web([alarme('x'), alarme('y', { dias: [5], ligado: false })]);
    expect(disparosDevidos(w, em('2026-12-11', 6, 0), em('2026-12-11', 8, 0))).toEqual([]);
  });

  it('janela que atravessa a meia-noite pega os dois dias, em ordem de horário', () => {
    const w = web([
      alarme('b', { dias: [6], hora: '00:10' }),
      alarme('a', { dias: [5], hora: '23:50' }),
      alarme('c', { dias: [6], hora: '00:05' }),
    ]);
    const d = disparosDevidos(w, em('2026-12-11', 23, 45), em('2026-12-12', 0, 10));
    expect(d.map((x) => x.id)).toEqual([
      'alarme:a:2026-12-11:23:50',
      'alarme:c:2026-12-12:00:05',
      'alarme:b:2026-12-12:00:10',
    ]);
  });

  it('janela longa varre no máximo 9 dias (o inicial e 8 depois)', () => {
    const w = web([alarme('a', { dias: [0, 1, 2, 3, 4, 5, 6] })]);
    const d = disparosDevidos(w, em('2026-12-01', 0, 0), em('2026-12-30', 23, 59));
    expect(d).toHaveLength(9);
  });
});

describe('disparos de eventos', () => {
  it('dispara alarmeMin antes do início, com título e texto', () => {
    const w = web([], [evento('e')]);
    const d = disparosDevidos(w, em('2026-12-11', 9, 44), em('2026-12-11', 9, 45));
    expect(d).toEqual([
      {
        id: 'evento:e:2026-12-11',
        titulo: 'Evento e',
        texto: 'Começa às 10:00 (em 15 min)',
        origem: 'evento',
        origemId: 'e',
        unico: false,
      },
    ]);
    expect(disparosDevidos(w, em('2026-12-11', 9, 45), em('2026-12-11', 9, 46))).toEqual([]);
  });

  it('alarmeMin 0 avisa na hora do início', () => {
    const w = web([], [evento('e', { alarmeMin: 0 })]);
    const [d] = disparosDevidos(w, em('2026-12-11', 9, 59), em('2026-12-11', 10, 0));
    expect(d?.texto).toBe('Começa às 10:00');
  });

  it('evento sem hora ou sem alarme não alarma', () => {
    const w = web([], [evento('a', { inicio: null }), evento('b', { alarmeMin: null })]);
    expect(disparosDevidos(w, em('2026-12-11', 0, 0), em('2026-12-11', 23, 59))).toEqual([]);
  });

  it('evento que repete dispara em cada ocorrência, com id por data', () => {
    const w = web([], [evento('d', { repete: 'diaria', data: '2026-12-01' })]);
    const d = disparosDevidos(w, em('2026-12-11', 9, 0), em('2026-12-12', 9, 59));
    expect(d.map((x) => x.id)).toEqual(['evento:d:2026-12-11', 'evento:d:2026-12-12']);
  });

  it('alarme que cai no dia anterior ao evento é encontrado', () => {
    const w = web([], [evento('m', { data: '2026-12-12', inicio: '00:30', alarmeMin: 60 })]);
    const [d] = disparosDevidos(w, em('2026-12-11', 23, 29), em('2026-12-11', 23, 30));
    expect(d?.id).toBe('evento:m:2026-12-12');
  });

  it('alarme de vários dias antes também é encontrado', () => {
    const w = web([], [evento('s', { data: '2026-12-14', inicio: '08:00', alarmeMin: 2 * 1440 })]);
    const d = disparosDevidos(w, em('2026-12-11', 7, 59), em('2026-12-12', 8, 0));
    expect(d.map((x) => x.id)).toEqual(['evento:s:2026-12-14']);
  });
});

describe('próximo alarme', () => {
  it('devolve o primeiro entre alarmes e eventos, com dia e hora do aviso', () => {
    const w = web([alarme('a', { dias: [6], hora: '06:00' })], [evento('e', { data: '2026-12-11', inicio: '18:00' })]);
    expect(proximoAlarme(w, em('2026-12-11', 12, 0))).toEqual({
      dia: '2026-12-11',
      hora: '17:45',
      titulo: 'Evento e',
      origem: 'evento',
    });
    expect(proximoAlarme(w, em('2026-12-11', 18, 0))).toEqual({
      dia: '2026-12-12',
      hora: '06:00',
      titulo: 'Alarme a',
      origem: 'alarme',
    });
  });

  it('a hora de agora não conta e depois de 7 dias não há nada', () => {
    const w = web([alarme('a', { dias: [5], hora: '12:00' })]);
    expect(proximoAlarme(w, em('2026-12-11', 12, 0))?.dia).toBe('2026-12-18');
    expect(proximoAlarme(web(), em('2026-12-11', 12, 0))).toBeNull();
    const longe = web([alarme('u', { data: '2026-12-30' })]);
    expect(proximoAlarme(longe, em('2026-12-11', 12, 0))).toBeNull();
  });

  it('agendadosNaJanela traz o horário absoluto ordenado', () => {
    const w = web([alarme('a', { dias: [5], hora: '08:00' }), alarme('b', { dias: [5], hora: '07:00' })]);
    expect(agendadosNaJanela(w, em('2026-12-11', 0, 0), em('2026-12-11', 23, 0)).map((a) => a.abs)).toEqual([420, 480]);
  });
});

describe('mudanças na lista', () => {
  it('cria alarme normalizando rótulo, dias e data, sem mutar o antigo', () => {
    const antes = web();
    const depois = criarAlarme(antes, 'n', {
      rotulo: '  Acordar ',
      hora: '06:30',
      dias: [5, 1, 1, 9, -1, 2.5],
      data: 'x',
    });
    expect(depois.alarmes).toEqual([
      { id: 'n', rotulo: 'Acordar', hora: '06:30', dias: [1, 5], data: null, ligado: true },
    ]);
    expect(antes.alarmes).toEqual([]);
  });

  it('mantém sábado (6) e domingo (0) nos dias do alarme', () => {
    const depois = criarAlarme(web(), 'n', { rotulo: 'Feira', hora: '08:00', dias: [6, 0, 7], data: null });
    expect(depois.alarmes[0]?.dias).toEqual([0, 6]);
  });

  it('rótulo vazio vira "Alarme" e data válida é mantida', () => {
    const depois = criarAlarme(web(), 'n', { rotulo: ' ', hora: '06:30', dias: [], data: '2026-12-12' });
    expect(depois.alarmes[0]).toMatchObject({ rotulo: 'Alarme', data: '2026-12-12' });
  });

  it('hora inválida ou id repetido não criam nada', () => {
    const base = web([alarme('a')]);
    expect(criarAlarme(base, 'n', { rotulo: '', hora: '25:00', dias: [], data: null })).toBe(base);
    expect(criarAlarme(base, 'a', { rotulo: '', hora: '10:00', dias: [], data: null })).toBe(base);
  });

  it('id novo entra no fim da lista que já tem alarmes', () => {
    const base = web([alarme('a')]);
    const depois = criarAlarme(base, 'n', { rotulo: 'Novo', hora: '10:00', dias: [], data: null });
    expect(depois.alarmes.map((a) => a.id)).toEqual(['a', 'n']);
  });

  it('edita só o alarme escolhido', () => {
    const base = web([alarme('a'), alarme('b')]);
    const novo = editarAlarme(base, 'b', { rotulo: 'Remédio', hora: '21:00', dias: [3, 0], data: null });
    expect(novo.alarmes[0]).toBe(base.alarmes[0]);
    expect(novo.alarmes[1]).toEqual({
      id: 'b',
      rotulo: 'Remédio',
      hora: '21:00',
      dias: [0, 3],
      data: null,
      ligado: true,
    });
  });

  it('editar apara os espaços do rótulo', () => {
    const base = web([alarme('a')]);
    const novo = editarAlarme(base, 'a', { rotulo: '  Remédio ', hora: '21:00', dias: [], data: null });
    expect(novo.alarmes[0]?.rotulo).toBe('Remédio');
  });

  it('editar com rótulo vazio, data válida, hora inválida ou id inexistente', () => {
    const base = web([alarme('a')]);
    expect(
      editarAlarme(base, 'a', { rotulo: '', hora: '08:00', dias: [], data: '2026-12-12' }).alarmes[0],
    ).toMatchObject({
      rotulo: 'Alarme',
      data: '2026-12-12',
    });
    expect(editarAlarme(base, 'a', { rotulo: '', hora: '8h', dias: [], data: null })).toBe(base);
    expect(editarAlarme(base, 'z', { rotulo: '', hora: '08:00', dias: [], data: null })).toBe(base);
  });

  it('liga e desliga; sem efeito devolve o mesmo estado', () => {
    const base = web([alarme('a'), alarme('b', { ligado: false })]);
    expect(ligarAlarme(base, 'a', false).alarmes.map((a) => a.ligado)).toEqual([false, false]);
    expect(ligarAlarme(base, 'b', true).alarmes.map((a) => a.ligado)).toEqual([true, true]);
    const dois = web([alarme('a'), alarme('b')]);
    expect(ligarAlarme(dois, 'a', false).alarmes.map((a) => a.ligado)).toEqual([false, true]);
    expect(ligarAlarme(base, 'a', true)).toBe(base);
    expect(ligarAlarme(base, 'z', true)).toBe(base);
  });

  it('exclui; id inexistente devolve o mesmo estado', () => {
    const base = web([alarme('a'), alarme('b')]);
    expect(excluirAlarme(base, 'a').alarmes.map((a) => a.id)).toEqual(['b']);
    expect(excluirAlarme(base, 'z')).toBe(base);
  });
});
