import { describe, expect, it } from 'vitest';
import {
  concluirMeta,
  criarMeta,
  definirProgresso,
  editarMeta,
  excluirMeta,
  metasDoPeriodo,
  periodoAnterior,
  periodoAtual,
  periodoSeguinte,
  progressoMedio,
  rotuloPeriodo,
  salvarRevisao,
} from '../../src/nucleo/metas.ts';
import { estadoWebVazio, HORIZONTES, type EstadoWeb, type Horizonte } from '../../src/nucleo/web.ts';

const nova = (
  id: string,
  extra: Partial<{ titulo: string; horizonte: Horizonte; periodo: string; notas: string }> = {},
) => ({
  id,
  titulo: `meta ${id}`,
  horizonte: 'mes' as Horizonte,
  periodo: '2026-12',
  ...extra,
});

const com = (...ids: string[]): EstadoWeb => ids.reduce((e, id) => criarMeta(e, nova(id), 5), estadoWebVazio());

describe('periodoAtual', () => {
  it('calcula cada horizonte a partir de hoje', () => {
    expect(periodoAtual('ano', '2026-12-11')).toBe('2026');
    expect(periodoAtual('trimestre', '2026-12-11')).toBe('2026-T4');
    expect(periodoAtual('mes', '2026-12-11')).toBe('2026-12');
    expect(periodoAtual('semana', '2026-12-11')).toBe('2026-W50');
  });

  it('trimestres nas bordas', () => {
    expect(periodoAtual('trimestre', '2026-01-01')).toBe('2026-T1');
    expect(periodoAtual('trimestre', '2026-03-31')).toBe('2026-T1');
    expect(periodoAtual('trimestre', '2026-04-01')).toBe('2026-T2');
    expect(periodoAtual('trimestre', '2026-09-30')).toBe('2026-T3');
    expect(periodoAtual('trimestre', '2026-10-01')).toBe('2026-T4');
  });

  it('semana ISO no fim do ano pertence ao ano seguinte', () => {
    expect(periodoAtual('semana', '2024-12-30')).toBe('2025-W01');
  });
});

describe('periodoAnterior e periodoSeguinte', () => {
  it('ano', () => {
    expect(periodoAnterior('ano', '2026')).toBe('2025');
    expect(periodoSeguinte('ano', '2026')).toBe('2027');
  });

  it('trimestre cruza o ano', () => {
    expect(periodoAnterior('trimestre', '2026-T4')).toBe('2026-T3');
    expect(periodoSeguinte('trimestre', '2026-T4')).toBe('2027-T1');
    expect(periodoAnterior('trimestre', '2026-T1')).toBe('2025-T4');
    expect(periodoSeguinte('trimestre', '2026-T1')).toBe('2026-T2');
  });

  it('mês cruza o ano', () => {
    expect(periodoAnterior('mes', '2026-12')).toBe('2026-11');
    expect(periodoSeguinte('mes', '2026-12')).toBe('2027-01');
    expect(periodoAnterior('mes', '2026-01')).toBe('2025-12');
    expect(periodoSeguinte('mes', '2026-01')).toBe('2026-02');
  });

  it('semana cruza o ano (2026 tem 53 semanas)', () => {
    expect(periodoAnterior('semana', '2026-W50')).toBe('2026-W49');
    expect(periodoSeguinte('semana', '2026-W50')).toBe('2026-W51');
    expect(periodoSeguinte('semana', '2026-W53')).toBe('2027-W01');
    expect(periodoAnterior('semana', '2027-W01')).toBe('2026-W53');
    expect(periodoAnterior('semana', '2025-W01')).toBe('2024-W52');
  });

  it('anterior e seguinte se desfazem', () => {
    for (const h of HORIZONTES) {
      const p = periodoAtual(h, '2026-12-11');
      expect(periodoAnterior(h, periodoSeguinte(h, p))).toBe(p);
    }
  });

  it('período fora do formato volta como veio', () => {
    expect(periodoSeguinte('mes', 'lixo')).toBe('lixo');
    expect(periodoAnterior('semana', '2026-12')).toBe('2026-12');
  });

  it('período com texto antes ou depois do formato volta como veio', () => {
    const lixos: [Horizonte, string][] = [
      ['ano', '2026'],
      ['trimestre', '2026-T4'],
      ['mes', '2026-12'],
      ['semana', '2026-W50'],
    ];
    for (const [h, p] of lixos) {
      expect(periodoSeguinte(h, `x${p}`)).toBe(`x${p}`);
      expect(periodoSeguinte(h, `${p}x`)).toBe(`${p}x`);
      expect(periodoAnterior(h, `x${p}`)).toBe(`x${p}`);
      expect(periodoAnterior(h, `${p}x`)).toBe(`${p}x`);
    }
  });

  it('o ano sempre sai com quatro dígitos', () => {
    expect(periodoAnterior('ano', '1000')).toBe('0999');
    expect(periodoAnterior('trimestre', '1000-T1')).toBe('0999-T4');
    expect(periodoAnterior('mes', '1000-01')).toBe('0999-12');
  });
});

describe('rotuloPeriodo', () => {
  it('escreve cada horizonte por extenso', () => {
    expect(rotuloPeriodo('ano', '2026')).toBe('2026');
    expect(rotuloPeriodo('trimestre', '2026-T4')).toBe('4º trimestre de 2026');
    expect(rotuloPeriodo('mes', '2026-12')).toBe('Dezembro de 2026');
    expect(rotuloPeriodo('mes', '2026-03')).toBe('Março de 2026');
    expect(rotuloPeriodo('semana', '2026-W50')).toBe('Semana 50 (07/12 a 13/12)');
  });

  it('período inválido volta como veio', () => {
    expect(rotuloPeriodo('mes', '2026-13')).toBe('2026-13');
  });

  it('período com texto antes ou depois do formato volta como veio', () => {
    expect(rotuloPeriodo('ano', 'x2026')).toBe('x2026');
    expect(rotuloPeriodo('ano', '2026x')).toBe('2026x');
    expect(rotuloPeriodo('trimestre', 'x2026-T4')).toBe('x2026-T4');
    expect(rotuloPeriodo('trimestre', '2026-T4x')).toBe('2026-T4x');
    expect(rotuloPeriodo('mes', 'x2026-12')).toBe('x2026-12');
    expect(rotuloPeriodo('mes', '2026-12x')).toBe('2026-12x');
    expect(rotuloPeriodo('semana', 'x2026-W50')).toBe('x2026-W50');
    expect(rotuloPeriodo('semana', '2026-W50x')).toBe('2026-W50x');
  });
});

describe('criarMeta', () => {
  it('cria meta zerada no período', () => {
    const e = criarMeta(estadoWebVazio(), nova('a', { titulo: '  Estudar  ', notas: 'n' }), 42);
    expect(e.metas).toEqual([
      {
        id: 'a',
        titulo: 'Estudar',
        horizonte: 'mes',
        periodo: '2026-12',
        progresso: 0,
        feita: false,
        notas: 'n',
        criadaEm: 42,
      },
    ]);
  });

  it('notas começam vazias e título vazio não cria', () => {
    expect(com('a').metas[0]?.notas).toBe('');
    const vazio = estadoWebVazio();
    expect(criarMeta(vazio, nova('a', { titulo: '  ' }), 1)).toBe(vazio);
  });
});

describe('metasDoPeriodo e progressoMedio', () => {
  const e = [
    nova('a'),
    nova('b'),
    nova('c', { periodo: '2026-11' }),
    nova('d', { horizonte: 'semana', periodo: '2026-12' }),
  ].reduce((acc, n) => criarMeta(acc, n, 1), estadoWebVazio());

  it('filtra por horizonte e período', () => {
    expect(metasDoPeriodo(e, 'mes', '2026-12').map((m) => m.id)).toEqual(['a', 'b']);
    expect(metasDoPeriodo(e, 'mes', '2026-10')).toEqual([]);
  });

  it('média arredondada, zero sem metas', () => {
    const com2 = definirProgresso(definirProgresso(e, 'a', 50), 'b', 25);
    expect(progressoMedio(com2, 'mes', '2026-12')).toBe(38);
    expect(progressoMedio(com2, 'ano', '2026')).toBe(0);
  });
});

describe('editarMeta', () => {
  it('muda título e notas', () => {
    const e = editarMeta(com('a'), 'a', { titulo: ' Novo ', notas: 'detalhe' });
    expect(e.metas[0]).toMatchObject({ titulo: 'Novo', notas: 'detalhe' });
  });

  it('título em branco mantém o antigo; só notas muda só notas', () => {
    const e = editarMeta(com('a'), 'a', { titulo: '  ', notas: 'x' });
    expect(e.metas[0]).toMatchObject({ titulo: 'meta a', notas: 'x' });
    expect(editarMeta(com('a'), 'a', { titulo: 'T' }).metas[0]?.notas).toBe('');
  });

  it('sem mudança ou meta inexistente devolve o mesmo estado', () => {
    const e = com('a');
    expect(editarMeta(e, 'a', {})).toBe(e);
    expect(editarMeta(e, 'a', { titulo: 'meta a', notas: '' })).toBe(e);
    expect(editarMeta(e, 'zzz', { titulo: 'x' })).toBe(e);
  });

  it('mexe só na meta pedida', () => {
    const e = editarMeta(com('a', 'b'), 'b', { titulo: 'B2' });
    expect(e.metas.map((m) => m.titulo)).toEqual(['meta a', 'B2']);
  });
});

describe('excluirMeta', () => {
  it('remove a meta pelo id', () => {
    expect(excluirMeta(com('a', 'b'), 'a').metas.map((m) => m.id)).toEqual(['b']);
  });

  it('id inexistente não muda nada', () => {
    const e = com('a');
    expect(excluirMeta(e, 'x')).toBe(e);
  });
});

describe('definirProgresso e concluirMeta', () => {
  it('arredonda e limita de 0 a 100', () => {
    expect(definirProgresso(com('a'), 'a', 42.6).metas[0]?.progresso).toBe(43);
    expect(definirProgresso(com('a'), 'a', 250).metas[0]?.progresso).toBe(100);
    expect(definirProgresso(definirProgresso(com('a'), 'a', 40), 'a', -5).metas[0]?.progresso).toBe(0);
  });

  it('100 conclui, menos de 100 reabre', () => {
    const feita = definirProgresso(com('a'), 'a', 100);
    expect(feita.metas[0]?.feita).toBe(true);
    expect(definirProgresso(feita, 'a', 80).metas[0]).toMatchObject({ feita: false, progresso: 80 });
  });

  it('valor não finito ou igual ao atual não muda nada', () => {
    const e = com('a');
    expect(definirProgresso(e, 'a', Number.NaN)).toBe(e);
    expect(definirProgresso(e, 'a', Number.POSITIVE_INFINITY)).toBe(e);
    expect(definirProgresso(e, 'a', 0)).toBe(e);
    expect(definirProgresso(e, 'x', 10)).toBe(e);
  });

  it('concluir leva a 100 e reabrir tira de 100', () => {
    const feita = concluirMeta(com('a'), 'a', true);
    expect(feita.metas[0]).toMatchObject({ feita: true, progresso: 100 });
    expect(concluirMeta(feita, 'a', false).metas[0]).toMatchObject({ feita: false, progresso: 99 });
  });

  it('reabrir mantém o progresso abaixo de 100', () => {
    const parcial = definirProgresso(com('a'), 'a', 30);
    expect(concluirMeta(parcial, 'a', false)).toBe(parcial);
    expect(concluirMeta(parcial, 'x', true)).toBe(parcial);
  });

  it('corrige a marca de feita mesmo quando o progresso já está certo', () => {
    const com100 = (progresso: number, feita: boolean): EstadoWeb => {
      const e = com('a');
      return { ...e, metas: e.metas.map((m) => ({ ...m, progresso, feita })) };
    };
    expect(concluirMeta(com100(100, false), 'a', true).metas[0]).toMatchObject({ feita: true, progresso: 100 });
    expect(concluirMeta(com100(0, true), 'a', false).metas[0]).toMatchObject({ feita: false, progresso: 0 });
    expect(definirProgresso(com100(100, false), 'a', 100).metas[0]).toMatchObject({ feita: true, progresso: 100 });
  });
});

describe('salvarRevisao', () => {
  const dados = { bem: 'entreguei', melhorar: 'foco', foco: 'testes' };

  it('grava a revisão da semana', () => {
    const e = salvarRevisao(estadoWebVazio(), '2026-W50', dados, 77);
    expect(e.revisoes['2026-W50']).toEqual({ semana: '2026-W50', ...dados, editadaEm: 77 });
  });

  it('sem mudança devolve o mesmo estado; mudança em qualquer campo atualiza', () => {
    const e = salvarRevisao(estadoWebVazio(), '2026-W50', dados, 1);
    expect(salvarRevisao(e, '2026-W50', dados, 9)).toBe(e);
    for (const mudanca of [{ bem: 'x' }, { melhorar: 'x' }, { foco: 'x' }]) {
      expect(salvarRevisao(e, '2026-W50', { ...dados, ...mudanca }, 9).revisoes['2026-W50']?.editadaEm).toBe(9);
    }
  });

  it('tudo vazio apaga só aquela revisão', () => {
    const base = salvarRevisao(salvarRevisao(estadoWebVazio(), '2026-W49', dados, 1), '2026-W50', dados, 1);
    const e = salvarRevisao(base, '2026-W50', { bem: ' ', melhorar: '', foco: '' }, 2);
    expect(Object.keys(e.revisoes)).toEqual(['2026-W49']);
  });

  it('vazio sem revisão existente não muda nada', () => {
    const e = estadoWebVazio();
    expect(salvarRevisao(e, '2026-W50', { bem: '', melhorar: '', foco: '' }, 2)).toBe(e);
  });

  it('um campo preenchido basta para gravar, seja qual for', () => {
    const vazio = { bem: '', melhorar: '', foco: '' };
    for (const campo of ['bem', 'melhorar', 'foco'] as const) {
      const e = salvarRevisao(estadoWebVazio(), '2026-W50', { ...vazio, [campo]: 'x' }, 3);
      expect(e.revisoes['2026-W50']).toEqual({ semana: '2026-W50', ...vazio, [campo]: 'x', editadaEm: 3 });
    }
  });

  it('campos só com espaços contam como vazios, em qualquer um deles', () => {
    const e = estadoWebVazio();
    expect(salvarRevisao(e, '2026-W50', { bem: ' ', melhorar: ' ', foco: ' ' }, 2)).toBe(e);
    expect(salvarRevisao(e, '2026-W50', { bem: '', melhorar: '\t', foco: '\n ' }, 2)).toBe(e);
  });
});
