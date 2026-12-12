// Fluxo do sistema de foco: ideia > tarefa > hábito > rotina. Ideia e problema são tarefas em
// duas listas reservadas do formato do app (ver "Listas reservadas" em docs/PONTE.md). Cada
// passo cria o próximo item e só então fecha o anterior: sem destino criado, nada muda.

import type { DataIso } from './datas.ts';
import type { EstadoApp, Lista, Tarefa } from './app-foco.ts';
import {
  LIMITE_NOTAS,
  LIMITE_TITULO,
  concluirTarefa,
  criarLista,
  criarTarefa,
  moverTarefa,
  type NovaTarefa,
  type OpcoesConclusao,
} from './tarefas.ts';
import { camposPadrao, criarHabito } from './habitos.ts';
import { adicionarItem, ligarItem, rotinaDoDia } from './rotinas.ts';

export const LISTA_IDEIAS = 'ideias';
export const LISTA_PROBLEMAS = 'problemas';

export type ListaReservada = typeof LISTA_IDEIAS | typeof LISTA_PROBLEMAS;

const NOME_AO_CRIAR: Record<ListaReservada, string> = {
  [LISTA_IDEIAS]: 'Ideias',
  [LISTA_PROBLEMAS]: 'Problemas',
};

const RESERVADAS: readonly string[] = [LISTA_IDEIAS, LISTA_PROBLEMAS];

const reservada = (lista: Lista): boolean => RESERVADAS.includes(lista.id);

// A lista das tarefas comuns: a que está aberta, se for comum; senão a primeira comum.
export function listaDeTarefas(app: EstadoApp): Lista | undefined {
  const comuns = app.listas.filter((l) => !reservada(l));
  return comuns.find((l) => l.id === app.listaAtiva) ?? comuns[0];
}

// Corta a linha no limite sem partir palavra. Palavra maior que o limite é cortada no limite:
// sem espaço, o índice é -1 e slice(0, -1) tira só o caractere a mais do trecho (limite + 1).
// Se esse corte deixou a primeira metade de um emoji (substituto alto) no fim, tira também ela.
function cortarEmFimDePalavra(linha: string, limite: number): string {
  if (linha.length <= limite) return linha;
  const trecho = linha.slice(0, limite + 1);
  const corte = trecho.slice(0, trecho.search(/\s\S*$/)).trimEnd();
  return /[\uD800-\uDBFF]$/.test(corte) ? corte.slice(0, -1) : corte;
}

// Título: a primeira linha, até o limite de título. Se algo ficou de fora dele (outras linhas
// ou o fim de uma linha longa), o texto inteiro vai para as notas.
export function dividirTexto(bruto: string): { titulo: string; notas: string } {
  const texto = bruto.trim();
  const fim = texto.indexOf('\n');
  const primeira = fim === -1 ? texto : texto.slice(0, fim);
  const titulo = cortarEmFimDePalavra(primeira.trim(), LIMITE_TITULO);
  return { titulo, notas: titulo === texto ? '' : texto };
}

// Tarefa comum criada fora da tela Tarefas (tela Hoje, paleta, captura): nasce na lista das
// tarefas comuns, nunca numa reservada, mesmo que uma delas esteja aberta. Sem lista comum, título
// vazio ou id repetido: nada é criado e o estado volta igual (a tela mantém o texto).
export function criarTarefaComum(app: EstadoApp, nova: Omit<NovaTarefa, 'listaId'>, agora: number): EstadoApp {
  const lista = listaDeTarefas(app);
  return lista ? criarTarefa(app, { ...nova, listaId: lista.id }, agora) : app;
}

// Anota um texto como tarefa: numa lista reservada (criada aqui se faltar) ou, sem "lista", na
// lista das tarefas comuns. Texto vazio (criarTarefa recusa o título vazio), texto maior que as
// notas, id repetido ou falta de lista comum: nada é criado e o estado volta igual (a tela
// mantém o texto).
export function capturar(
  app: EstadoApp,
  dados: { id: string; texto: string; agora: number; lista?: ListaReservada },
): EstadoApp {
  const { titulo, notas } = dividirTexto(dados.texto);
  if (notas.length > LIMITE_NOTAS) return app;
  if (dados.lista === undefined) return criarTarefaComum(app, { id: dados.id, titulo, notas }, dados.agora);
  const base = criarLista(app, { id: dados.lista, nome: NOME_AO_CRIAR[dados.lista] });
  const novo = criarTarefa(base, { id: dados.id, titulo, notas, listaId: dados.lista }, dados.agora);
  return novo === base ? app : novo;
}

// As tarefas abertas de uma lista reservada, da mais nova para a mais antiga.
export const abertasDaLista = (app: EstadoApp, lista: ListaReservada): Tarefa[] =>
  app.tarefas.filter((t) => t.listaId === lista && !t.feita).sort((a, b) => b.criadaEm - a.criadaEm);

// Ideia (ou problema) > tarefa: a mesma tarefa (mesmo id) passa da lista reservada para a lista
// das comuns. Tarefa que não está numa reservada, ou falta de lista comum: nada muda.
export function virarTarefa(app: EstadoApp, id: string): EstadoApp {
  const origem = app.tarefas.find((t) => t.id === id && RESERVADAS.includes(t.listaId));
  const destino = listaDeTarefas(app);
  return origem && destino ? moverTarefa(app, id, destino.id) : app;
}

// Tarefa > hábito diário de sim ou não com o mesmo nome. A tarefa só é concluída se o hábito
// foi criado.
export function tarefaParaHabito(
  app: EstadoApp,
  ids: { tarefaId: string; habitoId: string },
  opcoes: OpcoesConclusao,
): EstadoApp {
  const tarefa = app.tarefas.find((t) => t.id === ids.tarefaId);
  if (!tarefa) return app;
  const campos = { ...camposPadrao(), nome: tarefa.titulo };
  const comHabito = criarHabito(app, ids.habitoId, campos);
  if (comHabito === app) return app;
  return tarefa.feita ? comHabito : concluirTarefa(comHabito, tarefa.id, opcoes);
}

// Hábito > item da rotina do dia (ou da primeira rotina), ligado ao hábito. Sem o item criado
// (id repetido ou rotina cheia), nada é ligado.
export function habitoParaRotina(app: EstadoApp, ids: { habitoId: string; itemId: string }, hoje: DataIso): EstadoApp {
  const habito = app.habitos.find((x) => x.id === ids.habitoId);
  const rotina = rotinaDoDia(app, hoje) ?? app.rotinas[0];
  if (!habito || !rotina) return app;
  const comItem = adicionarItem(app, { rotinaId: rotina.id, id: ids.itemId, tipo: 'item', texto: habito.nome });
  if (comItem === app) return app;
  return ligarItem(comItem, { rotinaId: rotina.id, itemId: ids.itemId }, habito.id);
}
