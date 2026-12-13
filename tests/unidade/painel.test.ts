import { describe, expect, it } from 'vitest';
import {
  estadoAppVazio,
  type EstadoApp,
  type Habito,
  type ItemRotina,
  type Rotina,
  type Tarefa,
} from '../../src/nucleo/app-foco.ts';
import { abertasDaLista } from '../../src/nucleo/fluxo.ts';
import {
  LIMITE_CAIXA_PAINEL,
  agendaDoDia,
  agoraDaRotina,
  caixaDoPainel,
  fechamentoDoDia,
  fraseDaVisao,
  habitosDoDia,
  metasDaSemana,
  numerosDoDia,
  saudacao,
  tarefasDoDia,
} from '../../src/nucleo/painel.ts';
import { estadoWebVazio, type EstadoWeb } from '../../src/nucleo/web.ts';

const HOJE = '2026-12-11'; // sexta-feira (5)
const diaDe = (ms: number): string => (ms < 1000 ? '2026-12-11' : '2026-12-10');

const base = (): EstadoApp => estadoAppVazio(() => 'lista');

const tarefa = (id: string, prazo: string | null, resto: Partial<Tarefa> = {}): Tarefa => ({
  id,
  listaId: 'lista',
  titulo: id,
  notas: '',
  prazo,
  hora: null,
  repeticao: null,
  avisos: [],
  estrela: false,
  feita: false,
  criadaEm: 1,
  feitaEm: null,
  subtarefas: [],
  ...resto,
});

const habito = (id: string, resto: Partial<Habito> = {}): Habito => ({
  id,
  nome: id,
  cor: 'azul',
  tipo: 'simnao',
  unidade: null,
  meta: null,
  arquivado: false,
  diasDaSemana: [0, 1, 2, 3, 4, 5, 6],
  lembrete: null,
  ...resto,
});

const item = (id: string, hora: string | null = null): ItemRotina => ({
  id,
  tipo: 'item',
  texto: id,
  hora,
  habitoId: null,
});
const secao = (id: string): ItemRotina => ({ id, tipo: 'secao', texto: id, hora: null, habitoId: null });
const rotina = (itens: ItemRotina[], dias = [5]): Rotina => ({ id: 'r1', nome: 'Manhã', diasDaSemana: dias, itens });

describe('saudacao', () => {
  it('troca nas fronteiras de 12h e 18h', () => {
    expect(saudacao(0)).toBe('Bom dia');
    expect(saudacao(11 * 60 + 59)).toBe('Bom dia');
    expect(saudacao(12 * 60)).toBe('Boa tarde');
    expect(saudacao(17 * 60 + 59)).toBe('Boa tarde');
    expect(saudacao(18 * 60)).toBe('Boa noite');
    expect(saudacao(23 * 60 + 59)).toBe('Boa noite');
  });
});

describe('fraseDaVisao', () => {
  it('devolve a frase sem espaços e null quando vazia', () => {
    const web = estadoWebVazio();
    expect(fraseDaVisao(web)).toBeNull();
    expect(fraseDaVisao({ ...web, visao: { ...web.visao, frase: '   ' } })).toBeNull();
    expect(fraseDaVisao({ ...web, visao: { ...web.visao, frase: ' Foco ' } })).toBe('Foco');
  });
});

describe('tarefasDoDia', () => {
  const app = {
    ...base(),
    tarefas: [
      tarefa('amanha', '2026-12-12'),
      tarefa('hoje-tarde', HOJE, { hora: '15:00' }),
      tarefa('atrasada', '2026-12-09'),
      tarefa('sem-prazo', null),
      tarefa('feita', HOJE, { feita: true }),
      tarefa('hoje-cedo', HOJE, { hora: '08:00' }),
    ],
  };

  it('junta atrasadas e de hoje, atrasadas primeiro, sem feitas, sem prazo e futuras', () => {
    const r = tarefasDoDia(app, HOJE);
    expect(r.itens.map((t) => t.id)).toEqual(['atrasada', 'hoje-cedo', 'hoje-tarde']);
    expect(r).toMatchObject({ total: 3, atrasadas: 1, deHoje: 2 });
  });

  it('o limite corta a lista mas não a contagem', () => {
    const r = tarefasDoDia(app, HOJE, 2);
    expect(r.itens.map((t) => t.id)).toEqual(['atrasada', 'hoje-cedo']);
    expect(r.total).toBe(3);
  });

  it('usa o limite padrão de 7', () => {
    const muitas = { ...base(), tarefas: Array.from({ length: 9 }, (_, n) => tarefa(`t${String(n)}`, HOJE)) };
    expect(tarefasDoDia(muitas, HOJE).itens).toHaveLength(7);
  });

  it('estado vazio', () => {
    expect(tarefasDoDia(base(), HOJE)).toEqual({ itens: [], total: 0, atrasadas: 0, deHoje: 0 });
  });
});

describe('caixaDoPainel', () => {
  const ideias = (n: number): Tarefa[] =>
    Array.from({ length: n }, (_, i) => tarefa(`i${String(i)}`, null, { listaId: 'ideias', criadaEm: 100 + i }));
  const comIdeias = (n: number): EstadoApp => ({ ...base(), tarefas: ideias(n) });

  it('o limite padrão é 6', () => {
    expect(LIMITE_CAIXA_PAINEL).toBe(6);
  });

  it('caixa vazia', () => {
    expect(caixaDoPainel(base(), 'ideias')).toEqual({ itens: [], total: 0 });
  });

  it('com exatamente o limite, o total é o número de itens', () => {
    const r = caixaDoPainel(comIdeias(6), 'ideias');
    expect(r.itens).toHaveLength(6);
    expect(r.total).toBe(6);
  });

  it('com o limite mais um, sobra uma fora', () => {
    const r = caixaDoPainel(comIdeias(7), 'ideias');
    expect(r.itens).toHaveLength(6);
    expect(r.total).toBe(7);
  });

  it('com 9 abertas, os 6 itens são os 6 primeiros de abertasDaLista e o total é 9', () => {
    const app = comIdeias(9);
    const r = caixaDoPainel(app, 'ideias');
    expect(r.itens.map((t) => t.id)).toEqual(
      abertasDaLista(app, 'ideias')
        .slice(0, 6)
        .map((t) => t.id),
    );
    expect(r.itens.map((t) => t.id)).toEqual(['i8', 'i7', 'i6', 'i5', 'i4', 'i3']);
    expect(r.total).toBe(9);
  });

  it('tarefa feita e tarefa de outra lista não contam', () => {
    const app: EstadoApp = {
      ...base(),
      tarefas: [
        tarefa('aberta', null, { listaId: 'problemas' }),
        tarefa('feita', null, { listaId: 'problemas', feita: true }),
        tarefa('outra-lista', null, { listaId: 'ideias' }),
        tarefa('comum', null),
      ],
    };
    const r = caixaDoPainel(app, 'problemas');
    expect(r.itens.map((t) => t.id)).toEqual(['aberta']);
    expect(r.total).toBe(1);
  });

  it('o limite passado na chamada vale', () => {
    const r = caixaDoPainel(comIdeias(5), 'ideias', 2);
    expect(r.itens.map((t) => t.id)).toEqual(['i4', 'i3']);
    expect(r.total).toBe(5);
  });
});

describe('habitosDoDia', () => {
  const comHabitos = (habitos: Habito[], registros: EstadoApp['registros'], pausas: EstadoApp['pausas'] = []) => ({
    ...base(),
    habitos,
    registros,
    pausas,
  });

  it('lista só os ativos agendados hoje e fora de pausa', () => {
    const app = comHabitos(
      [
        habito('a'),
        habito('arquivado', { arquivado: true }),
        habito('so-segunda', { diasDaSemana: [1] }),
        habito('em-pausa'),
      ],
      {},
      [{ id: 'p', nome: 'p', de: '2026-12-01', ate: '2026-12-31' }],
    );
    expect(habitosDoDia(app, HOJE)).toEqual([]);
    const sem = { ...app, pausas: [] };
    expect(habitosDoDia(sem, HOJE).map((x) => x.habito.id)).toEqual(['a', 'em-pausa']);
  });

  it('destaca o hábito com sequência que ficou em branco hoje', () => {
    const app = comHabitos([habito('a'), habito('b'), habito('c')], {
      a: { '2026-12-09': 'feito', '2026-12-10': 'feito' },
      b: { '2026-12-09': 'feito', '2026-12-10': 'feito', [HOJE]: 'feito' },
      c: { '2026-12-09': 'feito', [HOJE]: 'pulado' },
    });
    const [a, b, c] = habitosDoDia(app, HOJE);
    expect(a).toMatchObject({ situacao: 'vazio', emRisco: true, valor: undefined });
    expect(b).toMatchObject({ situacao: 'feito', emRisco: false, valor: 'feito' });
    expect(c).toMatchObject({ situacao: 'pulado', emRisco: false });
  });

  it('sem sequência não há risco, e numérico parcial com sequência está em risco', () => {
    const app = comHabitos([habito('novo'), habito('agua', { tipo: 'numero', meta: 3, unidade: 'copos' })], {
      agua: { '2026-12-09': 3, '2026-12-10': 4, [HOJE]: 1 },
    });
    const [novo, agua] = habitosDoDia(app, HOJE);
    expect(novo).toMatchObject({ situacao: 'vazio', emRisco: false });
    expect(agua).toMatchObject({ situacao: 'parcial', emRisco: true, valor: 1 });
  });

  it('numérico que bateu a meta não está em risco', () => {
    const app = comHabitos([habito('agua', { tipo: 'numero', meta: 3 })], {
      agua: { '2026-12-10': 3, [HOJE]: 3 },
    });
    expect(habitosDoDia(app, HOJE)[0]).toMatchObject({ situacao: 'feito', emRisco: false });
  });
});

describe('agoraDaRotina', () => {
  const comRotina = (r: Rotina, marcadas: string[] = []): EstadoApp => ({
    ...base(),
    rotinas: [r],
    rotinaAtiva: r.id,
    marcasRotina: { data: HOJE, porRotina: { r1: marcadas } },
  });

  it('sem rotina no dia devolve null', () => {
    expect(agoraDaRotina(base(), HOJE, 600)).toBeNull();
    expect(agoraDaRotina(comRotina(rotina([item('a')], [1])), HOJE, 600)).toBeNull();
  });

  it('traz progresso, horário atual e próximo, e os próximos itens sem marca', () => {
    const r = rotina([secao('s'), item('a', '07:00'), item('b', '09:00'), item('c', '10:30'), item('d'), item('e')]);
    const agora = agoraDaRotina(comRotina(r, ['d']), HOJE, 9 * 60 + 30);
    expect(agora?.rotina.id).toBe('r1');
    expect(agora?.progresso).toEqual({ total: 5, feitos: 1, percentual: 20 });
    expect(agora?.horario).toMatchObject({ atrasados: 1, faltam: 60 });
    expect(agora?.horario.atual?.id).toBe('b');
    expect(agora?.horario.proximo?.id).toBe('c');
    expect(agora?.proximos.map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('o limite dos próximos é configurável e rotina sem itens fica vazia', () => {
    const r = rotina([item('a'), item('b'), item('c')]);
    expect(agoraDaRotina(comRotina(r), HOJE, 0, 2)?.proximos.map((i) => i.id)).toEqual(['a', 'b']);
    const vazia = agoraDaRotina(comRotina(rotina([])), HOJE, 0);
    expect(vazia?.proximos).toEqual([]);
    expect(vazia?.progresso.percentual).toBe(0);
  });
});

describe('numerosDoDia', () => {
  const web: EstadoWeb = {
    ...estadoWebVazio(),
    sessoesFoco: [
      { id: 's1', inicio: 0, minutos: 25, rotulo: '' },
      { id: 's2', inicio: 1, minutos: 30, rotulo: '' },
      { id: 's3', inicio: 5000, minutos: 99, rotulo: '' },
    ],
  };

  it('vazio: tudo zerado e sem rotina', () => {
    expect(numerosDoDia({ app: base(), web: estadoWebVazio(), hoje: HOJE, diaDe })).toEqual({
      tarefas: { total: 0, atrasadas: 0 },
      habitos: { feitos: 0, devidos: 0 },
      rotina: { existe: false, percentual: 0 },
      foco: { minutos: 0 },
    });
  });

  it('conta tarefas, hábitos, rotina e minutos de foco do dia', () => {
    const app: EstadoApp = {
      ...base(),
      tarefas: [tarefa('a', HOJE), tarefa('b', '2026-12-01'), tarefa('c', '2026-12-20')],
      habitos: [habito('h1'), habito('h2')],
      registros: { h1: { [HOJE]: 'feito' } },
      rotinas: [rotina([item('x'), item('y'), item('z'), item('w')])],
      marcasRotina: { data: HOJE, porRotina: { r1: ['x'] } },
    };
    expect(numerosDoDia({ app, web, hoje: HOJE, diaDe })).toEqual({
      tarefas: { total: 2, atrasadas: 1 },
      habitos: { feitos: 1, devidos: 2 },
      rotina: { existe: true, percentual: 25 },
      foco: { minutos: 55 },
    });
  });
});

describe('agendaDoDia', () => {
  it('traz os itens do dia e o próximo alarme', () => {
    const app: EstadoApp = { ...base(), tarefas: [tarefa('t', HOJE, { hora: '10:00' })] };
    const web: EstadoWeb = {
      ...estadoWebVazio(),
      alarmes: [{ id: 'a', rotulo: 'Remédio', hora: '14:00', dias: [], data: HOJE, ligado: true }],
    };
    const r = agendaDoDia(app, web, HOJE, 12 * 60);
    expect(r.itens.map((i) => i.titulo)).toEqual(['t']);
    expect(r.alarme).toMatchObject({ dia: HOJE, hora: '14:00', titulo: 'Remédio' });
  });

  it('sem nada, lista vazia e alarme null; alarme que já passou não vale', () => {
    const vazio = agendaDoDia(base(), estadoWebVazio(), HOJE, 600);
    expect(vazio).toEqual({ itens: [], alarme: null });
    const web: EstadoWeb = {
      ...estadoWebVazio(),
      alarmes: [{ id: 'a', rotulo: 'x', hora: '08:00', dias: [], data: HOJE, ligado: true }],
    };
    expect(agendaDoDia(base(), web, HOJE, 12 * 60).alarme).toBeNull();
  });
});

describe('metasDaSemana', () => {
  it('só as metas do horizonte semana no período atual', () => {
    const meta = (id: string, horizonte: 'semana' | 'mes', periodo: string) => ({
      id,
      titulo: id,
      horizonte,
      periodo,
      progresso: 10,
      feita: false,
      notas: '',
      criadaEm: 1,
    });
    const web: EstadoWeb = {
      ...estadoWebVazio(),
      metas: [meta('esta', 'semana', '2026-W50'), meta('passada', 'semana', '2026-W49'), meta('mes', 'mes', '2026-12')],
    };
    expect(metasDaSemana(web, HOJE).map((m) => m.id)).toEqual(['esta']);
    expect(metasDaSemana(estadoWebVazio(), HOJE)).toEqual([]);
  });
});

describe('fechamentoDoDia', () => {
  const comEntrada = (entregue: string, otimizado: string): EstadoWeb => ({
    ...estadoWebVazio(),
    diario: { [HOJE]: { dia: HOJE, entregue, otimizado, texto: '', humor: null, editadaEm: 1 } },
  });

  it('sem entrada: campos vazios e dia incompleto', () => {
    expect(fechamentoDoDia(estadoWebVazio(), HOJE)).toEqual({ entregue: '', otimizado: '', completo: false });
  });

  it('completo só com os dois preenchidos', () => {
    expect(fechamentoDoDia(comEntrada('build', 'cache'), HOJE)).toEqual({
      entregue: 'build',
      otimizado: 'cache',
      completo: true,
    });
    expect(fechamentoDoDia(comEntrada('build', ''), HOJE).completo).toBe(false);
    expect(fechamentoDoDia(comEntrada('', 'cache'), HOJE).completo).toBe(false);
  });

  it('ignora a entrada de outro dia', () => {
    expect(fechamentoDoDia(comEntrada('a', 'b'), '2026-12-10').completo).toBe(false);
  });
});
