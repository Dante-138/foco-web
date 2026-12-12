import { describe, expect, test } from 'vitest';
import {
  ALARMES_MIN,
  criarEvento,
  editarEvento,
  eventoVazio,
  excluirEvento,
  itensDoDia,
  itensNoIntervalo,
  MAX_DIAS_INTERVALO,
  moverAncora,
  ocorrenciasNoIntervalo,
  periodoDaVisao,
  tituloDoPeriodo,
  validarEvento,
  type DadosEvento,
} from '../../src/nucleo/agenda.ts';
import { estadoAppVazio, type EstadoApp, type ItemRotina, type Tarefa } from '../../src/nucleo/app-foco.ts';
import { gradeDoMes } from '../../src/nucleo/datas.ts';
import { estadoWebVazio, type EstadoWeb, type Evento } from '../../src/nucleo/web.ts';

const evento = (extra: Partial<Evento> = {}): Evento => ({
  id: 'e1',
  titulo: 'Reunião',
  data: '2026-12-10',
  inicio: '09:00',
  fim: '10:00',
  local: '',
  notas: '',
  repete: 'nao',
  alarmeMin: null,
  cor: 'azul',
  ...extra,
});

const tarefa = (extra: Partial<Tarefa> = {}): Tarefa => ({
  id: 't1',
  listaId: 'l1',
  titulo: 'Pagar conta',
  notas: '',
  prazo: '2026-12-10',
  hora: null,
  repeticao: null,
  avisos: [],
  estrela: false,
  feita: false,
  criadaEm: 0,
  feitaEm: null,
  subtarefas: [],
  ...extra,
});

const itemRotina = (extra: Partial<ItemRotina> = {}): ItemRotina => ({
  id: 'i1',
  tipo: 'item',
  texto: 'Alongar',
  hora: '07:00',
  habitoId: null,
  ...extra,
});

const appCom = (parcial: Partial<EstadoApp>): EstadoApp => ({ ...estadoAppVazio(() => 'x'), ...parcial });
const webCom = (eventos: Evento[]): EstadoWeb => ({ ...estadoWebVazio(), eventos });
const datas = (lista: { data: string }[]): string[] => lista.map((o) => o.data);

// 2026-12-10 é quinta-feira.
describe('ocorrenciasNoIntervalo', () => {
  test('evento sem repetição aparece só no dia', () => {
    const r = ocorrenciasNoIntervalo([evento()], '2026-12-01', '2026-12-31');
    expect(r).toEqual([{ evento: evento(), data: '2026-12-10' }]);
  });

  test('evento fora do intervalo não aparece', () => {
    expect(ocorrenciasNoIntervalo([evento()], '2026-12-11', '2026-12-20')).toEqual([]);
    expect(ocorrenciasNoIntervalo([evento()], '2026-12-01', '2026-12-09')).toEqual([]);
  });

  test('intervalo invertido não devolve nada', () => {
    expect(ocorrenciasNoIntervalo([evento({ repete: 'diaria' })], '2026-12-10', '2026-12-01')).toEqual([]);
  });

  test('diária: todo dia a partir da data do evento', () => {
    const r = ocorrenciasNoIntervalo([evento({ repete: 'diaria' })], '2026-12-08', '2026-12-12');
    expect(datas(r)).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
  });

  test('semanal: mesmo dia da semana', () => {
    const r = ocorrenciasNoIntervalo([evento({ repete: 'semanal' })], '2026-12-01', '2026-12-31');
    expect(datas(r)).toEqual(['2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31']);
  });

  test('mensal: mesmo dia do mês', () => {
    const r = ocorrenciasNoIntervalo([evento({ repete: 'mensal' })], '2026-11-01', '2027-02-28');
    expect(datas(r)).toEqual(['2026-12-10', '2027-01-10', '2027-02-10']);
  });

  test('anual: mesmo dia e mês', () => {
    const r = ocorrenciasNoIntervalo([evento({ repete: 'anual' })], '2026-12-01', '2027-12-31');
    expect(datas(r)).toEqual(['2026-12-10', '2027-12-10']);
  });

  test('limita o intervalo a MAX_DIAS_INTERVALO dias a partir de "de"', () => {
    const r = ocorrenciasNoIntervalo([evento({ repete: 'diaria', data: '2026-01-01' })], '2026-01-01', '2030-01-01');
    expect(r).toHaveLength(MAX_DIAS_INTERVALO + 1);
    expect(r[r.length - 1]?.data).toBe('2027-02-05');
  });

  test('ordena por data, dia inteiro antes e depois por hora', () => {
    const tarde = evento({ id: 'a', titulo: 'Tarde', inicio: '15:00', fim: null });
    const manha = evento({ id: 'b', titulo: 'Manhã', inicio: '08:00', fim: null });
    const dia = evento({ id: 'c', titulo: 'Dia', inicio: null, fim: null });
    const antes = evento({ id: 'd', titulo: 'Antes', data: '2026-12-09' });
    const r = ocorrenciasNoIntervalo([tarde, manha, dia, antes], '2026-12-01', '2026-12-31');
    expect(r.map((o) => o.evento.id)).toEqual(['d', 'c', 'b', 'a']);
  });

  test('dia inteiro vem antes até de um evento que começa à meia-noite', () => {
    const meiaNoite = evento({ id: 'm', titulo: 'Meia-noite', inicio: '00:00', fim: null });
    const dia = evento({ id: 'c', titulo: 'Dia', inicio: null, fim: null });
    const r = ocorrenciasNoIntervalo([meiaNoite, dia], '2026-12-01', '2026-12-31');
    expect(r.map((o) => o.evento.id)).toEqual(['c', 'm']);
  });
});

describe('validarEvento', () => {
  const base = (extra: Partial<DadosEvento> = {}): DadosEvento => ({
    ...eventoVazio('2026-12-10'),
    titulo: 'X',
    ...extra,
  });

  test('evento válido', () => {
    expect(validarEvento(base())).toBeNull();
    expect(validarEvento(base({ fim: null }))).toBeNull();
    expect(validarEvento(base({ inicio: null, fim: null }))).toBeNull();
  });

  test('título vazio ou só espaços', () => {
    expect(validarEvento(base({ titulo: '' }))).toBe('Dê um título ao evento.');
    expect(validarEvento(base({ titulo: '   ' }))).toBe('Dê um título ao evento.');
  });

  test('data inválida', () => {
    expect(validarEvento(base({ data: '' }))).toBe('A data é inválida.');
    expect(validarEvento(base({ data: '2026-02-30' }))).toBe('A data é inválida.');
  });

  test('horas inválidas', () => {
    expect(validarEvento(base({ inicio: '25:00' }))).toBe('A hora de início é inválida.');
    expect(validarEvento(base({ fim: '9h' }))).toBe('A hora de fim é inválida.');
  });

  test('fim precisa ser depois do início', () => {
    expect(validarEvento(base({ inicio: '10:00', fim: '10:00' }))).toBe('O fim precisa ser depois do início.');
    expect(validarEvento(base({ inicio: '10:00', fim: '09:59' }))).toBe('O fim precisa ser depois do início.');
    expect(validarEvento(base({ inicio: '10:00', fim: '10:01' }))).toBeNull();
  });
});

describe('criar, editar e excluir evento', () => {
  test('eventoVazio e opções de alarme', () => {
    expect(eventoVazio('2026-12-10')).toEqual({
      titulo: '',
      data: '2026-12-10',
      inicio: '09:00',
      fim: '10:00',
      local: '',
      notas: '',
      repete: 'nao',
      alarmeMin: null,
      cor: 'azul',
    });
    expect(ALARMES_MIN).toEqual([5, 10, 15, 30, 60]);
  });

  test('criar acrescenta com id, limpa espaços e não muta o original', () => {
    const web = estadoWebVazio();
    const novo = criarEvento(web, { ...eventoVazio('2026-12-10'), titulo: '  Dentista ', local: ' Centro ' }, 'n1');
    expect(web.eventos).toEqual([]);
    expect(novo.eventos).toEqual([{ ...eventoVazio('2026-12-10'), id: 'n1', titulo: 'Dentista', local: 'Centro' }]);
  });

  test('dia inteiro perde fim e alarme', () => {
    const dados = { ...eventoVazio('2026-12-10'), titulo: 'Feriado', inicio: null, alarmeMin: 15 };
    const [criado] = criarEvento(estadoWebVazio(), dados, 'n1').eventos;
    expect(criado).toMatchObject({ inicio: null, fim: null, alarmeMin: null });
  });

  test('com hora mantém fim e alarme', () => {
    const dados = { ...eventoVazio('2026-12-10'), titulo: 'Call', alarmeMin: 15 };
    const [criado] = criarEvento(estadoWebVazio(), dados, 'n1').eventos;
    expect(criado).toMatchObject({ inicio: '09:00', fim: '10:00', alarmeMin: 15 });
  });

  test('editar troca só o evento do id', () => {
    const web = webCom([evento({ id: 'a' }), evento({ id: 'b', titulo: 'Outro' })]);
    const novo = editarEvento(web, 'a', { ...eventoVazio('2026-12-11'), titulo: ' Novo ' });
    expect(novo.eventos).toEqual([{ ...eventoVazio('2026-12-11'), id: 'a', titulo: 'Novo' }, web.eventos[1]]);
    expect(web.eventos[0]?.titulo).toBe('Reunião');
  });

  test('editar id inexistente devolve o mesmo estado', () => {
    const web = webCom([evento()]);
    expect(editarEvento(web, 'nao', eventoVazio('2026-12-10'))).toBe(web);
  });

  test('excluir remove só o id', () => {
    const web = webCom([evento({ id: 'a' }), evento({ id: 'b' })]);
    expect(excluirEvento(web, 'a').eventos.map((e) => e.id)).toEqual(['b']);
    expect(web.eventos).toHaveLength(2);
  });

  test('excluir id inexistente devolve o mesmo estado', () => {
    const web = webCom([evento()]);
    expect(excluirEvento(web, 'nao')).toBe(web);
  });
});

describe('itens da agenda', () => {
  const app = appCom({
    tarefas: [
      tarefa(),
      tarefa({ id: 't2', titulo: 'Feita', feita: true }),
      tarefa({ id: 't3', titulo: 'Outro dia', prazo: '2026-12-11' }),
      tarefa({ id: 't4', titulo: 'Sem prazo', prazo: null }),
      tarefa({ id: 't5', titulo: 'Com hora', hora: '09:00' }),
    ],
    rotinas: [
      {
        id: 'r1',
        nome: 'Manhã',
        diasDaSemana: [4], // quinta
        itens: [
          itemRotina(),
          itemRotina({ id: 'i2', texto: 'Sem hora', hora: null }),
          itemRotina({ id: 'i3', tipo: 'secao', texto: 'Seção', hora: '06:00' }),
        ],
      },
      { id: 'r2', nome: 'Fim de semana', diasDaSemana: [0, 6], itens: [itemRotina({ id: 'i4' })] },
      { id: 'r3', nome: 'Sem dias', diasDaSemana: [], itens: [itemRotina({ id: 'i5' })] },
    ],
  });
  const web = webCom([
    evento({ id: 'e1', titulo: 'Reunião', inicio: '09:00', fim: '10:00', local: 'Sala 2', cor: 'verde' }),
    evento({ id: 'e2', titulo: 'Aniversário', inicio: null, fim: null }),
  ]);

  test('junta eventos, tarefas e rotina em ordem, dia inteiro primeiro', () => {
    const itens = itensDoDia(app, web, '2026-12-10');
    expect(itens.map((i) => `${i.tipo}:${i.titulo}:${i.hora ?? '-'}`)).toEqual([
      'evento:Aniversário:-',
      'tarefa:Pagar conta:-',
      'rotina:Alongar:07:00',
      'evento:Reunião:09:00',
      'tarefa:Com hora:09:00',
    ]);
  });

  test('cada item leva tipo, referência e dados', () => {
    const itens = itensDoDia(app, web, '2026-12-10');
    expect(itens[3]).toEqual({
      tipo: 'evento',
      id: 'e1',
      itemId: null,
      titulo: 'Reunião',
      data: '2026-12-10',
      hora: '09:00',
      fim: '10:00',
      local: 'Sala 2',
      cor: 'verde',
    });
    expect(itens[1]).toEqual({
      tipo: 'tarefa',
      id: 't1',
      itemId: null,
      titulo: 'Pagar conta',
      data: '2026-12-10',
      hora: null,
      fim: null,
      local: '',
      cor: null,
    });
    expect(itens[2]).toEqual({
      tipo: 'rotina',
      id: 'r1',
      itemId: 'i1',
      titulo: 'Alongar',
      data: '2026-12-10',
      hora: '07:00',
      fim: null,
      local: '',
      cor: null,
    });
  });

  test('tarefa feita, sem prazo ou de outro dia não aparece; rotina só nos seus dias', () => {
    const titulos = itensDoDia(app, webCom([]), '2026-12-11').map((i) => i.titulo);
    expect(titulos).toEqual(['Outro dia']);
    const sabado = itensDoDia(app, webCom([]), '2026-12-12');
    expect(sabado.map((i) => `${i.tipo}:${i.id}:${i.itemId ?? '-'}`)).toEqual(['rotina:r2:i4']);
  });

  test('intervalo junta vários dias em ordem de data', () => {
    const itens = itensNoIntervalo(app, web, '2026-12-10', '2026-12-12');
    expect(itens.map((i) => `${i.data}:${i.titulo}`)).toEqual([
      '2026-12-10:Aniversário',
      '2026-12-10:Pagar conta',
      '2026-12-10:Alongar',
      '2026-12-10:Reunião',
      '2026-12-10:Com hora',
      '2026-12-11:Outro dia',
      '2026-12-12:Alongar',
    ]);
  });

  test('intervalo respeita MAX_DIAS_INTERVALO e intervalo invertido é vazio', () => {
    const diario = appCom({
      rotinas: [{ id: 'r', nome: 'Todo dia', diasDaSemana: [0, 1, 2, 3, 4, 5, 6], itens: [itemRotina()] }],
    });
    expect(itensNoIntervalo(diario, webCom([]), '2026-01-01', '2030-01-01')).toHaveLength(MAX_DIAS_INTERVALO + 1);
    expect(itensNoIntervalo(diario, webCom([]), '2026-12-10', '2026-12-01')).toEqual([]);
  });
});

describe('período', () => {
  test('dia, semana (segunda a domingo) e mês (grade de 42 dias)', () => {
    expect(periodoDaVisao('dia', '2026-12-10')).toEqual({ de: '2026-12-10', ate: '2026-12-10' });
    expect(periodoDaVisao('semana', '2026-12-10')).toEqual({ de: '2026-12-07', ate: '2026-12-13' });
    const grade = gradeDoMes(2026, 12);
    expect(periodoDaVisao('mes', '2026-12-10')).toEqual({ de: grade[0], ate: grade[41] });
    expect(periodoDaVisao('mes', '2026-12-10')).toEqual({ de: '2026-11-30', ate: '2027-01-10' });
  });

  test('mover dia e semana', () => {
    expect(moverAncora('dia', '2026-12-31', 1)).toBe('2027-01-01');
    expect(moverAncora('dia', '2026-12-10', -1)).toBe('2026-12-09');
    expect(moverAncora('semana', '2026-12-10', 1)).toBe('2026-12-17');
    expect(moverAncora('semana', '2026-12-10', -1)).toBe('2026-12-03');
  });

  test('mover mês limita o dia e vira o ano', () => {
    expect(moverAncora('mes', '2026-12-10', 1)).toBe('2027-01-10');
    expect(moverAncora('mes', '2027-01-10', -1)).toBe('2026-12-10');
    expect(moverAncora('mes', '2026-01-31', 1)).toBe('2026-02-28');
    expect(moverAncora('mes', '2028-01-31', 1)).toBe('2028-02-29');
    expect(moverAncora('mes', '2026-11-30', 1)).toBe('2026-12-30');
  });

  test('título do período', () => {
    expect(tituloDoPeriodo('mes', '2026-12-10')).toBe('dezembro de 2026');
    expect(tituloDoPeriodo('dia', '2026-12-10')).toBe('quinta-feira, 10 de dezembro de 2026');
    expect(tituloDoPeriodo('semana', '2026-12-10')).toBe('7 a 13 de dezembro de 2026');
    expect(tituloDoPeriodo('semana', '2026-12-01')).toBe('30 de novembro a 6 de dezembro de 2026');
    expect(tituloDoPeriodo('semana', '2026-12-31')).toBe('28 de dezembro de 2026 a 3 de janeiro de 2027');
  });
});
