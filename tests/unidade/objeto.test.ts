import { afterEach, describe, expect, it } from 'vitest';
import { por } from '../../src/nucleo/objeto.ts';

describe('por', () => {
  afterEach(() => {
    Reflect.deleteProperty(Object.prototype, 'zz');
  });

  it('grava chave comum como campo comum, que dá para listar, mudar e apagar', () => {
    const o: Record<string, number> = {};
    por(o, 'a', 1);
    expect(Object.getOwnPropertyDescriptor(o, 'a')).toEqual({
      value: 1,
      enumerable: true,
      writable: true,
      configurable: true,
    });
    expect(Object.keys(o)).toEqual(['a']);
  });

  it('a chave "__proto__" vira campo próprio e não troca o protótipo', () => {
    const o: Record<string, unknown> = {};
    por(o, '__proto__', { zz: 1 });
    expect(Object.getPrototypeOf(o)).toBe(Object.prototype);
    expect(Object.hasOwn(o, '__proto__')).toBe(true);
    expect(Object.getOwnPropertyDescriptor(o, '__proto__')?.value).toEqual({ zz: 1 });
    expect(o['zz']).toBeUndefined();
    expect(Object.keys(o)).toEqual(['__proto__']);
    expect(Object.hasOwn(Object.prototype, 'zz')).toBe(false);
  });

  it('valor nulo na chave "__proto__" também fica como campo', () => {
    const o: Record<string, unknown> = {};
    por(o, '__proto__', null);
    expect(Object.getPrototypeOf(o)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(o, '__proto__')?.value).toBe(null);
  });

  it('gravar de novo a mesma chave troca o valor', () => {
    const o: Record<string, number> = {};
    por(o, 'a', 1);
    por(o, 'a', 2);
    expect(o['a']).toBe(2);
  });
});
