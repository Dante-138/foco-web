import { describe, expect, it } from 'vitest';
import { estadoAppVazio, type EstadoApp, type Tarefa } from '../../src/nucleo/app-foco.ts';
import {
  adicionarSubtarefa,
  agruparPorPrazo,
  alternarEstrela,
  alternarSubtarefa,
  buscarTarefas,
  concluidas,
  concluirTarefa,
  contagens,
  criarLista,
  criarTarefa,
  descreverRepeticao,
  desfazerConclusao,
  editarTarefa,
  escolherVisao,
  excluirLista,
  excluirSubtarefa,
  excluirTarefa,
  moverTarefa,
  ORDENS,
  ordenarTarefas,
  pendentes,
  porPrazo,
  proximaData,
  reabrirTarefa,
  renomearLista,
  renomearSubtarefa,
  repeticaoValida,
  restaurarTarefa,
  rotuloPrazo,
  tarefaPorId,
  tarefasDaVisao,
  textoProgresso,
} from '../../src/nucleo/tarefas.ts';

let n = 0;
const gerar = (): string => `g${String(++n)}`;
const HOJE = '2026-12-10'; // quinta-feira

function base(): EstadoApp {
  const e = estadoAppVazio(() => 'l1');
  return {
    ...e,
    listas: [
      { id: 'l1', nome: 'Minhas tarefas' },
      { id: 'l2', nome: 'Casa' },
    ],
    listaAtiva: 'l1',
  };
}

function tarefa(extra: Partial<Tarefa> = {}): Tarefa {
  return {
    id: 't1',
    listaId: 'l1',
    titulo: 'Tarefa',
    notas: '',
    prazo: null,
    hora: null,
    repeticao: null,
    avisos: [],
    estrela: false,
    feita: false,
    criadaEm: 1,
    feitaEm: null,
    subtarefas: [],
    ...extra,
  };
}

const com = (...tarefas: Tarefa[]): EstadoApp => ({ ...base(), tarefas });

describe('repetição', () => {
  it('valida', () => {
    expect(repeticaoValida({ cada: 1, unidade: 'dia' })).toBe(true);
    expect(repeticaoValida({ cada: 99, unidade: 'ano' })).toBe(true);
    expect(repeticaoValida(null)).toBe(false);
    expect(repeticaoValida({ cada: 0, unidade: 'dia' })).toBe(false);
    expect(repeticaoValida({ cada: 100, unidade: 'dia' })).toBe(false);
    expect(repeticaoValida({ cada: 1.5, unidade: 'dia' })).toBe(false);
    expect(repeticaoValida({ cada: 1, unidade: 'hora' })).toBe(false);
  });

  it('calcula a próxima data por unidade', () => {
    expect(proximaData('2026-12-10', { cada: 1, unidade: 'dia' }, '2026-12-10')).toBe('2026-12-11');
    expect(proximaData('2026-12-10', { cada: 2, unidade: 'semana' }, '2026-12-10')).toBe('2026-12-24');
    expect(proximaData('2026-01-31', { cada: 1, unidade: 'mes' }, '2026-01-31')).toBe('2026-02-28');
    expect(proximaData('2028-01-31', { cada: 1, unidade: 'mes' }, '2028-01-31')).toBe('2028-02-29');
    expect(proximaData('2026-11-15', { cada: 2, unidade: 'mes' }, '2026-11-15')).toBe('2027-01-15');
    expect(proximaData('2028-02-29', { cada: 1, unidade: 'ano' }, '2028-02-29')).toBe('2029-02-28');
  });

  it('pula ocorrências que ficaram para trás', () => {
    expect(proximaData('2026-12-01', { cada: 1, unidade: 'dia' }, '2026-12-10')).toBe('2026-12-10');
    expect(proximaData('2026-11-26', { cada: 1, unidade: 'semana' }, '2026-12-10')).toBe('2026-12-10');
    expect(proximaData('2026-11-26', { cada: 1, unidade: 'semana' }, '2026-12-11')).toBe('2026-12-17');
  });

  it('descreve', () => {
    expect(descreverRepeticao({ cada: 1, unidade: 'dia' })).toBe('todo dia');
    expect(descreverRepeticao({ cada: 1, unidade: 'semana' })).toBe('toda semana');
    expect(descreverRepeticao({ cada: 1, unidade: 'mes' })).toBe('todo mês');
    expect(descreverRepeticao({ cada: 1, unidade: 'ano' })).toBe('todo ano');
    expect(descreverRepeticao({ cada: 2, unidade: 'semana' })).toBe('a cada 2 semanas');
    expect(descreverRepeticao({ cada: 3, unidade: 'mes' })).toBe('a cada 3 meses');
    expect(descreverRepeticao({ cada: 3, unidade: 'xx' })).toBe('a cada 3 xx');
    expect(descreverRepeticao({ cada: 1, unidade: 'xx' })).toBe('');
  });

  it('descreve no plural de cada unidade', () => {
    expect(descreverRepeticao({ cada: 3, unidade: 'dia' })).toBe('a cada 3 dias');
    expect(descreverRepeticao({ cada: 2, unidade: 'ano' })).toBe('a cada 2 anos');
  });
});

describe('consultas', () => {
  it('textoProgresso', () => {
    expect(textoProgresso([])).toBe('');
    expect(textoProgresso([{ id: 'a', titulo: 'a', feita: true }])).toBe('1 de 1 subtarefa');
    expect(
      textoProgresso([
        { id: 'a', titulo: 'a', feita: true },
        { id: 'b', titulo: 'b', feita: false },
      ]),
    ).toBe('1 de 2 subtarefas');
  });

  it('rotuloPrazo', () => {
    expect(rotuloPrazo('2026-12-10', HOJE)).toBe('Hoje');
    expect(rotuloPrazo('2026-12-11', HOJE)).toBe('Amanhã');
    expect(rotuloPrazo('2026-12-09', HOJE)).toBe('Ontem');
    expect(rotuloPrazo('2026-12-14', HOJE)).toBe('seg, 14/12');
  });

  it('tarefasDaVisao, pendentes e concluidas', () => {
    const e = com(
      tarefa({ id: 'a' }),
      tarefa({ id: 'b', listaId: 'l2', estrela: true }),
      tarefa({ id: 'c', feita: true, feitaEm: 5 }),
      tarefa({ id: 'd', feita: true, feitaEm: 9, listaId: 'l2' }),
    );
    expect(tarefasDaVisao(e, 'l1').map((t) => t.id)).toEqual(['a', 'c']);
    expect(tarefasDaVisao(e, 'estrela').map((t) => t.id)).toEqual(['b']);
    expect(pendentes(e.tarefas).map((t) => t.id)).toEqual(['a', 'b']);
    expect(concluidas(e.tarefas).map((t) => t.id)).toEqual(['d', 'c']);
    expect(
      concluidas([tarefa({ id: 'x', feita: true }), tarefa({ id: 'y', feita: true, feitaEm: 2 })]).map((t) => t.id),
    ).toEqual(['y', 'x']);
    const nulas = [
      tarefa({ id: 'n1', feita: true }),
      tarefa({ id: 'n2', feita: true }),
      tarefa({ id: 'n3', feita: true, feitaEm: 4 }),
    ];
    expect(concluidas(nulas).map((t) => t.id)).toEqual(['n3', 'n1', 'n2']);
    expect(
      concluidas([tarefa({ id: 'n3', feita: true, feitaEm: 4 }), tarefa({ id: 'n1', feita: true })]).map((t) => t.id),
    ).toEqual(['n3', 'n1']);
    const jaOrdenadas = [
      tarefa({ id: 'p9', feita: true, feitaEm: 9 }),
      tarefa({ id: 'p5', feita: true, feitaEm: 5 }),
      tarefa({ id: 'p2', feita: true, feitaEm: 2 }),
    ];
    expect(concluidas(jaOrdenadas).map((t) => t.id)).toEqual(['p9', 'p5', 'p2']);
    expect(concluidas([...jaOrdenadas].reverse()).map((t) => t.id)).toEqual(['p9', 'p5', 'p2']);
    expect(tarefaPorId(e, 'b')?.listaId).toBe('l2');
    expect(tarefaPorId(e, 'zz')).toBeUndefined();
  });

  it('contagens contam só pendentes', () => {
    const e = com(
      tarefa({ id: 'a', estrela: true }),
      tarefa({ id: 'b', estrela: true, feita: true }),
      tarefa({ id: 'c', listaId: 'l2' }),
      tarefa({ id: 'd', listaId: 'orfa' }),
    );
    expect(contagens(e)).toEqual({ porLista: { l1: 1, l2: 1, orfa: 1 }, estrela: 1 });
    expect(contagens(base())).toEqual({ porLista: { l1: 0, l2: 0 }, estrela: 0 });
  });

  it('busca em título, notas e subtarefas sem acento nem caixa', () => {
    const lista = [
      tarefa({ id: 'a', titulo: 'Comprar pão' }),
      tarefa({ id: 'b', notas: 'ligar para JOÃO' }),
      tarefa({ id: 'c', subtarefas: [{ id: 's', titulo: 'Mercado', feita: false }] }),
    ];
    expect(buscarTarefas(lista, 'PAO').map((t) => t.id)).toEqual(['a']);
    expect(buscarTarefas(lista, ' joao ').map((t) => t.id)).toEqual(['b']);
    expect(buscarTarefas(lista, 'mercado').map((t) => t.id)).toEqual(['c']);
    expect(buscarTarefas(lista, 'nada')).toEqual([]);
    expect(buscarTarefas(lista, '  ')).toEqual(lista);
    expect(buscarTarefas(lista, '  ')).not.toBe(lista);
  });

  it('a busca reduz a caixa para minúscula: o ß não vira SS', () => {
    const lista = [tarefa({ id: 'a', titulo: 'Straße' })];
    expect(buscarTarefas(lista, 'STRAßE').map((t) => t.id)).toEqual(['a']);
    expect(buscarTarefas(lista, 'strasse')).toEqual([]);
  });
});

describe('ordem e grupos', () => {
  const a = tarefa({ id: 'a', titulo: 'banana', prazo: '2026-12-12', criadaEm: 3 });
  const b = tarefa({ id: 'b', titulo: 'Abacate', prazo: '2026-12-11', criadaEm: 2, estrela: true });
  const c = tarefa({ id: 'c', titulo: 'cereja', criadaEm: 5 });
  const d = tarefa({ id: 'd', titulo: 'Água', criadaEm: 4, estrela: true });
  const ids = (l: Tarefa[]): string[] => l.map((t) => t.id);

  it('por data', () => {
    expect(ids(ordenarTarefas([c, a, d, b], 'data'))).toEqual(['b', 'a', 'd', 'c']);
  });
  it('por estrela', () => {
    expect(ids(ordenarTarefas([c, a, d, b], 'estrela'))).toEqual(['b', 'd', 'a', 'c']);
  });
  it('por título sem diferenciar acento e caixa, desempate por criação', () => {
    expect(ids(ordenarTarefas([c, a, d, b], 'titulo'))).toEqual(['b', 'd', 'a', 'c']);
    const x = tarefa({ id: 'x', titulo: 'igual', criadaEm: 9 });
    const y = tarefa({ id: 'y', titulo: 'Igual', criadaEm: 1 });
    expect(ids(ordenarTarefas([x, y], 'titulo'))).toEqual(['y', 'x']);
  });
  it('por título, o número dentro do texto vale como número', () => {
    const dez = tarefa({ id: 'dez', titulo: 'Tarefa 10', criadaEm: 1 });
    const dois = tarefa({ id: 'dois', titulo: 'Tarefa 2', criadaEm: 2 });
    expect(ids(ordenarTarefas([dez, dois], 'titulo'))).toEqual(['dois', 'dez']);
  });
  it('lista as ordens na ordem de exibição, com o rótulo de cada uma', () => {
    expect(ORDENS).toEqual([
      { valor: 'data', rotulo: 'Data' },
      { valor: 'estrela', rotulo: 'Estrela' },
      { valor: 'titulo', rotulo: 'Título' },
      { valor: 'criacao', rotulo: 'Criação' },
    ]);
  });
  it('por criação, a mais nova primeiro', () => {
    expect(ids(ordenarTarefas([c, a, d, b], 'criacao'))).toEqual(['c', 'd', 'a', 'b']);
  });
  it('não muta a entrada', () => {
    const entrada = [c, a];
    ordenarTarefas(entrada, 'data');
    expect(ids(entrada)).toEqual(['c', 'a']);
  });
  it('porPrazo desempata por hora e por criação', () => {
    const cedo = tarefa({ id: 'e', prazo: '2026-12-11', hora: '08:00', criadaEm: 9 });
    const tarde = tarefa({ id: 'f', prazo: '2026-12-11', hora: '18:00', criadaEm: 1 });
    const semHora = tarefa({ id: 'g', prazo: '2026-12-11', criadaEm: 0 });
    const outraSemHora = tarefa({ id: 'h', prazo: '2026-12-11', criadaEm: 7 });
    expect(ids([semHora, tarde, outraSemHora, cedo].sort(porPrazo))).toEqual(['e', 'f', 'g', 'h']);
    expect(porPrazo(semHora, tarde)).toBeGreaterThan(0);
    expect(porPrazo(tarde, semHora)).toBeLessThan(0);
  });
  it('porPrazo compara as horas quando as duas tarefas têm hora', () => {
    const cedo = tarefa({ id: 'e', prazo: '2026-12-11', hora: '08:00', criadaEm: 9 });
    const tarde = tarefa({ id: 'f', prazo: '2026-12-11', hora: '18:00', criadaEm: 1 });
    expect(porPrazo(cedo, tarde)).toBeLessThan(0);
    expect(porPrazo(tarde, cedo)).toBeGreaterThan(0);
  });
  it('porPrazo sem hora nas duas desempata pela criação, a mais antiga primeiro', () => {
    const antiga = tarefa({ id: 'x', prazo: '2026-12-11', criadaEm: 1 });
    const nova = tarefa({ id: 'y', prazo: '2026-12-11', criadaEm: 2 });
    expect(porPrazo(antiga, nova)).toBeLessThan(0);
    expect(porPrazo(nova, antiga)).toBeGreaterThan(0);
  });
  it('porPrazo põe quem tem prazo antes de quem não tem, qualquer que seja a criação', () => {
    const comPrazo = tarefa({ id: 'p', prazo: '2026-12-20', criadaEm: 9 });
    const semPrazo = tarefa({ id: 's', criadaEm: 1 });
    expect(porPrazo(comPrazo, semPrazo)).toBeLessThan(0);
    expect(porPrazo(semPrazo, comPrazo)).toBeGreaterThan(0);
  });
  it('porPrazo: sinal exato nas duas ordens para cada combinação de prazo, hora e criação', () => {
    const sinal = (x: Tarefa, y: Tarefa): number[] => [Math.sign(porPrazo(x, y)), Math.sign(porPrazo(y, x))];
    const comHora = tarefa({ id: 'a', prazo: '2026-12-11', hora: '09:00', criadaEm: 9 });
    const outraSemHora = tarefa({ id: 'b', prazo: '2026-12-11', criadaEm: 1 });
    const tarde = tarefa({ id: 'c', prazo: '2026-12-11', hora: '18:00', criadaEm: 1 });
    const antiga = tarefa({ id: 'd', prazo: '2026-12-11', criadaEm: 1 });
    const nova = tarefa({ id: 'e', prazo: '2026-12-11', criadaEm: 2 });
    const comPrazo = tarefa({ id: 'f', prazo: '2026-12-20', criadaEm: 9 });
    const semPrazo = tarefa({ id: 'g', criadaEm: 1 });
    const outraSemPrazo = tarefa({ id: 'h', criadaEm: 2 });
    const mesmaCriacao = tarefa({ id: 'i', criadaEm: 1 });
    // Mesmo prazo, hora de um lado só: quem tem hora vem antes, mesmo criada depois.
    expect(sinal(comHora, outraSemHora)).toEqual([-1, 1]);
    // Mesmo prazo, horas diferentes: a hora mais cedo vem antes, mesmo criada depois.
    expect(sinal(comHora, tarde)).toEqual([-1, 1]);
    // Mesmo prazo, sem hora nos dois: decide a criação.
    expect(sinal(antiga, nova)).toEqual([-1, 1]);
    // Com prazo contra sem prazo: o com prazo vem antes, mesmo criado depois.
    expect(sinal(comPrazo, semPrazo)).toEqual([-1, 1]);
    // Sem prazo nos dois: decide a criação.
    expect(sinal(semPrazo, outraSemPrazo)).toEqual([-1, 1]);
    // Tudo igual: empate.
    expect(sinal(semPrazo, mesmaCriacao)).toEqual([0, 0]);
    expect(sinal(antiga, { ...antiga, id: 'j' })).toEqual([0, 0]);
  });

  it('agrupa por prazo na ordem, sem grupos vazios', () => {
    const lista = [
      tarefa({ id: 'sd' }),
      tarefa({ id: 'dep', prazo: '2026-12-18' }),
      tarefa({ id: 'sem7', prazo: '2026-12-17' }),
      tarefa({ id: 'sem2', prazo: '2026-12-12' }),
      tarefa({ id: 'am', prazo: '2026-12-11' }),
      tarefa({ id: 'hj', prazo: HOJE }),
      tarefa({ id: 'at', prazo: '2026-12-09' }),
    ];
    const grupos = agruparPorPrazo(lista, HOJE);
    expect(grupos.map((g) => [g.chave, g.rotulo, ids(g.tarefas)])).toEqual([
      ['atrasadas', 'Atrasadas', ['at']],
      ['hoje', 'Hoje', ['hj']],
      ['amanha', 'Amanhã', ['am']],
      ['semana', 'Próximos 7 dias', ['sem2', 'sem7']],
      ['depois', 'Depois', ['dep']],
      ['sem-data', 'Sem data', ['sd']],
    ]);
    expect(agruparPorPrazo([tarefa({ id: 'sd' })], HOJE).map((g) => g.chave)).toEqual(['sem-data']);
    expect(agruparPorPrazo([], HOJE)).toEqual([]);
  });
});

describe('tarefas', () => {
  it('cria com título aparado, na lista ativa e no fim', () => {
    const e = criarTarefa(
      com(tarefa()),
      { id: 'n', titulo: '  Pagar conta  ', prazo: '2026-12-11', hora: '09:30' },
      77,
    );
    expect(e.tarefas).toHaveLength(2);
    expect(e.tarefas[1]).toEqual({
      id: 'n',
      listaId: 'l1',
      titulo: 'Pagar conta',
      notas: '',
      prazo: '2026-12-11',
      hora: '09:30',
      repeticao: null,
      avisos: [],
      estrela: false,
      feita: false,
      criadaEm: 77,
      feitaEm: null,
      subtarefas: [],
    });
  });

  it('cria com lista, notas e estrela; lista inválida cai na ativa; hora sem prazo some', () => {
    const e = criarTarefa(
      base(),
      { id: 'n', titulo: 'x', listaId: 'l2', notas: ' nota ', estrela: true, hora: '10:00' },
      1,
    );
    expect(e.tarefas[0]).toMatchObject({ listaId: 'l2', notas: 'nota', estrela: true, prazo: null, hora: null });
    const f = criarTarefa(base(), { id: 'n', titulo: 'x', listaId: 'nao', prazo: 'lixo' }, 1);
    expect(f.tarefas[0]).toMatchObject({ listaId: 'l1', prazo: null });
    const g = criarTarefa({ ...base(), listaAtiva: 'estrela' }, { id: 'n', titulo: 'x' }, 1);
    expect(g.tarefas[0]?.listaId).toBe('l1');
    const h = criarTarefa({ ...base(), listas: [], listaAtiva: 'estrela' }, { id: 'n', titulo: 'x' }, 1);
    expect(h.tarefas[0]?.listaId).toBe('');
  });

  it('sem lista informada, cria na lista ativa mesmo quando ela não é a primeira', () => {
    const e = criarTarefa({ ...base(), listaAtiva: 'l2' }, { id: 'n', titulo: 'x' }, 1);
    expect(e.tarefas[0]?.listaId).toBe('l2');
  });

  it('título vazio ou id repetido não cria', () => {
    const e = com(tarefa());
    expect(criarTarefa(e, { id: 'n', titulo: '   ' }, 1)).toBe(e);
    expect(criarTarefa(e, { id: 't1', titulo: 'x' }, 1)).toBe(e);
  });

  it('corta o título no limite', () => {
    const e = criarTarefa(base(), { id: 'n', titulo: 'a'.repeat(300) }, 1);
    expect(e.tarefas[0]?.titulo).toHaveLength(200);
  });

  it('tira os espaços antes de cortar no limite e de novo depois do corte', () => {
    const espacosAntes = criarTarefa(base(), { id: 'n', titulo: `${' '.repeat(250)}x` }, 1);
    expect(espacosAntes.tarefas[0]?.titulo).toBe('x');
    const espacoNoCorte = criarTarefa(base(), { id: 'n', titulo: `${'a'.repeat(199)} b` }, 1);
    expect(espacoNoCorte.tarefas[0]?.titulo).toBe('a'.repeat(199));
  });

  it('edita campos e normaliza prazo', () => {
    const e = com(tarefa({ prazo: '2026-12-11', hora: '08:00', repeticao: { cada: 1, unidade: 'dia' }, avisos: [1] }));
    const f = editarTarefa(e, 't1', {
      titulo: ' Novo ',
      notas: ' n ',
      estrela: true,
      listaId: 'l2',
      hora: '09:15',
      repeticao: { cada: 2, unidade: 'semana' },
    });
    expect(f.tarefas[0]).toMatchObject({
      titulo: 'Novo',
      notas: 'n',
      estrela: true,
      listaId: 'l2',
      hora: '09:15',
      prazo: '2026-12-11',
      repeticao: { cada: 2, unidade: 'semana' },
      avisos: [1],
    });
    expect(e.tarefas[0]?.titulo).toBe('Tarefa');
  });

  it('tirar o prazo remove hora, repetição e avisos', () => {
    const e = com(tarefa({ prazo: '2026-12-11', hora: '08:00', repeticao: { cada: 1, unidade: 'dia' }, avisos: [1] }));
    const f = editarTarefa(e, 't1', { prazo: null });
    expect(f.tarefas[0]).toMatchObject({ prazo: null, hora: null, repeticao: null, avisos: [] });
  });

  it('ignora valores inválidos na edição', () => {
    const e = com(tarefa({ prazo: '2026-12-11', hora: '08:00', repeticao: { cada: 1, unidade: 'dia' } }));
    const f = editarTarefa(e, 't1', {
      titulo: '  ',
      prazo: 'lixo',
      hora: '99:99',
      repeticao: { cada: 0, unidade: 'dia' },
      listaId: 'nao',
    });
    expect(f.tarefas[0]).toMatchObject({
      titulo: 'Tarefa',
      prazo: '2026-12-11',
      hora: null,
      repeticao: null,
      listaId: 'l1',
    });
    const g = editarTarefa(e, 't1', {});
    expect(g.tarefas[0]).toMatchObject({ titulo: 'Tarefa', hora: '08:00', repeticao: { cada: 1, unidade: 'dia' } });
    expect(editarTarefa(e, 'zz', { titulo: 'x' })).toBe(e);
  });

  it('define prazo numa tarefa sem data', () => {
    const f = editarTarefa(com(tarefa()), 't1', { prazo: '2026-12-20', hora: '07:00' });
    expect(f.tarefas[0]).toMatchObject({ prazo: '2026-12-20', hora: '07:00' });
  });

  it('estrela e mover', () => {
    const e = com(tarefa());
    expect(alternarEstrela(e, 't1').tarefas[0]?.estrela).toBe(true);
    expect(alternarEstrela(alternarEstrela(e, 't1'), 't1').tarefas[0]?.estrela).toBe(false);
    expect(alternarEstrela(e, 'zz')).toBe(e);
    const duas = com(tarefa({ id: 'a' }), tarefa({ id: 'b' }));
    const marcada = alternarEstrela(duas, 'b');
    expect(marcada.tarefas.map((t) => t.estrela)).toEqual([false, true]);
    expect(marcada.tarefas[0]).toBe(duas.tarefas[0]);
    expect(moverTarefa(e, 't1', 'l2').tarefas[0]?.listaId).toBe('l2');
    expect(moverTarefa(e, 't1', 'nao').tarefas[0]?.listaId).toBe('l1');
  });

  it('conclui e reabre tarefa simples', () => {
    const e = com(tarefa());
    const op = { agora: 500, hoje: HOJE, proximoId: 'p', gerarId: gerar };
    const f = concluirTarefa(e, 't1', op);
    expect(f.tarefas).toHaveLength(1);
    expect(f.tarefas[0]).toMatchObject({ feita: true, feitaEm: 500 });
    expect(concluirTarefa(f, 't1', op)).toBe(f);
    expect(concluirTarefa(e, 'zz', op)).toBe(e);
    const g = reabrirTarefa(f, 't1');
    expect(g.tarefas[0]).toMatchObject({ feita: false, feitaEm: null });
    expect(reabrirTarefa(e, 'zz')).toBe(e);
  });

  it('só cria a próxima quando a tarefa tem repetição e prazo', () => {
    const op = { agora: 500, hoje: HOJE, proximoId: 'p', gerarId: gerar };
    const soPrazo = concluirTarefa(com(tarefa({ prazo: '2026-12-08' })), 't1', op);
    expect(soPrazo.tarefas.map((t) => t.id)).toEqual(['t1']);
    const soRepeticao = concluirTarefa(com(tarefa({ repeticao: { cada: 1, unidade: 'dia' } })), 't1', op);
    expect(soRepeticao.tarefas.map((t) => t.id)).toEqual(['t1']);
  });

  it('concluir tarefa que repete cria a próxima logo depois, como no app', () => {
    const rep = tarefa({
      id: 'r',
      prazo: '2026-12-08',
      hora: '07:00',
      repeticao: { cada: 1, unidade: 'dia' },
      avisos: [1],
      estrela: true,
      subtarefas: [{ id: 's1', titulo: 'passo', feita: true }],
    });
    const e = com(tarefa({ id: 'antes' }), rep, tarefa({ id: 'depois' }));
    const f = concluirTarefa(e, 'r', { agora: 900, hoje: HOJE, proximoId: 'prox', gerarId: () => 'novo' });
    expect(f.tarefas.map((t) => t.id)).toEqual(['antes', 'r', 'prox', 'depois']);
    expect(f.tarefas[1]).toMatchObject({ feita: true, feitaEm: 900, repeticao: null, prazo: '2026-12-08' });
    expect(f.tarefas[2]).toEqual({
      ...rep,
      id: 'prox',
      prazo: HOJE,
      avisos: [1],
      feita: false,
      feitaEm: null,
      criadaEm: 900,
      subtarefas: [{ id: 'novo', titulo: 'passo', feita: false }],
    });
    expect(f.tarefas[1]?.subtarefas[0]?.feita).toBe(true);
  });

  it('desfazer a conclusão devolve a repetição e tira a próxima', () => {
    const rep = tarefa({ id: 'r', prazo: HOJE, repeticao: { cada: 1, unidade: 'semana' } });
    const e = com(rep);
    const f = concluirTarefa(e, 'r', { agora: 5, hoje: HOJE, proximoId: 'prox', gerarId: gerar });
    expect(f.tarefas).toHaveLength(2);
    const g = desfazerConclusao(f, { id: 'r', repeticao: rep.repeticao, proximoId: 'prox' });
    expect(g.tarefas).toEqual([rep]);
    const simples = desfazerConclusao(
      concluirTarefa(com(tarefa()), 't1', { agora: 5, hoje: HOJE, proximoId: 'x', gerarId: gerar }),
      {
        id: 't1',
        repeticao: null,
        proximoId: 'x',
      },
    );
    expect(simples.tarefas).toEqual([tarefa()]);
  });

  it('exclui e restaura na mesma posição', () => {
    const e = com(tarefa({ id: 'a' }), tarefa({ id: 'b' }), tarefa({ id: 'c' }));
    const f = excluirTarefa(e, 'b');
    expect(f.tarefas.map((t) => t.id)).toEqual(['a', 'c']);
    expect(excluirTarefa(e, 'zz')).toBe(e);
    const b = tarefa({ id: 'b' });
    expect(restaurarTarefa(f, b, 1).tarefas.map((t) => t.id)).toEqual(['a', 'b', 'c']);
    expect(restaurarTarefa(f, b, 99).tarefas.map((t) => t.id)).toEqual(['a', 'c', 'b']);
    expect(restaurarTarefa(f, b, -3).tarefas.map((t) => t.id)).toEqual(['b', 'a', 'c']);
    expect(restaurarTarefa(e, b, 0)).toBe(e);
    expect(restaurarTarefa(f, tarefa({ id: 'b', listaId: 'sumiu' }), 0).tarefas[0]?.listaId).toBe('l1');
    expect(restaurarTarefa({ ...f, listas: [] }, tarefa({ id: 'b', listaId: 'sumiu' }), 0).tarefas[0]?.listaId).toBe(
      'sumiu',
    );
  });
});

describe('subtarefas', () => {
  it('adiciona, marca, renomeia e exclui', () => {
    let e = com(tarefa());
    e = adicionarSubtarefa(e, 't1', { id: 's1', titulo: '  passo um ' });
    e = adicionarSubtarefa(e, 't1', { id: 's2', titulo: 'passo dois' });
    expect(e.tarefas[0]?.subtarefas).toEqual([
      { id: 's1', titulo: 'passo um', feita: false },
      { id: 's2', titulo: 'passo dois', feita: false },
    ]);
    e = alternarSubtarefa(e, 't1', 's2');
    expect(e.tarefas[0]?.subtarefas.map((s) => s.feita)).toEqual([false, true]);
    e = alternarSubtarefa(e, 't1', 's2');
    expect(e.tarefas[0]?.subtarefas.map((s) => s.feita)).toEqual([false, false]);
    e = renomearSubtarefa(e, 't1', 's1', ' Novo nome ');
    expect(e.tarefas[0]?.subtarefas.map((s) => s.titulo)).toEqual(['Novo nome', 'passo dois']);
    e = excluirSubtarefa(e, 't1', 's1');
    expect(e.tarefas[0]?.subtarefas.map((s) => s.id)).toEqual(['s2']);
  });

  it('recusa título vazio, tarefa inexistente, id repetido e passar do limite', () => {
    const e = com(tarefa({ subtarefas: [{ id: 's1', titulo: 'a', feita: false }] }));
    expect(adicionarSubtarefa(e, 't1', { id: 'x', titulo: ' ' })).toBe(e);
    expect(adicionarSubtarefa(e, 'zz', { id: 'x', titulo: 'a' })).toBe(e);
    expect(adicionarSubtarefa(e, 't1', { id: 's1', titulo: 'a' })).toBe(e);
    expect(renomearSubtarefa(e, 't1', 's1', '  ')).toBe(e);
    expect(alternarSubtarefa(e, 'zz', 's1')).toBe(e);
    const cheia = com(
      tarefa({
        subtarefas: Array.from({ length: 30 }, (_, i) => ({ id: `s${String(i)}`, titulo: 'x', feita: false })),
      }),
    );
    expect(adicionarSubtarefa(cheia, 't1', { id: 'novo', titulo: 'x' })).toBe(cheia);
    const quase = com(
      tarefa({
        subtarefas: Array.from({ length: 29 }, (_, i) => ({ id: `s${String(i)}`, titulo: 'x', feita: false })),
      }),
    );
    expect(adicionarSubtarefa(quase, 't1', { id: 'novo', titulo: 'x' }).tarefas[0]?.subtarefas).toHaveLength(30);
  });

  it('subtarefa inexistente não muda o conteúdo', () => {
    const e = com(tarefa({ subtarefas: [{ id: 's1', titulo: 'a', feita: false }] }));
    expect(alternarSubtarefa(e, 't1', 'zz').tarefas[0]?.subtarefas).toEqual([{ id: 's1', titulo: 'a', feita: false }]);
  });
});

describe('listas', () => {
  it('cria e renomeia', () => {
    const e = criarLista(base(), { id: 'l3', nome: '  Trabalho ' });
    expect(e.listas.map((l) => l.nome)).toEqual(['Minhas tarefas', 'Casa', 'Trabalho']);
    expect(criarLista(e, { id: 'l4', nome: ' ' })).toBe(e);
    expect(criarLista(e, { id: 'l3', nome: 'outra' })).toBe(e);
    const f = renomearLista(e, 'l2', ' Lar ');
    expect(f.listas.map((l) => l.nome)).toEqual(['Minhas tarefas', 'Lar', 'Trabalho']);
    expect(renomearLista(e, 'l2', '')).toBe(e);
    expect(renomearLista(e, 'zz', 'x')).toBe(e);
  });

  it('exclui a lista com as tarefas e acerta a lista ativa', () => {
    const e = {
      ...com(tarefa({ id: 'a' }), tarefa({ id: 'b', listaId: 'l2' }), tarefa({ id: 'c', listaId: 'l2' })),
      listaAtiva: 'l2',
    };
    const f = excluirLista(e, 'l2');
    expect(f.listas.map((l) => l.id)).toEqual(['l1']);
    expect(f.tarefas.map((t) => t.id)).toEqual(['a']);
    expect(f.listaAtiva).toBe('l1');
    const g = excluirLista({ ...e, listaAtiva: 'l1' }, 'l2');
    expect(g.listaAtiva).toBe('l1');
    expect(excluirLista(e, 'zz')).toBe(e);
  });

  it('excluir outra lista não troca a lista ativa', () => {
    const e = { ...base(), listas: [...base().listas, { id: 'l3', nome: 'Trabalho' }], listaAtiva: 'l3' };
    expect(excluirLista(e, 'l2').listaAtiva).toBe('l3');
  });

  it('nunca fica sem lista', () => {
    const e = { ...base(), listas: [{ id: 'l1', nome: 'Única' }] };
    expect(excluirLista(e, 'l1')).toBe(e);
  });

  it('escolhe a visão', () => {
    const e = base();
    expect(escolherVisao(e, 'l2').listaAtiva).toBe('l2');
    expect(escolherVisao(e, 'estrela').listaAtiva).toBe('estrela');
    expect(escolherVisao(e, 'l1')).toBe(e);
    expect(escolherVisao(e, 'zz')).toBe(e);
  });
});
