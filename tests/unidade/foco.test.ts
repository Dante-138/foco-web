import { describe, expect, it } from 'vitest';
import {
  PREDEFINICOES,
  comecarTimer,
  concluirTimer,
  decorridoMs,
  escolherPredefinicao,
  formatarMinutos,
  formatarRelogio,
  iniciarTimer,
  minutosFocadosNaSemana,
  minutosFocadosNoDia,
  pausarTimer,
  registrarSessao,
  restanteMs,
  retomarTimer,
  sessoesDoDia,
  terminou,
  timerInicial,
  timerOcioso,
  zerarTimer,
} from '../../src/nucleo/foco.ts';
import { estadoWebVazio, type SessaoFoco } from '../../src/nucleo/web.ts';

const MIN = 60_000;
const T0 = 1_000_000;
// Dia fictício: cada 1_000_000 ms vira um "dia" para o teste (o núcleo não conhece fuso).
const diaDe = (ms: number): string => (ms < 2_000_000 ? '2026-12-09' : ms < 4_000_000 ? '2026-12-10' : '2026-12-20');

describe('predefinições e estado inicial', () => {
  it('traz 25/5, 50/10 e 90/15', () => {
    expect(PREDEFINICOES.map((p) => [p.foco, p.pausa])).toEqual([
      [25, 5],
      [50, 10],
      [90, 15],
    ]);
  });

  it('cada predefinição tem id e rótulo próprios para a tela', () => {
    expect(PREDEFINICOES.map((p) => [p.id, p.rotulo])).toEqual([
      ['25-5', '25 / 5'],
      ['50-10', '50 / 10'],
      ['90-15', '90 / 15'],
    ]);
  });

  it('começa ocioso em 25 min com pausa de 5', () => {
    expect(timerInicial()).toEqual({
      estado: 'ocioso',
      tipo: 'foco',
      minutos: 25,
      focoMin: 25,
      pausaMin: 5,
      rotulo: '',
      iniciadoEm: 0,
      decorridoMs: 0,
    });
  });

  it('escolher predefinição zera e guarda o rótulo', () => {
    const rodando = { ...iniciarTimer({ minutos: 25, rotulo: 'Relatório', agora: T0 }) };
    const novo = escolherPredefinicao(rodando, { id: '50-10', rotulo: '50 / 10', foco: 50, pausa: 10 });
    expect(novo).toEqual({ ...timerOcioso(50, 10), rotulo: 'Relatório' });
  });
});

describe('iniciar, pausar, retomar e zerar', () => {
  it('inicia com minutos e rótulo aparado', () => {
    const t = iniciarTimer({ minutos: 25, rotulo: '  Estudar  ', agora: T0, pausaMin: 5 });
    expect(t).toMatchObject({ estado: 'rodando', tipo: 'foco', minutos: 25, focoMin: 25, rotulo: 'Estudar' });
    expect(t.iniciadoEm).toBe(T0);
    expect(restanteMs(t, T0)).toBe(25 * MIN);
    expect(restanteMs(t, T0 + 10 * MIN)).toBe(15 * MIN);
  });

  it('limita a duração entre 1 e 1440 minutos e usa pausa padrão 5', () => {
    expect(iniciarTimer({ minutos: 0, rotulo: '', agora: 0 }).minutos).toBe(1);
    expect(iniciarTimer({ minutos: 99999, rotulo: '', agora: 0 }).minutos).toBe(1440);
    expect(iniciarTimer({ minutos: 7.6, rotulo: '', agora: 0 }).minutos).toBe(8);
    expect(iniciarTimer({ minutos: 5, rotulo: '', agora: 0 }).pausaMin).toBe(5);
    expect(iniciarTimer({ minutos: 5, rotulo: '', agora: 0, tipo: 'pausa' }).tipo).toBe('pausa');
  });

  it('o restante não conta o tempo antes do início e nunca fica negativo', () => {
    const t = iniciarTimer({ minutos: 1, rotulo: '', agora: T0 });
    expect(decorridoMs(t, T0 - 5000)).toBe(0);
    expect(restanteMs(t, T0 + 10 * MIN)).toBe(0);
  });

  it('pausa guarda o decorrido e para de correr', () => {
    const t = iniciarTimer({ minutos: 25, rotulo: 'a', agora: T0 });
    const p = pausarTimer(t, T0 + 5 * MIN);
    expect(p.estado).toBe('pausado');
    expect(p.decorridoMs).toBe(5 * MIN);
    expect(restanteMs(p, T0 + 100 * MIN)).toBe(20 * MIN);
    expect(terminou(p, T0 + 100 * MIN)).toBe(false);
  });

  it('retoma de onde parou', () => {
    const p = pausarTimer(iniciarTimer({ minutos: 25, rotulo: 'a', agora: T0 }), T0 + 5 * MIN);
    const r = retomarTimer(p, T0 + 60 * MIN);
    expect(r.estado).toBe('rodando');
    expect(restanteMs(r, T0 + 70 * MIN)).toBe(10 * MIN);
  });

  it('pausar fora de rodando e retomar fora de pausado não mudam nada', () => {
    const ocioso = timerInicial();
    const rodando = iniciarTimer({ minutos: 5, rotulo: '', agora: T0 });
    expect(pausarTimer(ocioso, T0)).toBe(ocioso);
    expect(retomarTimer(rodando, T0)).toBe(rodando);
  });

  it('terminou só quando rodando e sem tempo', () => {
    const t = iniciarTimer({ minutos: 1, rotulo: '', agora: T0 });
    expect(terminou(t, T0 + MIN - 1)).toBe(false);
    expect(terminou(t, T0 + MIN)).toBe(true);
    expect(terminou(timerInicial(), T0 + 999 * MIN)).toBe(false);
  });

  it('timer pausado sem tempo restante não conta como terminado', () => {
    const t = { ...iniciarTimer({ minutos: 1, rotulo: '', agora: T0 }), estado: 'pausado' as const, decorridoMs: MIN };
    expect(restanteMs(t, T0)).toBe(0);
    expect(terminou(t, T0)).toBe(false);
  });

  it('zerar volta ao foco escolhido, parado, mantendo o rótulo', () => {
    const t = iniciarTimer({ minutos: 50, rotulo: 'Tese', agora: T0, pausaMin: 10 });
    expect(zerarTimer(pausarTimer(t, T0 + MIN))).toEqual({ ...timerOcioso(50, 10), rotulo: 'Tese' });
  });

  it('começar usa o trecho parado e troca o rótulo só no foco', () => {
    const foco = comecarTimer(timerOcioso(50, 10), '  Código ', T0);
    expect(foco).toMatchObject({ estado: 'rodando', minutos: 50, rotulo: 'Código', iniciadoEm: T0, decorridoMs: 0 });
    const pausa = comecarTimer(concluirTimer(foco), 'outro', T0 + 1);
    expect(pausa).toMatchObject({ estado: 'rodando', tipo: 'pausa', minutos: 10, rotulo: 'Código' });
  });
});

describe('concluir', () => {
  it('depois do foco vem a pausa parada', () => {
    const t = iniciarTimer({ minutos: 25, rotulo: 'Ler', agora: T0, pausaMin: 5 });
    expect(concluirTimer(t)).toEqual({
      estado: 'ocioso',
      tipo: 'pausa',
      minutos: 5,
      focoMin: 25,
      pausaMin: 5,
      rotulo: 'Ler',
      iniciadoEm: 0,
      decorridoMs: 0,
    });
  });

  it('depois da pausa volta ao foco parado', () => {
    const pausa = comecarTimer(concluirTimer(iniciarTimer({ minutos: 25, rotulo: 'Ler', agora: T0 })), '', T0);
    expect(concluirTimer(pausa)).toEqual({ ...timerOcioso(25, 5), rotulo: 'Ler' });
  });
});

describe('registrar sessão', () => {
  const foco = iniciarTimer({ minutos: 25, rotulo: 'Ler', agora: T0 });

  it('guarda início, minutos e rótulo, sem mutar o estado antigo', () => {
    const web = estadoWebVazio();
    const novo = registrarSessao(web, { id: 's1', timer: foco, agora: T0 + 25 * MIN });
    expect(novo.sessoesFoco).toEqual([{ id: 's1', inicio: T0, minutos: 25, rotulo: 'Ler' }]);
    expect(web.sessoesFoco).toEqual([]);
  });

  it('pausa não vira sessão e id repetido não entra duas vezes', () => {
    const web = estadoWebVazio();
    const pausa = { ...foco, tipo: 'pausa' as const };
    expect(registrarSessao(web, { id: 'p', timer: pausa, agora: T0 })).toBe(web);
    const uma = registrarSessao(web, { id: 's1', timer: foco, agora: T0 });
    expect(registrarSessao(uma, { id: 's1', timer: foco, agora: T0 })).toBe(uma);
  });

  it('id novo entra mesmo com outras sessões já guardadas', () => {
    const uma = registrarSessao(estadoWebVazio(), { id: 's1', timer: foco, agora: T0 });
    const duas = registrarSessao(uma, { id: 's2', timer: foco, agora: T0 + 30 * MIN });
    expect(duas.sessoesFoco.map((s) => s.id)).toEqual(['s1', 's2']);
  });
});

describe('minutos focados', () => {
  const sessao = (id: string, inicio: number, minutos: number): SessaoFoco => ({ id, inicio, minutos, rotulo: '' });
  const sessoes = [
    sessao('a', 3_000_000, 25),
    sessao('b', 2_500_000, 50),
    sessao('c', 1_500_000, 90),
    sessao('d', 5_000_000, 10),
  ];

  it('soma o dia e ordena as sessões por início', () => {
    expect(minutosFocadosNoDia(sessoes, '2026-12-10', diaDe)).toBe(75);
    expect(sessoesDoDia(sessoes, '2026-12-10', diaDe).map((s) => s.id)).toEqual(['b', 'a']);
    expect(minutosFocadosNoDia(sessoes, '2026-12-11', diaDe)).toBe(0);
  });

  it('soma a semana de segunda a domingo e ignora outras semanas', () => {
    // 2026-12-10 é quinta: a semana é de 07/12 a 13/12.
    expect(minutosFocadosNaSemana(sessoes, '2026-12-10', diaDe)).toBe(165);
    expect(minutosFocadosNaSemana(sessoes, '2026-12-13', diaDe)).toBe(165);
    expect(minutosFocadosNaSemana(sessoes, '2026-12-14', diaDe)).toBe(10);
    expect(minutosFocadosNaSemana(sessoes, '2026-12-21', diaDe)).toBe(0);
  });
});

describe('formatação', () => {
  it('relógio em mm:ss, com horas quando passa de 1 h e arredondando para cima', () => {
    expect(formatarRelogio(25 * MIN)).toBe('25:00');
    expect(formatarRelogio(1)).toBe('00:01');
    expect(formatarRelogio(0)).toBe('00:00');
    expect(formatarRelogio(-50)).toBe('00:00');
    expect(formatarRelogio(90 * MIN)).toBe('1:30:00');
    expect(formatarRelogio(61_000)).toBe('01:01');
  });

  it('minutos em texto curto', () => {
    expect(formatarMinutos(0)).toBe('0 min');
    expect(formatarMinutos(45)).toBe('45 min');
    expect(formatarMinutos(60)).toBe('1 h');
    expect(formatarMinutos(150)).toBe('2 h 30 min');
  });
});
