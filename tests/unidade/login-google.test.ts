import { describe, expect, it } from 'vitest';
import { DURACAO_MAXIMA_S, estadoDeLogin, lerVolta, type VoltaBruta } from '../../src/nucleo/login-google.ts';

const AGORA = 1_000_000;

const bruta = (parte: Partial<VoltaBruta>): VoltaBruta => ({
  state: null,
  token: null,
  erro: null,
  duracao: null,
  ...parte,
});

describe('estadoDeLogin', () => {
  it('escreve dois dígitos hexadecimais minúsculos por byte', () => {
    expect(estadoDeLogin([0, 15, 255])).toBe('000fff');
    expect(estadoDeLogin([171, 205])).toBe('abcd');
  });

  it('16 bytes dão 32 caracteres de 0-9 e a-f', () => {
    const bytes = Array.from({ length: 16 }, (_, i) => i * 17);
    expect(estadoDeLogin(bytes)).toMatch(/^[0-9a-f]{32}$/);
  });

  it('lista vazia dá texto vazio', () => {
    expect(estadoDeLogin([])).toBe('');
  });
});

describe('lerVolta', () => {
  it('endereço sem token e sem erro não é volta de login, mesmo com o state igual', () => {
    expect(lerVolta(bruta({}), null, AGORA)).toEqual({ tipo: 'nenhuma' });
    expect(lerVolta(bruta({ state: 'abc' }), 'abc', AGORA)).toEqual({ tipo: 'nenhuma' });
  });

  it('token sem estado esperado, com estado esperado vazio ou com state que não confere é estranha', () => {
    const base = { token: 'tk', duracao: '3600' };
    expect(lerVolta(bruta({ ...base, state: 'abc' }), null, AGORA)).toEqual({ tipo: 'estranha' });
    expect(lerVolta(bruta({ ...base, state: null }), null, AGORA)).toEqual({ tipo: 'estranha' });
    expect(lerVolta(bruta({ ...base, state: '' }), '', AGORA)).toEqual({ tipo: 'estranha' });
    expect(lerVolta(bruta({ ...base, state: null }), 'abc', AGORA)).toEqual({ tipo: 'estranha' });
    expect(lerVolta(bruta({ ...base, state: 'xyz' }), 'abc', AGORA)).toEqual({ tipo: 'estranha' });
  });

  it('erro com state que não confere é estranha', () => {
    expect(lerVolta(bruta({ erro: 'access_denied', state: 'xyz' }), 'abc', AGORA)).toEqual({ tipo: 'estranha' });
  });

  it('erro com o state certo é recusada', () => {
    expect(lerVolta(bruta({ erro: 'access_denied', state: 'abc' }), 'abc', AGORA)).toEqual({ tipo: 'recusada' });
  });

  it('token vazio com o state certo é recusada', () => {
    expect(lerVolta(bruta({ token: '', state: 'abc' }), 'abc', AGORA)).toEqual({ tipo: 'recusada' });
  });

  it('token com o state certo é conectada, com o valor do token', () => {
    expect(lerVolta(bruta({ token: 'tk', state: 'abc', duracao: '1800' }), 'abc', AGORA)).toEqual({
      tipo: 'conectada',
      valor: 'tk',
      expira: AGORA + 1_800_000,
    });
  });

  it.each([
    ['1800', 1800],
    ['3599', 3599],
    ['3600', 3600],
    ['99999', DURACAO_MAXIMA_S],
    ['0', DURACAO_MAXIMA_S],
    ['-5', DURACAO_MAXIMA_S],
    ['abc', DURACAO_MAXIMA_S],
    ['', DURACAO_MAXIMA_S],
    [null, DURACAO_MAXIMA_S],
  ])('duração %j vale %i s', (duracao, segundos) => {
    const volta = lerVolta(bruta({ token: 'tk', state: 'abc', duracao }), 'abc', AGORA);
    expect(volta).toEqual({ tipo: 'conectada', valor: 'tk', expira: AGORA + segundos * 1000 });
  });
});
