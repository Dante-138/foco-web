import { describe, expect, it } from 'vitest';
import {
  buscarEntradas,
  diaCompleto,
  entradasRecentes,
  normalizar,
  salvarEntrada,
  sequencia,
  temConteudo,
  type DadosEntrada,
} from '../../src/nucleo/diario.ts';
import { estadoWebVazio, type EstadoWeb } from '../../src/nucleo/web.ts';

const dados = (extra: Partial<DadosEntrada> = {}): DadosEntrada => ({
  entregue: '',
  otimizado: '',
  texto: '',
  humor: null,
  ...extra,
});

const com = (dias: Record<string, Partial<DadosEntrada>>): EstadoWeb =>
  Object.entries(dias).reduce((e, [dia, d]) => salvarEntrada(e, dia, dados(d), 1), estadoWebVazio());

describe('salvarEntrada', () => {
  it('cria a entrada do dia com a hora da edição', () => {
    const e = salvarEntrada(estadoWebVazio(), '2026-12-10', dados({ entregue: 'build', humor: 4 }), 99);
    expect(e.diario['2026-12-10']).toEqual({
      dia: '2026-12-10',
      entregue: 'build',
      otimizado: '',
      texto: '',
      humor: 4,
      editadaEm: 99,
    });
  });

  it('não muta o estado recebido', () => {
    const antes = estadoWebVazio();
    salvarEntrada(antes, '2026-12-10', dados({ texto: 'x' }), 1);
    expect(antes.diario).toEqual({});
  });

  it('sem mudança devolve o mesmo estado', () => {
    const e = com({ '2026-12-10': { texto: 'oi' } });
    expect(salvarEntrada(e, '2026-12-10', dados({ texto: 'oi' }), 50)).toBe(e);
  });

  it('mudança em qualquer campo atualiza a entrada', () => {
    const e = com({ '2026-12-10': { entregue: 'a', otimizado: 'b', texto: 'c', humor: 3 } });
    const base = { entregue: 'a', otimizado: 'b', texto: 'c', humor: 3 };
    for (const mudanca of [{ entregue: 'z' }, { otimizado: 'z' }, { texto: 'z' }, { humor: 5 }]) {
      const novo = salvarEntrada(e, '2026-12-10', { ...base, ...mudanca }, 7);
      expect(novo).not.toBe(e);
      expect(novo.diario['2026-12-10']?.editadaEm).toBe(7);
    }
  });

  it('entrada toda vazia apaga a que existia e preserva as outras', () => {
    const e = com({ '2026-12-09': { texto: 'a' }, '2026-12-10': { texto: 'b' } });
    const novo = salvarEntrada(e, '2026-12-10', dados({ texto: '   ' }), 2);
    expect(Object.keys(novo.diario)).toEqual(['2026-12-09']);
  });

  it('entrada vazia em dia sem entrada não muda nada', () => {
    const e = estadoWebVazio();
    expect(salvarEntrada(e, '2026-12-10', dados(), 2)).toBe(e);
  });

  it('só humor já conta como conteúdo', () => {
    const e = salvarEntrada(estadoWebVazio(), '2026-12-10', dados({ humor: 2 }), 1);
    expect(e.diario['2026-12-10']?.humor).toBe(2);
  });

  it('humor de 1 a 5 é mantido, inclusive nas pontas', () => {
    for (const humor of [1, 2, 3, 4, 5]) {
      const e = salvarEntrada(estadoWebVazio(), '2026-12-10', dados({ texto: 'x', humor }), 1);
      expect(e.diario['2026-12-10']?.humor).toBe(humor);
    }
  });

  it('humor inválido vira nulo', () => {
    for (const humor of [0, 6, 2.5]) {
      const e = salvarEntrada(estadoWebVazio(), '2026-12-10', dados({ texto: 'x', humor }), 1);
      expect(e.diario['2026-12-10']?.humor).toBeNull();
    }
  });
});

describe('temConteudo e diaCompleto', () => {
  const entrada = (extra: Partial<DadosEntrada>) => ({ dia: '2026-12-10', ...dados(extra), editadaEm: 0 });

  it('temConteudo ignora espaços', () => {
    expect(temConteudo(entrada({ texto: '  ' }))).toBe(false);
    expect(temConteudo(entrada({ entregue: '  ' }))).toBe(false);
    expect(temConteudo(entrada({ otimizado: '  ' }))).toBe(false);
    expect(temConteudo(entrada({ texto: 'a' }))).toBe(true);
    expect(temConteudo(entrada({ humor: 1 }))).toBe(true);
  });

  it('dia completo exige entregue e otimizado', () => {
    expect(diaCompleto(entrada({ entregue: 'a', otimizado: 'b' }))).toBe(true);
    expect(diaCompleto(entrada({ entregue: 'a' }))).toBe(false);
    expect(diaCompleto(entrada({ otimizado: 'b' }))).toBe(false);
    expect(diaCompleto(entrada({ entregue: ' ', otimizado: 'b' }))).toBe(false);
    expect(diaCompleto(entrada({ entregue: 'a', otimizado: ' ' }))).toBe(false);
  });
});

describe('entradasRecentes', () => {
  it('ordena da mais recente para a mais antiga e respeita o limite', () => {
    const e = com({ '2026-12-08': { texto: 'a' }, '2026-12-10': { texto: 'b' }, '2026-12-09': { texto: 'c' } });
    expect(entradasRecentes(e, 10).map((x) => x.dia)).toEqual(['2026-12-10', '2026-12-09', '2026-12-08']);
    expect(entradasRecentes(e, 2).map((x) => x.dia)).toEqual(['2026-12-10', '2026-12-09']);
  });

  it('ignora entradas vazias vindas de importação', () => {
    const base = com({ '2026-12-10': { texto: 'a' } });
    const e: EstadoWeb = {
      ...base,
      diario: { ...base.diario, '2026-12-11': { dia: '2026-12-11', ...dados(), editadaEm: 0 } },
    };
    expect(entradasRecentes(e, 5).map((x) => x.dia)).toEqual(['2026-12-10']);
  });

  it('estado vazio devolve lista vazia', () => {
    expect(entradasRecentes(estadoWebVazio(), 5)).toEqual([]);
  });
});

describe('normalizar e buscarEntradas', () => {
  it('tira acento e caixa', () => {
    expect(normalizar('Otimização ÁGIL')).toBe('otimizacao agil');
  });

  const e = com({
    '2026-12-08': { entregue: 'Firmware do beacon' },
    '2026-12-09': { otimizado: 'Otimização do consumo' },
    '2026-12-10': { texto: 'Reunião com o Filipe sobre otimizacao' },
  });

  it('acha sem diferenciar acento nem maiúscula, em qualquer campo', () => {
    expect(buscarEntradas(e, 'OTIMIZACAO', 10).map((x) => x.dia)).toEqual(['2026-12-10', '2026-12-09']);
    expect(buscarEntradas(e, 'reuniao', 10).map((x) => x.dia)).toEqual(['2026-12-10']);
    expect(buscarEntradas(e, 'BEACON', 10).map((x) => x.dia)).toEqual(['2026-12-08']);
  });

  it('todas as palavras precisam casar', () => {
    expect(buscarEntradas(e, 'otimizacao consumo', 10).map((x) => x.dia)).toEqual(['2026-12-09']);
    expect(buscarEntradas(e, 'otimizacao beacon', 10)).toEqual([]);
  });

  it('consulta vazia devolve tudo, limitado', () => {
    expect(buscarEntradas(e, '   ', 10)).toHaveLength(3);
    expect(buscarEntradas(e, '', 2).map((x) => x.dia)).toEqual(['2026-12-10', '2026-12-09']);
  });

  it('ignora entrada sem conteúdo', () => {
    const base = com({});
    const vazio: EstadoWeb = {
      ...base,
      diario: { '2026-12-10': { dia: '2026-12-10', ...dados(), editadaEm: 0 } },
    };
    expect(buscarEntradas(vazio, '', 5)).toEqual([]);
  });
});

describe('sequencia', () => {
  it('conta os dias seguidos terminando hoje', () => {
    const e = com({ '2026-12-09': { texto: 'a' }, '2026-12-10': { texto: 'a' }, '2026-12-11': { texto: 'a' } });
    expect(sequencia(e, '2026-12-11')).toBe(3);
  });

  it('hoje vazio mantém a sequência de ontem', () => {
    const e = com({ '2026-12-09': { texto: 'a' }, '2026-12-10': { texto: 'a' } });
    expect(sequencia(e, '2026-12-11')).toBe(2);
  });

  it('um buraco quebra a sequência', () => {
    const e = com({ '2026-12-08': { texto: 'a' }, '2026-12-10': { texto: 'a' }, '2026-12-11': { texto: 'a' } });
    expect(sequencia(e, '2026-12-11')).toBe(2);
  });

  it('sem entrada hoje nem ontem vale zero', () => {
    expect(sequencia(com({ '2026-12-08': { texto: 'a' } }), '2026-12-11')).toBe(0);
    expect(sequencia(estadoWebVazio(), '2026-12-11')).toBe(0);
  });

  it('entrada vazia não conta', () => {
    const e: EstadoWeb = {
      ...estadoWebVazio(),
      diario: { '2026-12-11': { dia: '2026-12-11', ...dados(), editadaEm: 0 } },
    };
    expect(sequencia(e, '2026-12-11')).toBe(0);
  });

  it('atravessa a virada de mês', () => {
    const e = com({ '2026-11-30': { texto: 'a' }, '2026-12-01': { texto: 'a' } });
    expect(sequencia(e, '2026-12-01')).toBe(2);
  });
});
