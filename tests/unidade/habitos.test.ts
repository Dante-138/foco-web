import { describe, expect, it } from 'vitest';
import { estadoAppVazio } from '../../src/nucleo/app-foco.ts';
import type { EstadoApp, Habito, Pausa, Registro } from '../../src/nucleo/app-foco.ts';
import {
  acharHabito,
  alternarMarca,
  arquivarHabito,
  camposDoHabito,
  camposPadrao,
  criarHabito,
  cumprido,
  definirNota,
  definirValor,
  desarquivarHabito,
  editarHabito,
  emPausa,
  excluirHabito,
  habitosVisiveis,
  metaDe,
  pontuacao,
  proximaMarca,
  resumoDoDia,
  semanasDoMapa,
  sequencias,
  situacaoDoDia,
  taxaRecente,
  ultimosDias,
  valeNoDia,
  valorDoDia,
} from '../../src/nucleo/habitos.ts';
import type { CamposHabito } from '../../src/nucleo/habitos.ts';

// 2026-12-11 é sexta-feira.
const HOJE = '2026-12-11';
const SEM_PAUSAS: Pausa[] = [];
const P = 0.5 ** (1 / 13);

const vazio = (): EstadoApp => estadoAppVazio(() => 'lista');
const campos = (extra: Partial<CamposHabito> = {}): CamposHabito => ({ ...camposPadrao(), nome: 'Ler', ...extra });
const comHabito = (extra: Partial<CamposHabito> = {}, id = 'h1'): EstadoApp => criarHabito(vazio(), id, campos(extra));
const habitoDe = (estado: EstadoApp, id = 'h1'): Habito => {
  const h = acharHabito(estado, id);
  if (!h) throw new Error('hábito não encontrado');
  return h;
};
const reg = (valores: Record<string, Registro>): Record<string, Registro> => valores;

describe('cadastro', () => {
  it('cria com os padrões e normaliza os campos', () => {
    const estado = comHabito();
    expect(estado.habitos).toEqual([
      {
        id: 'h1',
        nome: 'Ler',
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

  it('aplica limites, cor padrão, dias únicos em ordem e lembrete válido', () => {
    const h = habitoDe(
      comHabito({
        nome: `  ${'x'.repeat(80)}  `,
        cor: 'inexistente',
        tipo: 'numero',
        unidade: '  copos  ',
        meta: 8,
        diasDaSemana: [5, 1, 1, 9, -1, 2.5],
        lembrete: '07:30',
      }),
    );
    expect(h.nome).toBe('x'.repeat(60));
    expect(h.cor).toBe('azul');
    expect(h).toMatchObject({ tipo: 'numero', unidade: 'copos', meta: 8, diasDaSemana: [1, 5], lembrete: '07:30' });
  });

  it('nome vazio vira Hábito, meta inválida vira 1, unidade vazia vira nula e lembrete ruim some', () => {
    const h = habitoDe(
      comHabito({ nome: '   ', tipo: 'numero', meta: 0, unidade: ' ', diasDaSemana: [], lembrete: '99:99' }),
    );
    expect(h).toMatchObject({ nome: 'Hábito', meta: 1, unidade: null, lembrete: null });
    expect(h.diasDaSemana).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(habitoDe(comHabito({ tipo: 'numero', meta: Number.NaN })).meta).toBe(1);
    expect(habitoDe(comHabito({ cor: 'verde' })).cor).toBe('verde');
  });

  it('camposPadrao entrega o formulário em branco', () => {
    expect(camposPadrao()).toEqual({
      nome: '',
      cor: 'azul',
      tipo: 'simnao',
      unidade: '',
      meta: 1,
      diasDaSemana: [0, 1, 2, 3, 4, 5, 6],
      lembrete: '',
    });
  });

  it('o corte no limite não deixa espaço no fim do nome', () => {
    const h = habitoDe(comHabito({ nome: `${'x'.repeat(59)} y` }));
    expect(h.nome).toBe('x'.repeat(59));
  });

  it('simnao descarta unidade e meta', () => {
    const h = habitoDe(comHabito({ tipo: 'simnao', unidade: 'kg', meta: 5 }));
    expect(h).toMatchObject({ unidade: null, meta: null });
  });

  it('não recria id repetido', () => {
    const estado = comHabito();
    expect(criarHabito(estado, 'h1', campos({ nome: 'Outro' }))).toBe(estado);
  });

  it('edita, arquiva e desarquiva sem mexer nos outros', () => {
    const base = criarHabito(comHabito(), 'h2', campos({ nome: 'Correr' }));
    const editado = editarHabito(base, 'h1', campos({ nome: 'Ler mais', cor: 'rosa' }));
    expect(editado.habitos.map((h) => [h.id, h.nome, h.cor])).toEqual([
      ['h1', 'Ler mais', 'rosa'],
      ['h2', 'Correr', 'azul'],
    ]);
    const arquivado = arquivarHabito(editado, 'h2');
    expect(arquivado.habitos.map((h) => h.arquivado)).toEqual([false, true]);
    expect(desarquivarHabito(arquivado, 'h2').habitos.map((h) => h.arquivado)).toEqual([false, false]);
    expect(editado.habitos[0]?.arquivado).toBe(false);
  });

  it('id desconhecido devolve o mesmo estado', () => {
    const estado = comHabito();
    expect(editarHabito(estado, 'x', campos())).toBe(estado);
    expect(arquivarHabito(estado, 'x')).toBe(estado);
    expect(desarquivarHabito(estado, 'x')).toBe(estado);
    expect(excluirHabito(estado, 'x')).toBe(estado);
  });

  it('camposDoHabito devolve o formulário do hábito', () => {
    const h = habitoDe(comHabito({ tipo: 'numero', meta: 3, unidade: 'km', lembrete: '06:00', diasDaSemana: [1, 2] }));
    expect(camposDoHabito(h)).toEqual({
      nome: 'Ler',
      cor: 'azul',
      tipo: 'numero',
      unidade: 'km',
      meta: 3,
      diasDaSemana: [1, 2],
      lembrete: '06:00',
    });
    expect(camposDoHabito(habitoDe(comHabito()))).toMatchObject({ unidade: '', meta: 1, lembrete: '' });
    expect(camposDoHabito({ ...habitoDe(comHabito()), meta: null }).meta).toBe(1);
  });

  it('excluir apaga registros, notas e a ligação nas rotinas', () => {
    let estado = criarHabito(comHabito(), 'h2', campos({ nome: 'Correr' }));
    estado = alternarMarca(estado, 'h1', HOJE);
    estado = alternarMarca(estado, 'h2', HOJE);
    estado = definirNota(estado, 'h1', HOJE, 'bom');
    estado = definirNota(estado, 'h2', HOJE, 'ok');
    estado = {
      ...estado,
      rotinas: [
        {
          id: 'r',
          nome: 'Manhã',
          diasDaSemana: [],
          itens: [
            { id: 'i1', tipo: 'item', texto: 'Ler', hora: null, habitoId: 'h1' },
            { id: 'i2', tipo: 'item', texto: 'Correr', hora: null, habitoId: 'h2' },
          ],
        },
      ],
    };
    const depois = excluirHabito(estado, 'h1');
    expect(depois.habitos.map((h) => h.id)).toEqual(['h2']);
    expect(Object.keys(depois.registros)).toEqual(['h2']);
    expect(Object.keys(depois.notasHabito)).toEqual(['h2']);
    expect(depois.rotinas[0]?.itens.map((i) => i.habitoId)).toEqual([null, 'h2']);
    expect(estado.habitos).toHaveLength(2);
  });
});

describe('marcações', () => {
  it('proximaMarca: vazio, feito, pulado, vazio', () => {
    expect(proximaMarca(undefined)).toBe('feito');
    expect(proximaMarca('feito')).toBe('pulado');
    expect(proximaMarca('pulado')).toBeNull();
    expect(proximaMarca(3)).toBe('feito');
  });

  it('sim ou não percorre o ciclo e limpa o que ficou vazio', () => {
    const e0 = comHabito();
    const e1 = alternarMarca(e0, 'h1', HOJE);
    expect(e1.registros).toEqual({ h1: { [HOJE]: 'feito' } });
    const e2 = alternarMarca(e1, 'h1', HOJE);
    expect(e2.registros).toEqual({ h1: { [HOJE]: 'pulado' } });
    const e3 = alternarMarca(e2, 'h1', HOJE);
    expect(e3.registros).toEqual({});
    expect(e0.registros).toEqual({});
  });

  it('remover um dia mantém os outros dias do hábito', () => {
    let e = alternarMarca(comHabito(), 'h1', '2026-12-10');
    e = alternarMarca(e, 'h1', HOJE);
    e = alternarMarca(alternarMarca(e, 'h1', HOJE), 'h1', HOJE);
    expect(e.registros).toEqual({ h1: { '2026-12-10': 'feito' } });
  });

  it('alternar ignora hábito numérico e id desconhecido', () => {
    const num = comHabito({ tipo: 'numero', meta: 2 });
    expect(alternarMarca(num, 'h1', HOJE)).toBe(num);
    expect(alternarMarca(num, 'x', HOJE)).toBe(num);
  });

  it('numérico define, troca e remove o valor', () => {
    const e0 = comHabito({ tipo: 'numero', meta: 8 });
    const e1 = definirValor(e0, 'h1', HOJE, 5);
    expect(e1.registros).toEqual({ h1: { [HOJE]: 5 } });
    expect(definirValor(e1, 'h1', HOJE, 0).registros).toEqual({ h1: { [HOJE]: 0 } });
    expect(definirValor(e1, 'h1', HOJE, null).registros).toEqual({});
    expect(definirValor(e1, 'h1', HOJE, -1).registros).toEqual({});
    expect(definirValor(e1, 'h1', HOJE, Number.NaN).registros).toEqual({});
    expect(definirValor(e1, 'h1', HOJE, Number.POSITIVE_INFINITY).registros).toEqual({});
  });

  it('definirValor ignora hábito sim ou não e id desconhecido', () => {
    const e = comHabito();
    expect(definirValor(e, 'h1', HOJE, 3)).toBe(e);
    expect(definirValor(e, 'x', HOJE, 3)).toBe(e);
  });

  it('nota do dia: grava aparada e cortada, vazia apaga', () => {
    const e1 = definirNota(comHabito(), 'h1', HOJE, `  ${'n'.repeat(400)} `);
    expect(e1.notasHabito['h1']?.[HOJE]).toBe('n'.repeat(300));
    const e2 = definirNota(e1, 'h1', HOJE, '   ');
    expect(e2.notasHabito).toEqual({});
    const corte = definirNota(comHabito(), 'h1', HOJE, `${'n'.repeat(299)} z`);
    expect(corte.notasHabito['h1']?.[HOJE]).toBe('n'.repeat(299));
    const e = comHabito();
    expect(definirNota(e, 'x', HOJE, 'a')).toBe(e);
  });
});

describe('dia, pausa e situação', () => {
  const util = habitoDe(comHabito({ diasDaSemana: [1, 2, 3, 4, 5] }));
  const pausas: Pausa[] = [{ id: 'p', nome: 'Férias', de: '2026-12-14', ate: '2026-12-15' }];

  it('emPausa inclui as duas pontas', () => {
    expect(emPausa(pausas, '2026-12-13')).toBe(false);
    expect(emPausa(pausas, '2026-12-14')).toBe(true);
    expect(emPausa(pausas, '2026-12-15')).toBe(true);
    expect(emPausa(pausas, '2026-12-16')).toBe(false);
    expect(emPausa(SEM_PAUSAS, HOJE)).toBe(false);
  });

  it('valeNoDia respeita os dias da semana e as pausas', () => {
    expect(valeNoDia(util, '2026-12-11', SEM_PAUSAS)).toBe(true); // sexta
    expect(valeNoDia(util, '2026-12-12', SEM_PAUSAS)).toBe(false); // sábado
    expect(valeNoDia(util, '2026-12-14', pausas)).toBe(false); // segunda em pausa
    expect(valeNoDia(util, '2026-12-16', pausas)).toBe(true);
  });

  it('valorDoDia devolve o registro ou a folga automática', () => {
    const registro = reg({ '2026-12-12': 'feito' });
    expect(valorDoDia(util, registro, '2026-12-12', SEM_PAUSAS)).toBe('feito');
    expect(valorDoDia(util, registro, '2026-12-13', SEM_PAUSAS)).toBe('pulado');
    expect(valorDoDia(util, registro, '2026-12-11', SEM_PAUSAS)).toBeUndefined();
    expect(valorDoDia(util, undefined, '2026-12-11', SEM_PAUSAS)).toBeUndefined();
    expect(valorDoDia(util, undefined, '2026-12-14', pausas)).toBe('pulado');
  });

  it('cumprido e metaDe', () => {
    const num = habitoDe(comHabito({ tipo: 'numero', meta: 4 }));
    expect(metaDe(num)).toBe(4);
    expect(metaDe(util)).toBe(1);
    expect(cumprido(num, 4)).toBe(true);
    expect(cumprido(num, 3.9)).toBe(false);
    expect(cumprido(num, 'feito')).toBe(false);
    expect(cumprido(num, '9' as unknown as Registro)).toBe(false); // texto nunca cumpre, mesmo que pareça número
    expect(cumprido(util, 'feito')).toBe(true);
    expect(cumprido(util, 'pulado')).toBe(false);
    expect(cumprido(util, undefined)).toBe(false);
  });

  it('situacaoDoDia cobre todos os casos', () => {
    const num = habitoDe(comHabito({ tipo: 'numero', meta: 4 }));
    const ctx = { hoje: '2026-12-13', pausas };
    const registro = reg({ '2026-12-10': 'feito', '2026-12-11': 'pulado', '2026-12-09': 2 });
    expect(situacaoDoDia(util, registro, '2026-12-14', ctx)).toBe('futuro');
    expect(situacaoDoDia(util, registro, '2026-12-10', ctx)).toBe('feito');
    expect(situacaoDoDia(util, registro, '2026-12-11', ctx)).toBe('pulado');
    expect(situacaoDoDia(num, registro, '2026-12-09', ctx)).toBe('parcial');
    expect(situacaoDoDia(util, registro, '2026-12-08', ctx)).toBe('vazio');
    expect(situacaoDoDia(util, registro, '2026-12-12', ctx)).toBe('folga');
    expect(situacaoDoDia(util, undefined, '2026-12-12', ctx)).toBe('folga');
    expect(situacaoDoDia(util, undefined, '2026-12-13', ctx)).toBe('folga');
    expect(situacaoDoDia(util, undefined, '2026-12-11', { hoje: '2026-12-13', pausas: SEM_PAUSAS })).toBe('vazio');
    expect(situacaoDoDia(util, undefined, '2026-12-14', { hoje: '2026-12-15', pausas })).toBe('folga');
  });
});

describe('sequências', () => {
  const diario = habitoDe(comHabito());

  it('sem registros não há sequência', () => {
    expect(sequencias(diario, undefined, HOJE, SEM_PAUSAS)).toEqual({ atual: 0, melhor: 0 });
  });

  it('conta dias seguidos até hoje e guarda o recorde', () => {
    const registro = reg({
      '2026-12-01': 'feito',
      '2026-12-02': 'feito',
      '2026-12-03': 'feito',
      '2026-12-04': 'feito',
      '2026-12-05': 'feito',
      '2026-12-08': 'feito',
      '2026-12-09': 'feito',
      '2026-12-10': 'feito',
    });
    expect(sequencias(diario, registro, HOJE, SEM_PAUSAS)).toEqual({ atual: 3, melhor: 5 });
  });

  it('a atual vale até ontem: hoje em branco não quebra, dois dias em branco quebram', () => {
    const registro = reg({ '2026-12-09': 'feito', '2026-12-10': 'feito' });
    expect(sequencias(diario, registro, '2026-12-11', SEM_PAUSAS).atual).toBe(2);
    expect(sequencias(diario, registro, '2026-12-12', SEM_PAUSAS)).toEqual({ atual: 0, melhor: 2 });
  });

  it('pulado não quebra nem conta', () => {
    const registro = reg({ '2026-12-07': 'feito', '2026-12-08': 'pulado', '2026-12-09': 'feito' });
    expect(sequencias(diario, registro, '2026-12-10', SEM_PAUSAS)).toEqual({ atual: 2, melhor: 2 });
  });

  it('dia fora da frequência não quebra', () => {
    const util = habitoDe(comHabito({ diasDaSemana: [1, 2, 3, 4, 5] }));
    const registro = reg({ '2026-12-04': 'feito', '2026-12-07': 'feito' }); // sexta e segunda
    expect(sequencias(util, registro, '2026-12-08', SEM_PAUSAS)).toEqual({ atual: 2, melhor: 2 });
    expect(sequencias(util, registro, '2026-12-09', SEM_PAUSAS).atual).toBe(0);
  });

  it('dia de pausa não quebra', () => {
    const pausas: Pausa[] = [{ id: 'p', nome: 'Feriado', de: '2026-12-08', ate: '2026-12-09' }];
    const registro = reg({ '2026-12-07': 'feito', '2026-12-10': 'feito' });
    expect(sequencias(diario, registro, HOJE, pausas)).toEqual({ atual: 2, melhor: 2 });
    expect(sequencias(diario, registro, HOJE, SEM_PAUSAS)).toEqual({ atual: 1, melhor: 1 });
  });

  it('numérico abaixo da meta zera a corrida', () => {
    const num = habitoDe(comHabito({ tipo: 'numero', meta: 5 }));
    const registro = reg({ '2026-12-07': 5, '2026-12-08': 3, '2026-12-09': 6, '2026-12-10': 5 });
    expect(sequencias(num, registro, HOJE, SEM_PAUSAS)).toEqual({ atual: 2, melhor: 2 });
  });

  it('ignora registros depois do dia consultado', () => {
    const registro = reg({ '2026-12-09': 'feito', '2026-12-20': 'feito' });
    expect(sequencias(diario, registro, '2026-12-10', SEM_PAUSAS)).toEqual({ atual: 1, melhor: 1 });
  });
});

describe('ordem e limite dos registros', () => {
  const diario = habitoDe(comHabito());

  it('sequencias ordena os dias, seja qual for a ordem em que o mapa foi montado', () => {
    const registro = reg({ '2026-12-10': 'feito', '2026-12-05': 'feito', '2026-12-04': 'feito' });
    expect(sequencias(diario, registro, HOJE, SEM_PAUSAS)).toEqual({ atual: 1, melhor: 2 });
  });

  it('sequencias ignora registros depois do dia pedido', () => {
    const registro = reg({
      '2026-12-09': 'feito',
      '2026-12-10': 'feito',
      '2026-12-12': 'feito',
      '2026-12-13': 'feito',
      '2026-12-14': 'feito',
    });
    expect(sequencias(diario, registro, HOJE, SEM_PAUSAS)).toEqual({ atual: 2, melhor: 2 });
  });

  it('pontuacao ordena os dias, seja qual for a ordem em que o mapa foi montado', () => {
    const registro = reg({ '2026-12-10': 'feito', '2026-12-07': 'feito' });
    expect(pontuacao(diario, registro, HOJE, SEM_PAUSAS)).toBeCloseTo((1 - P) * P ** 2 * P + (1 - P), 10);
  });

  it('pontuacao ignora registros depois do dia pedido', () => {
    const registro = reg({ '2026-12-10': 'feito', '2026-12-12': 'feito' });
    expect(pontuacao(diario, registro, HOJE, SEM_PAUSAS)).toBeCloseTo(1 - P, 10);
  });

  it('taxaRecente parte do registro mais antigo, não do primeiro inserido', () => {
    const registro = reg({ '2026-12-10': 'feito', '2026-12-08': 'feito' });
    expect(taxaRecente(diario, registro, { hoje: HOJE, pausas: SEM_PAUSAS })).toBe(67); // 8, 9 e 10: 2 de 3
  });
});

describe('pontuação', () => {
  const diario = habitoDe(comHabito());

  it('sem registro vale zero', () => {
    expect(pontuacao(diario, undefined, HOJE, SEM_PAUSAS)).toBe(0);
  });

  it('um dia feito vale 1 - peso; dois seguidos acumulam', () => {
    expect(pontuacao(diario, reg({ [HOJE]: 'feito' }), HOJE, SEM_PAUSAS)).toBeCloseTo(1 - P, 10);
    const dois = reg({ '2026-12-10': 'feito', [HOJE]: 'feito' });
    expect(pontuacao(diario, dois, HOJE, SEM_PAUSAS)).toBeCloseTo((1 - P) * P + (1 - P), 10);
  });

  it('dias em branco no meio e no fim derrubam a pontuação', () => {
    const meio = reg({ '2026-12-07': 'feito', '2026-12-10': 'feito' });
    // 2 dias em branco entre os registros, 0 depois
    expect(pontuacao(diario, meio, '2026-12-10', SEM_PAUSAS)).toBeCloseTo((1 - P) * P ** 2 * P + (1 - P), 10);
    const fim = reg({ '2026-12-07': 'feito' });
    // 3 dias em branco até 11 (8, 9 e 10)
    expect(pontuacao(diario, fim, HOJE, SEM_PAUSAS)).toBeCloseTo((1 - P) * P ** 3, 10);
  });

  it('pulado e pausa não mexem', () => {
    const pulado = reg({ '2026-12-09': 'feito', '2026-12-10': 'pulado' });
    expect(pontuacao(diario, pulado, HOJE, SEM_PAUSAS)).toBeCloseTo(1 - P, 10);
    const pausas: Pausa[] = [{ id: 'p', nome: 'Férias', de: '2026-12-08', ate: '2026-12-10' }];
    expect(pontuacao(diario, reg({ '2026-12-07': 'feito' }), HOJE, pausas)).toBeCloseTo(1 - P, 10);
  });

  it('numérico conta a fração da meta, limitada a 1', () => {
    const num = habitoDe(comHabito({ tipo: 'numero', meta: 4 }));
    expect(pontuacao(num, reg({ [HOJE]: 2 }), HOJE, SEM_PAUSAS)).toBeCloseTo((1 - P) * 0.5, 10);
    expect(pontuacao(num, reg({ [HOJE]: 9 }), HOJE, SEM_PAUSAS)).toBeCloseTo(1 - P, 10);
    expect(pontuacao(num, reg({ [HOJE]: 'feito' }), HOJE, SEM_PAUSAS)).toBe(0);
  });

  it('sim ou não com número registrado conta zero', () => {
    expect(pontuacao(diario, reg({ [HOJE]: 3 }), HOJE, SEM_PAUSAS)).toBe(0);
  });
});

describe('taxa recente', () => {
  const diario = habitoDe(comHabito());
  const ctx = { hoje: HOJE, pausas: SEM_PAUSAS };

  it('sem registro não há taxa', () => {
    expect(taxaRecente(diario, undefined, ctx)).toBeNull();
  });

  it('conta a partir do primeiro registro e deixa hoje em branco de fora', () => {
    const registro = reg({ '2026-12-08': 'feito', '2026-12-10': 'feito' });
    expect(taxaRecente(diario, registro, ctx)).toBe(67); // 2 de 3 (8, 9 e 10)
  });

  it('hoje cumprido entra na conta', () => {
    const registro = reg({ '2026-12-09': 'feito', '2026-12-10': 'feito', [HOJE]: 'feito' });
    expect(taxaRecente(diario, registro, ctx)).toBe(100);
    expect(taxaRecente(diario, reg({ '2026-12-09': 'feito', [HOJE]: 5 }), ctx)).toBe(50); // 9 feito, 10 vazio; hoje não cumprido fica fora
  });

  it('pulado e folga ficam fora; a janela é configurável', () => {
    const util = habitoDe(comHabito({ diasDaSemana: [1, 2, 3, 4, 5] }));
    const registro = reg({ '2026-12-04': 'feito', '2026-12-07': 'pulado', '2026-12-08': 'feito' });
    // sexta 4 feito, sáb/dom folga, seg 7 pulado, ter 8 feito, qua 9 e qui 10 vazios
    expect(taxaRecente(util, registro, ctx)).toBe(50);
    expect(taxaRecente(util, registro, ctx, 2)).toBe(0); // só 10 conta (11 é hoje em branco)
  });

  it('sem dia a contar devolve null', () => {
    expect(taxaRecente(diario, reg({ [HOJE]: 'pulado' }), ctx)).toBeNull();
    expect(taxaRecente(diario, reg({ [HOJE]: 'feito' }), ctx, 0)).toBeNull();
  });
});

describe('grade e resumos', () => {
  it('habitosVisiveis põe os arquivados no fim e só com o pedido', () => {
    let e = criarHabito(comHabito(), 'h2', campos({ nome: 'B' }));
    e = criarHabito(e, 'h3', campos({ nome: 'C' }));
    e = arquivarHabito(e, 'h1');
    expect(habitosVisiveis(e, false).map((h) => h.id)).toEqual(['h2', 'h3']);
    expect(habitosVisiveis(e, true).map((h) => h.id)).toEqual(['h2', 'h3', 'h1']);
  });

  it('ultimosDias vai do mais antigo ao mais novo', () => {
    expect(ultimosDias(HOJE, 3)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11']);
    expect(ultimosDias(HOJE, 0)).toEqual([]);
  });

  it('semanasDoMapa devolve colunas de segunda a domingo até a semana de hoje', () => {
    const semanas = semanasDoMapa(HOJE, 2);
    expect(semanas).toHaveLength(2);
    expect(semanas[0]?.[0]).toBe('2026-11-30');
    expect(semanas[0]?.[6]).toBe('2026-12-06');
    expect(semanas[1]?.[0]).toBe('2026-12-07');
    expect(semanas[1]?.[6]).toBe('2026-12-13');
  });

  it('semanasDoMapa recua uma semana por coluna a partir da semana de hoje', () => {
    const semanas = semanasDoMapa(HOJE, 3);
    expect(semanas.map((s) => s[0])).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(semanas[0]?.[6]).toBe('2026-11-29');
  });

  it('resumoDoDia conta feitos e o que ainda é devido hoje', () => {
    let e = comHabito({}, 'a');
    e = criarHabito(e, 'b', campos());
    e = criarHabito(e, 'c', campos({ diasDaSemana: [6] }));
    e = criarHabito(e, 'd', campos());
    e = criarHabito(e, 'e', campos());
    e = criarHabito(e, 'f', campos({ tipo: 'numero', meta: 4 }));
    e = alternarMarca(e, 'a', HOJE);
    e = alternarMarca(alternarMarca(e, 'd', HOJE), 'd', HOJE);
    e = alternarMarca(e, 'e', HOJE);
    e = arquivarHabito(e, 'e');
    e = definirValor(e, 'f', HOJE, 2);
    // a feito; b vazio; c folga (sexta); d pulado; e arquivado; f parcial
    expect(resumoDoDia(e, HOJE)).toEqual({ feitos: 1, devidos: 3 });
    expect(resumoDoDia(vazio(), HOJE)).toEqual({ feitos: 0, devidos: 0 });
  });
});
