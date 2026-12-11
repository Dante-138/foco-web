// Fluxo do sistema de foco: ideia > tarefa > hábito > rotina. Cada passo cria o próximo item a
// partir do anterior e fecha o anterior: a ideia é arquivada e a tarefa é concluída.

import type { DataIso } from './datas.ts';
import type { EstadoApp } from './app-foco.ts';
import type { EstadoWeb, Nota } from './web.ts';
import { concluirTarefa, criarTarefa, type OpcoesConclusao } from './tarefas.ts';
import { criarHabito } from './habitos.ts';
import { adicionarItem, ligarItem, rotinaDoDia } from './rotinas.ts';
import { arquivar, criarNota } from './notas.ts';

export const ETIQUETA_IDEIA = 'ideia';
export const ETIQUETA_PROBLEMA = 'problema';

const TODOS_OS_DIAS = [0, 1, 2, 3, 4, 5, 6];

// Título e detalhe de uma nota: o título, ou a primeira linha do texto ou do checklist.
export function partesDaNota(nota: Nota): { titulo: string; detalhe: string } {
  const linhas = (nota.checklist ? nota.checklist.map((i) => i.texto) : nota.texto.split('\n'))
    .map((l) => l.trim())
    .filter((l) => l !== '');
  const titulo = nota.titulo.trim();
  if (titulo !== '') return { titulo, detalhe: linhas.join('\n') };
  const [primeira = 'Ideia', ...resto] = linhas;
  return { titulo: primeira, detalhe: resto.join('\n') };
}

// Anota uma ideia ou um problema no painel: vira uma nota com a etiqueta.
export function capturar(
  web: EstadoWeb,
  dados: { id: string; texto: string; etiqueta: string; agora: number },
): EstadoWeb {
  const texto = dados.texto.trim();
  if (texto === '') return web;
  const nota = {
    id: dados.id,
    checklist: false,
    titulo: '',
    texto,
    itens: [],
    cor: 'padrao' as const,
    etiquetas: [dados.etiqueta],
    agora: dados.agora,
  };
  return { ...web, notas: criarNota(web.notas, nota) };
}

export const ideiasAbertas = (web: EstadoWeb, etiqueta: string): Nota[] =>
  web.notas.filter((n) => !n.arquivada && n.etiquetas.includes(etiqueta)).sort((a, b) => b.editadaEm - a.editadaEm);

// Ideia (nota) > tarefa. A nota é arquivada.
export function notaParaTarefa(
  estados: { app: EstadoApp; web: EstadoWeb },
  ids: { notaId: string; tarefaId: string },
  agora: number,
): { app: EstadoApp; web: EstadoWeb } {
  const nota = estados.web.notas.find((n) => n.id === ids.notaId);
  if (!nota) return estados;
  const { titulo, detalhe } = partesDaNota(nota);
  return {
    app: criarTarefa(estados.app, { id: ids.tarefaId, titulo, notas: detalhe }, agora),
    web: { ...estados.web, notas: arquivar(estados.web.notas, nota.id, true, agora) },
  };
}

// Tarefa > hábito diário de sim ou não com o mesmo nome. A tarefa é concluída.
export function tarefaParaHabito(
  app: EstadoApp,
  ids: { tarefaId: string; habitoId: string },
  opcoes: OpcoesConclusao,
): EstadoApp {
  const tarefa = app.tarefas.find((t) => t.id === ids.tarefaId);
  if (!tarefa) return app;
  const campos = {
    nome: tarefa.titulo,
    cor: 'azul',
    tipo: 'simnao' as const,
    unidade: '',
    meta: 1,
    diasDaSemana: TODOS_OS_DIAS,
    lembrete: '',
  };
  const comHabito = criarHabito(app, ids.habitoId, campos);
  return tarefa.feita ? comHabito : concluirTarefa(comHabito, tarefa.id, opcoes);
}

// Hábito > item da rotina do dia (ou da primeira rotina), ligado ao hábito.
export function habitoParaRotina(app: EstadoApp, ids: { habitoId: string; itemId: string }, hoje: DataIso): EstadoApp {
  const habito = app.habitos.find((x) => x.id === ids.habitoId);
  const rotina = rotinaDoDia(app, hoje) ?? app.rotinas[0];
  if (!habito || !rotina) return app;
  const comItem = adicionarItem(app, { rotinaId: rotina.id, id: ids.itemId, tipo: 'item', texto: habito.nome });
  return ligarItem(comItem, { rotinaId: rotina.id, itemId: ids.itemId }, habito.id);
}
