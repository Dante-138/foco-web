import { describe, expect, it } from 'vitest';
import {
  adicionarItem,
  adicionarSecao,
  definirDirecao,
  definirFrase,
  editarItem,
  moverItem,
  moverSecao,
  removerItem,
  removerSecao,
  renomearSecao,
  visaoVazia,
} from '../../src/nucleo/visao.ts';
import { estadoWebVazio, type EstadoWeb } from '../../src/nucleo/web.ts';

const base = (): EstadoWeb => ({
  ...estadoWebVazio(),
  visao: {
    frase: 'f',
    direcao: 'd',
    secoes: [
      { id: 's1', titulo: 'Um', itens: ['a', 'b', 'c'] },
      { id: 's2', titulo: 'Dois', itens: [] },
      { id: 's3', titulo: 'Três', itens: ['x'] },
    ],
  },
});
const itens = (e: EstadoWeb, id: string) => e.visao.secoes.find((s) => s.id === id)?.itens;
const ids = (e: EstadoWeb) => e.visao.secoes.map((s) => s.id);

describe('visaoVazia', () => {
  it('vazia só sem frase, direção e seções', () => {
    expect(visaoVazia(estadoWebVazio().visao)).toBe(true);
    expect(visaoVazia({ frase: ' ', direcao: '', secoes: [] })).toBe(true);
    expect(visaoVazia({ frase: '', direcao: '  ', secoes: [] })).toBe(true);
    expect(visaoVazia({ frase: 'x', direcao: '', secoes: [] })).toBe(false);
    expect(visaoVazia({ frase: '', direcao: 'x', secoes: [] })).toBe(false);
    expect(visaoVazia(base().visao)).toBe(false);
    expect(visaoVazia({ frase: '', direcao: '', secoes: [{ id: 's', titulo: 't', itens: [] }] })).toBe(false);
  });
});

describe('frase e direção', () => {
  it('definem o texto sem espaços nas pontas', () => {
    expect(definirFrase(base(), '  nova  ').visao.frase).toBe('nova');
    expect(definirDirecao(base(), ' rumo ').visao.direcao).toBe('rumo');
  });

  it('não mexem no resto da visão', () => {
    expect(definirFrase(base(), 'z').visao.secoes).toEqual(base().visao.secoes);
  });

  it('texto igual devolve o mesmo estado', () => {
    const e = base();
    expect(definirFrase(e, ' f ')).toBe(e);
    expect(definirDirecao(e, 'd')).toBe(e);
  });
});

describe('seções', () => {
  it('adicionarSecao cria no fim e ignora título vazio', () => {
    const e = adicionarSecao(base(), 'n', ' Novo ');
    expect(e.visao.secoes.at(-1)).toEqual({ id: 'n', titulo: 'Novo', itens: [] });
    const antes = base();
    expect(adicionarSecao(antes, 'n', '  ')).toBe(antes);
  });

  it('renomearSecao muda o título; vazio, igual ou id inexistente não mudam', () => {
    const e = base();
    expect(renomearSecao(e, 's2', ' Dois b ').visao.secoes[1]?.titulo).toBe('Dois b');
    expect(renomearSecao(e, 's2', '  ')).toBe(e);
    expect(renomearSecao(e, 's2', 'Dois')).toBe(e);
    expect(renomearSecao(e, 'zz', 'X')).toBe(e);
  });

  it('removerSecao tira só a seção pedida', () => {
    expect(ids(removerSecao(base(), 's2'))).toEqual(['s1', 's3']);
    const e = base();
    expect(removerSecao(e, 'zz')).toBe(e);
  });

  it('moverSecao troca de posição e respeita os limites', () => {
    expect(ids(moverSecao(base(), 's1', 1))).toEqual(['s2', 's1', 's3']);
    expect(ids(moverSecao(base(), 's3', -1))).toEqual(['s1', 's3', 's2']);
    expect(ids(moverSecao(base(), 's1', 2))).toEqual(['s2', 's3', 's1']);
    const e = base();
    expect(moverSecao(e, 's1', -1)).toBe(e);
    expect(moverSecao(e, 's3', 1)).toBe(e);
    expect(moverSecao(e, 's1', 0)).toBe(e);
    expect(moverSecao(e, 'zz', 1)).toBe(e);
  });
});

describe('itens', () => {
  it('adicionarItem põe no fim da seção certa; vazio ou seção inexistente não mudam', () => {
    const e = base();
    const novo = adicionarItem(e, 's2', ' fazer ');
    expect(itens(novo, 's2')).toEqual(['fazer']);
    expect(itens(novo, 's1')).toEqual(['a', 'b', 'c']);
    expect(adicionarItem(e, 's2', ' ')).toBe(e);
    expect(adicionarItem(e, 'zz', 'x')).toBe(e);
  });

  it('editarItem troca o texto e cai fora quando não muda', () => {
    const e = base();
    expect(itens(editarItem(e, 's1', 1, ' B2 '), 's1')).toEqual(['a', 'B2', 'c']);
    expect(editarItem(e, 's1', 1, 'b')).toBe(e);
    expect(editarItem(e, 's1', 9, 'z')).toBe(e);
    expect(editarItem(e, 'zz', 0, 'z')).toBe(e);
  });

  it('editarItem com texto vazio remove o item', () => {
    expect(itens(editarItem(base(), 's1', 0, '  '), 's1')).toEqual(['b', 'c']);
  });

  it('removerItem tira pelo índice; índice inválido não muda', () => {
    const e = base();
    expect(itens(removerItem(e, 's1', 2), 's1')).toEqual(['a', 'b']);
    expect(removerItem(e, 's1', 5)).toBe(e);
    expect(removerItem(e, 's1', -1)).toBe(e);
  });

  it('moverItem reordena dentro da seção e respeita os limites', () => {
    const e = base();
    expect(itens(moverItem(e, 's1', 0, 1), 's1')).toEqual(['b', 'a', 'c']);
    expect(itens(moverItem(e, 's1', 2, -2), 's1')).toEqual(['c', 'a', 'b']);
    expect(moverItem(e, 's1', 0, -1)).toBe(e);
    expect(moverItem(e, 's1', 2, 1)).toBe(e);
    expect(moverItem(e, 's1', 9, 1)).toBe(e);
    expect(moverItem(e, 's1', 1, 0)).toBe(e);
  });
});
