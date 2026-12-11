import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { novoId } from '../../src/nucleo/ids.ts';

const fixo = (v: number) => () => v;

describe('novoId', () => {
  test('instante em base 36 mais 8 caracteres', () => {
    expect(novoId(fixo(0), 36)).toBe('10' + '00000000');
    expect(novoId(fixo(0), 0)).toBe('0' + '00000000');
    expect(novoId(fixo(0.5), 1_700_000_000_000)).toBe((1_700_000_000_000).toString(36) + 'iiiiiiii');
  });

  test('aleatório extremo: 0 e 0,9999', () => {
    expect(novoId(fixo(0), 35)).toBe('z00000000');
    expect(novoId(fixo(0.9999), 35)).toBe('zzzzzzzzz');
  });

  test('limite do índice: 1 e acima não saem do alfabeto', () => {
    expect(novoId(fixo(1), 1)).toBe('1zzzzzzzz');
    expect(novoId(fixo(7), 1)).toBe('1zzzzzzzz');
  });

  test('cada posição usa uma chamada do aleatório, na ordem', () => {
    const valores = [0, 1 / 36, 2 / 36, 3 / 36, 4 / 36, 5 / 36, 6 / 36, 7 / 36];
    let n = 0;
    const id = novoId(() => valores[n++] ?? 0, 0);
    expect(n).toBe(8);
    expect(id).toBe('001234567');
  });

  test('agora negativo vira zero', () => {
    expect(novoId(fixo(0), -5)).toBe('0' + '00000000');
    expect(novoId(fixo(0), -1e9)).toBe('0' + '00000000');
  });

  test('agora fracionário é truncado', () => {
    expect(novoId(fixo(0), 71.9)).toBe('1z' + '00000000');
    expect(novoId(fixo(0), 0.9)).toBe('0' + '00000000');
    expect(novoId(fixo(0), -0.9)).toBe('0' + '00000000');
  });

  test('propriedade: formato e tamanho', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 0.9999999, noNaN: true }),
        fc.integer({ min: 0, max: 4_000_000_000_000 }),
        (a, t) => {
          const id = novoId(() => a, t);
          expect(id).toMatch(/^[0-9a-z]+$/);
          expect(id).toHaveLength(t.toString(36).length + 8);
          expect(id.startsWith(t.toString(36))).toBe(true);
        },
      ),
    );
  });
});
