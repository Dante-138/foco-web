import { describe, expect, it } from 'vitest';
import { sanearApp } from '../../src/nucleo/app-foco.ts';
import { estadoWebVazio, sanearWeb } from '../../src/nucleo/web.ts';
import {
  ETIQUETA_IDEIA,
  ETIQUETA_PROBLEMA,
  capturar,
  habitoParaRotina,
  ideiasAbertas,
  notaParaTarefa,
  partesDaNota,
  tarefaParaHabito,
} from '../../src/nucleo/fluxo.ts';

const gerarId = (): string => 'novo';
const app = (dados: Record<string, unknown>) =>
  sanearApp({ listas: [{ id: 'l1', nome: 'Casa' }], ...dados }, gerarId).estado;
const nota = (campos: Record<string, unknown>) => {
  const [primeira] = sanearWeb({ notas: [{ id: 'n1', ...campos }] }).notas;
  if (!primeira) throw new Error('nota não criada');
  return primeira;
};
const opcoes = { agora: 1000, hoje: '2026-12-11', proximoId: 'prox', gerarId };

describe('partesDaNota', () => {
  it('usa o título e junta as linhas do texto como detalhe', () => {
    expect(partesDaNota(nota({ titulo: ' Plano ', texto: 'a\n\n b ' }))).toEqual({ titulo: 'Plano', detalhe: 'a\nb' });
  });

  it('sem título, a primeira linha vira o título', () => {
    expect(partesDaNota(nota({ texto: 'Ligar para o banco\ncom o número da conta' }))).toEqual({
      titulo: 'Ligar para o banco',
      detalhe: 'com o número da conta',
    });
  });

  it('usa os itens do checklist e cai em Ideia quando não há nada', () => {
    expect(partesDaNota(nota({ checklist: [{ id: 'i', texto: 'Comprar café' }] })).titulo).toBe('Comprar café');
    expect(partesDaNota(nota({ texto: '  ' }))).toEqual({ titulo: 'Ideia', detalhe: '' });
  });
});

describe('capturar e ideiasAbertas', () => {
  it('cria nota com a etiqueta e ignora texto vazio', () => {
    const web = capturar(estadoWebVazio(), { id: 'n1', texto: ' Ideia boa ', etiqueta: ETIQUETA_IDEIA, agora: 5 });
    expect(web.notas[0]).toMatchObject({ id: 'n1', texto: 'Ideia boa', etiquetas: [ETIQUETA_IDEIA] });
    expect(capturar(web, { id: 'n2', texto: ' ', etiqueta: ETIQUETA_IDEIA, agora: 6 })).toBe(web);
  });

  it('lista só as não arquivadas da etiqueta, da mais recente para a mais antiga', () => {
    const web = sanearWeb({
      notas: [
        { id: 'a', etiquetas: ['ideia'], editadaEm: 1 },
        { id: 'b', etiquetas: ['ideia'], editadaEm: 3 },
        { id: 'c', etiquetas: ['ideia'], editadaEm: 9, arquivada: true },
        { id: 'd', etiquetas: [ETIQUETA_PROBLEMA], editadaEm: 7 },
      ],
    });
    expect(ideiasAbertas(web, ETIQUETA_IDEIA).map((n) => n.id)).toEqual(['b', 'a']);
  });
});

describe('notaParaTarefa', () => {
  it('cria a tarefa com título e detalhe e arquiva a nota', () => {
    const web = sanearWeb({ notas: [{ id: 'n1', texto: 'Revisar PR\ncom calma' }] });
    const r = notaParaTarefa({ app: app({}), web }, { notaId: 'n1', tarefaId: 't1' }, 100);
    expect(r.app.tarefas[0]).toMatchObject({ id: 't1', titulo: 'Revisar PR', notas: 'com calma' });
    expect(r.web.notas[0]?.arquivada).toBe(true);
  });

  it('nota inexistente não muda nada', () => {
    const estados = { app: app({}), web: estadoWebVazio() };
    expect(notaParaTarefa(estados, { notaId: 'x', tarefaId: 't1' }, 1)).toBe(estados);
  });
});

describe('tarefaParaHabito', () => {
  it('cria o hábito diário e conclui a tarefa aberta', () => {
    const r = tarefaParaHabito(
      app({ tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Ler 10 páginas' }] }),
      { tarefaId: 't1', habitoId: 'h1' },
      opcoes,
    );
    expect(r.habitos[0]).toMatchObject({
      id: 'h1',
      nome: 'Ler 10 páginas',
      tipo: 'simnao',
      diasDaSemana: [0, 1, 2, 3, 4, 5, 6],
    });
    expect(r.tarefas.find((t) => t.id === 't1')?.feita).toBe(true);
  });

  it('tarefa já feita só ganha o hábito; tarefa inexistente não muda nada', () => {
    const base = app({ tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Ler', feita: true, feitaEm: 5 }] });
    const r = tarefaParaHabito(base, { tarefaId: 't1', habitoId: 'h1' }, opcoes);
    expect(r.habitos).toHaveLength(1);
    expect(r.tarefas[0]?.feitaEm).toBe(5);
    expect(tarefaParaHabito(base, { tarefaId: 'x', habitoId: 'h1' }, opcoes)).toBe(base);
  });
});

describe('habitoParaRotina', () => {
  const habitos = [{ id: 'h1', nome: 'Beber água' }];

  it('põe na rotina do dia, ligado ao hábito', () => {
    // 2026-12-11 é sexta-feira (5).
    const base = app({
      habitos,
      rotinas: [
        { id: 'r1', nome: 'Fim de semana', diasDaSemana: [6] },
        { id: 'r2', nome: 'Semana', diasDaSemana: [5] },
      ],
    });
    const r = habitoParaRotina(base, { habitoId: 'h1', itemId: 'i1' }, '2026-12-11');
    expect(r.rotinas[1]?.itens).toEqual([{ id: 'i1', tipo: 'item', texto: 'Beber água', hora: null, habitoId: 'h1' }]);
  });

  it('sem rotina do dia usa a primeira; sem rotina ou sem hábito não muda nada', () => {
    const base = app({ habitos, rotinas: [{ id: 'r1', nome: 'Manhã', diasDaSemana: [] }] });
    expect(habitoParaRotina(base, { habitoId: 'h1', itemId: 'i1' }, '2026-12-11').rotinas[0]?.itens[0]?.habitoId).toBe(
      'h1',
    );
    const semRotina = app({ habitos });
    expect(habitoParaRotina(semRotina, { habitoId: 'h1', itemId: 'i1' }, '2026-12-11')).toBe(semRotina);
    expect(habitoParaRotina(base, { habitoId: 'x', itemId: 'i1' }, '2026-12-11')).toBe(base);
  });
});
