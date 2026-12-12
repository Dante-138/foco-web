// Tela Tarefas: substituta do Google Tasks sobre loja.app(). Listas à esquerda, adição
// rápida, grupos por prazo, folha de detalhes e concluídas recolhidas no fim.
// A regra fica em src/nucleo/tarefas.ts; aqui só se desenha e se liga aos eventos.

import type { Tarefa } from '../nucleo/app-foco.ts';
import {
  VISAO_ESTRELA,
  ORDENS,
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
  ordenarTarefas,
  pendentes,
  reabrirTarefa,
  renomearLista,
  renomearSubtarefa,
  restaurarTarefa,
  rotuloPrazo,
  tarefaPorId,
  tarefasDaVisao,
  textoProgresso,
  type MudancaTarefa,
  type Ordem,
} from '../nucleo/tarefas.ts';
import { LISTA_IDEIAS, LISTA_PROBLEMAS, desfazerHabito, tarefaParaHabito, virarTarefa } from '../nucleo/fluxo.ts';
import { loja } from '../dados/loja.ts';
import {
  abrirFolha,
  areaTexto,
  aviso,
  botao,
  botaoIcone,
  cabecalhoTela,
  campo,
  chip,
  confirmar,
  entrada,
  marcador,
  seletor,
  vazio,
} from '../ui/componentes.ts';
import { h, icone, trocar } from '../ui/dom.ts';
import type { Contexto, MontarTela } from './tipos.ts';
import './tarefas.css';

interface Estado {
  busca: string;
  ordem: Ordem;
  mostrarConcluidas: boolean;
}

const ehCampoDeTexto = (alvo: EventTarget | null): boolean =>
  alvo instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName) || alvo.isContentEditable);

// ---------------------------------------------------------------- ações com Desfazer

function concluir(id: string, ctx: Contexto): void {
  const antes = tarefaPorId(loja.app(), id);
  if (!antes) return;
  const proximoId = ctx.gerarId();
  loja.mudarApp((e) =>
    concluirTarefa(e, id, { agora: ctx.agora(), hoje: ctx.hoje(), proximoId, gerarId: ctx.gerarId }),
  );
  aviso('Tarefa concluída', () => {
    loja.mudarApp((e) => desfazerConclusao(e, { id, repeticao: antes.repeticao, proximoId }));
  });
}

function excluir(id: string): void {
  const tarefa = tarefaPorId(loja.app(), id);
  if (!tarefa) return;
  const indice = loja.app().tarefas.indexOf(tarefa);
  loja.mudarApp((e) => excluirTarefa(e, id));
  aviso('Tarefa excluída', () => {
    loja.mudarApp((e) => restaurarTarefa(e, tarefa, indice));
  });
}

function alternarConclusao(t: Tarefa, ctx: Contexto): void {
  if (t.feita) loja.mudarApp((e) => reabrirTarefa(e, t.id));
  else concluir(t.id, ctx);
}

// Os passos do fluxo ideia > tarefa > hábito. Quem chama fecha a folha antes: o aviso fica no
// corpo da página, atrás de qualquer folha aberta.

function aoVirarTarefa(id: string): void {
  const antes = tarefaPorId(loja.app(), id);
  if (!antes) return;
  const app = loja.app();
  loja.mudarApp((e) => virarTarefa(e, id));
  if (loja.app() === app) {
    aviso('Falta uma lista de tarefas');
    return;
  }
  aviso('Virou tarefa', () => {
    loja.mudarApp((e) => moverTarefa(e, id, antes.listaId));
  });
}

function aoVirarHabito(id: string, ctx: Contexto): void {
  const antes = tarefaPorId(loja.app(), id);
  if (!antes) return;
  const habitoId = ctx.gerarId();
  loja.mudarApp((e) => tarefaParaHabito(e, { tarefaId: id, habitoId }, ctx.agora()));
  aviso('Virou hábito', () => {
    loja.mudarApp((e) => desfazerHabito(e, { habitoId, antes }));
  });
}

// ---------------------------------------------------------------- linha da tarefa

function chipPrazo(t: Tarefa, hoje: string): HTMLElement | null {
  if (t.prazo === null) return null;
  const rotulo = rotuloPrazo(t.prazo, hoje) + (t.hora !== null ? `, ${t.hora}` : '');
  if (t.feita) return chip(rotulo);
  if (t.prazo < hoje) return chip(rotulo, 'perigo');
  return chip(rotulo, t.prazo === hoje ? 'acento' : 'neutro');
}

function metaDaTarefa(t: Tarefa, hoje: string, nomeLista: string | null): HTMLElement | null {
  const progresso = textoProgresso(t.subtarefas);
  const itens = [
    chipPrazo(t, hoje),
    t.repeticao ? h('span', { class: 'secundario' }, descreverRepeticao(t.repeticao)) : null,
    progresso ? h('span', { class: 'secundario' }, progresso) : null,
    nomeLista ? h('span', { class: 'secundario' }, nomeLista) : null,
  ].filter((i) => i !== null);
  return itens.length ? h('span', { class: 'tarefa-meta' }, ...itens) : null;
}

function botaoEstrela(t: Tarefa): HTMLButtonElement {
  return h(
    'button',
    {
      class: t.estrela ? 'tarefa-estrela ativa' : 'tarefa-estrela',
      attrs: { type: 'button', 'aria-pressed': String(t.estrela), title: 'Estrela', 'aria-label': 'Estrela' },
      on: {
        click: () => {
          loja.mudarApp((e) => alternarEstrela(e, t.id));
        },
      },
    },
    icone('estrela'),
  );
}

function linhaTarefa(t: Tarefa, ctx: Contexto, nomeLista: string | null): HTMLElement {
  const abrir = (): void => {
    abrirDetalhes(t.id, ctx);
  };
  return h(
    'li',
    { class: t.feita ? 'linha tarefa feita' : 'linha tarefa' },
    marcador(t.feita, `Concluir ${t.titulo}`, () => {
      alternarConclusao(t, ctx);
    }),
    h(
      'button',
      { class: 'tarefa-corpo', attrs: { type: 'button' }, on: { click: abrir } },
      h('span', { class: 'tarefa-titulo' }, t.titulo),
      metaDaTarefa(t, ctx.hoje(), nomeLista),
    ),
    botaoEstrela(t),
  );
}

// ---------------------------------------------------------------- coluna de listas

function pedirNomeDeLista(titulo: string, atual: string, aoSalvar: (nome: string) => void): void {
  abrirFolha(titulo, (corpo, fechar) => {
    const nome = entrada(atual, { placeholder: 'Nome da lista' });
    const salvar = (): void => {
      aoSalvar(nome.value);
      fechar();
    };
    nome.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') salvar();
    });
    trocar(
      corpo,
      campo('Nome', nome),
      h(
        'div',
        { class: 'linha-acoes' },
        botao('Cancelar', fechar, { variante: 'fantasma' }),
        botao('Salvar', salvar, { variante: 'primario' }),
      ),
    );
    nome.focus();
  });
}

interface ItemLista {
  rotulo: string;
  contagem: number;
  ativo: boolean;
  aoEscolher: () => void;
  estrela?: boolean;
}

function itemDeLista(item: ItemLista): HTMLElement {
  return h(
    'button',
    {
      class: item.ativo ? 'lista-item ativa' : 'lista-item',
      attrs: { type: 'button', 'aria-current': item.ativo ? 'true' : null },
      on: { click: item.aoEscolher },
    },
    item.estrela === true ? icone('estrela') : null,
    h('span', { class: 'lista-nome' }, item.rotulo),
    h('span', { class: 'lista-contagem' }, item.contagem),
  );
}

function acoesDaLista(ctx: Contexto): HTMLElement {
  const app = loja.app();
  const lista = app.listas.find((l) => l.id === app.listaAtiva);
  const nova = botao(
    'Nova lista',
    () => {
      pedirNomeDeLista('Nova lista', '', (nome) => {
        const id = ctx.gerarId();
        loja.mudarApp((e) => escolherVisao(criarLista(e, { id, nome }), id));
      });
    },
    { variante: 'fantasma', icone: 'mais' },
  );
  if (!lista) return h('div', { class: 'listas-acoes' }, nova);
  const renomear = botao(
    'Renomear',
    () => {
      pedirNomeDeLista('Renomear lista', lista.nome, (nome) => {
        loja.mudarApp((e) => renomearLista(e, lista.id, nome));
      });
    },
    { variante: 'fantasma' },
  );
  const apagar = botao(
    'Excluir',
    () => {
      confirmar(`Excluir a lista "${lista.nome}" e as tarefas dela? Não dá para desfazer.`, 'Excluir lista', () => {
        loja.mudarApp((e) => excluirLista(e, lista.id));
      });
    },
    { variante: 'fantasma', titulo: 'Excluir lista' },
  );
  apagar.disabled = app.listas.length <= 1;
  return h('div', { class: 'listas-acoes' }, nova, renomear, apagar);
}

function desenharListas(alvo: HTMLElement, ctx: Contexto): void {
  const app = loja.app();
  const cont = contagens(app);
  const escolher = (visao: string) => (): void => {
    loja.mudarApp((e) => escolherVisao(e, visao));
  };
  trocar(
    alvo,
    itemDeLista({
      rotulo: 'Com estrela',
      contagem: cont.estrela,
      ativo: app.listaAtiva === VISAO_ESTRELA,
      aoEscolher: escolher(VISAO_ESTRELA),
      estrela: true,
    }),
    h('div', { class: 'listas-separador' }),
    ...app.listas.map((l) =>
      itemDeLista({
        rotulo: l.nome,
        contagem: cont.porLista[l.id] ?? 0,
        ativo: app.listaAtiva === l.id,
        aoEscolher: escolher(l.id),
      }),
    ),
    acoesDaLista(ctx),
  );
}

// ---------------------------------------------------------------- corpo da lista

function visaoAtual(est: Estado): { tarefas: Tarefa[]; titulo: string } {
  const app = loja.app();
  if (est.busca.trim() !== '') return { tarefas: buscarTarefas(app.tarefas, est.busca), titulo: 'Resultados da busca' };
  const lista = app.listas.find((l) => l.id === app.listaAtiva);
  return {
    tarefas: tarefasDaVisao(app, app.listaAtiva),
    titulo: app.listaAtiva === VISAO_ESTRELA ? 'Com estrela' : (lista?.nome ?? 'Tarefas'),
  };
}

function secaoConcluidas(
  feitas: Tarefa[],
  est: Estado,
  refazer: () => void,
  linha: (t: Tarefa) => HTMLElement,
): HTMLElement | null {
  if (feitas.length === 0) return null;
  const aberta = est.mostrarConcluidas;
  return h(
    'section',
    { class: 'tarefas-grupo concluidas' },
    h(
      'button',
      {
        class: 'tarefas-concluidas-botao',
        attrs: { type: 'button', 'aria-expanded': String(aberta) },
        on: {
          click: () => {
            est.mostrarConcluidas = !est.mostrarConcluidas;
            refazer();
          },
        },
      },
      `${aberta ? 'Ocultar' : 'Mostrar'} concluídas (${String(feitas.length)})`,
    ),
    aberta ? h('ul', { class: 'lista' }, ...feitas.map(linha)) : null,
  );
}

function desenharCorpo(alvo: HTMLElement, est: Estado, ctx: Contexto, refazer: () => void): void {
  const app = loja.app();
  const { tarefas, titulo } = visaoAtual(est);
  const nomes = new Map(app.listas.map((l) => [l.id, l.nome]));
  const buscando = est.busca.trim() !== '';
  const linha = (t: Tarefa): HTMLElement => linhaTarefa(t, ctx, buscando ? (nomes.get(t.listaId) ?? null) : null);
  const abertas = pendentes(tarefas);
  const grupos =
    est.ordem === 'data'
      ? agruparPorPrazo(abertas, ctx.hoje())
      : [{ chave: 'todas', rotulo: '', tarefas: ordenarTarefas(abertas, est.ordem) }];
  const feitas = concluidas(tarefas);
  trocar(
    alvo,
    h('h2', { class: 'tarefas-lista-titulo' }, titulo),
    abertas.length === 0 && feitas.length === 0
      ? vazio(buscando ? 'Nenhuma tarefa encontrada.' : 'Nada por aqui. Adicione a primeira tarefa acima.')
      : null,
    ...grupos.map((g) =>
      h(
        'section',
        { class: g.chave === 'atrasadas' ? 'tarefas-grupo atrasadas' : 'tarefas-grupo' },
        g.rotulo ? h('h3', { class: 'tarefas-grupo-titulo' }, g.rotulo, h('span', {}, g.tarefas.length)) : null,
        h('ul', { class: 'lista' }, ...g.tarefas.map(linha)),
      ),
    ),
    secaoConcluidas(feitas, est, refazer, linha),
  );
}

// ---------------------------------------------------------------- adição rápida

function formularioAdicao(ctx: Contexto): { form: HTMLFormElement; titulo: HTMLInputElement } {
  const titulo = entrada('', { placeholder: 'Adicionar tarefa (Enter)' });
  titulo.setAttribute('aria-label', 'Título da nova tarefa');
  const data = entrada('', { tipo: 'date' });
  data.setAttribute('aria-label', 'Data da nova tarefa');
  data.classList.add('tarefas-data-rapida');
  const adicionar = (): void => {
    const app = loja.app();
    const antes = app.tarefas.length;
    const id = ctx.gerarId();
    loja.mudarApp((e) =>
      criarTarefa(
        e,
        {
          id,
          titulo: titulo.value,
          prazo: data.value === '' ? null : data.value,
          estrela: e.listaAtiva === VISAO_ESTRELA,
        },
        ctx.agora(),
      ),
    );
    if (loja.app().tarefas.length === antes) return;
    titulo.value = '';
    data.value = '';
    titulo.focus();
  };
  const form = h(
    'form',
    {
      class: 'tarefas-adicionar',
      on: {
        submit: (ev) => {
          ev.preventDefault();
          adicionar();
        },
      },
    },
    icone('mais'),
    titulo,
    data,
    botao('Adicionar', () => undefined, { variante: 'primario', tipo: 'submit' }),
  );
  return { form, titulo };
}

// ---------------------------------------------------------------- folha de detalhes

function secaoSubtarefas(id: string, ctx: Contexto): { bloco: HTMLElement; atualizar: () => void } {
  const lista = h('ul', { class: 'lista tarefas-subtarefas' });
  const nova = entrada('', { placeholder: 'Adicionar subtarefa (Enter)' });
  nova.setAttribute('aria-label', 'Nova subtarefa');
  nova.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    const subId = ctx.gerarId();
    loja.mudarApp((e) => adicionarSubtarefa(e, id, { id: subId, titulo: nova.value }));
    nova.value = '';
  });
  const atualizar = (): void => {
    const t = tarefaPorId(loja.app(), id);
    trocar(
      lista,
      ...(t?.subtarefas ?? []).map((s) => {
        const nome = entrada(s.titulo);
        nome.setAttribute('aria-label', 'Título da subtarefa');
        nome.addEventListener('change', () => {
          loja.mudarApp((e) => renomearSubtarefa(e, id, s.id, nome.value));
        });
        return h(
          'li',
          { class: s.feita ? 'linha feita' : 'linha' },
          marcador(s.feita, `Marcar ${s.titulo}`, () => {
            loja.mudarApp((e) => alternarSubtarefa(e, id, s.id));
          }),
          nome,
          botaoIcone('lixo', 'Excluir subtarefa', () => {
            loja.mudarApp((e) => excluirSubtarefa(e, id, s.id));
          }),
        );
      }),
    );
  };
  atualizar();
  return {
    bloco: h('div', { class: 'campo' }, h('span', { class: 'campo-rotulo' }, 'Subtarefas'), lista, nova),
    atualizar,
  };
}

const UNIDADES_FORMULARIO = [
  { valor: '', rotulo: 'Não repete' },
  { valor: 'dia', rotulo: 'Dias' },
  { valor: 'semana', rotulo: 'Semanas' },
  { valor: 'mes', rotulo: 'Meses' },
  { valor: 'ano', rotulo: 'Anos' },
];

interface Controles {
  titulo: HTMLInputElement;
  notas: HTMLTextAreaElement;
  prazo: HTMLInputElement;
  hora: HTMLInputElement;
  cada: HTMLInputElement;
  unidade: HTMLSelectElement;
  lista: HTMLSelectElement;
  estrela: HTMLButtonElement;
  concluir: HTMLButtonElement;
}

function criarControles(t: Tarefa): Controles {
  const cada = entrada('1', { tipo: 'number' });
  cada.min = '1';
  cada.max = '99';
  return {
    titulo: entrada(t.titulo),
    notas: areaTexto(t.notas, { linhas: 4, placeholder: 'Notas' }),
    prazo: entrada('', { tipo: 'date' }),
    hora: entrada('', { tipo: 'time' }),
    cada,
    unidade: seletor(UNIDADES_FORMULARIO, ''),
    lista: seletor(
      loja.app().listas.map((l) => ({ valor: l.id, rotulo: l.nome })),
      t.listaId,
    ),
    estrela: h('button', { class: 'botao botao-secundario', attrs: { type: 'button' } }),
    concluir: h('button', { class: 'botao botao-primario', attrs: { type: 'button' } }),
  };
}

function ligarControles(c: Controles, id: string, concluirOuReabrir: () => void): void {
  const aplicar = (m: MudancaTarefa): void => {
    loja.mudarApp((e) => editarTarefa(e, id, m));
  };
  const gravarRepeticao = (): void => {
    const n = Math.min(99, Math.max(1, Math.trunc(Number(c.cada.value)) || 1));
    aplicar({ repeticao: c.unidade.value === '' ? null : { cada: n, unidade: c.unidade.value } });
  };
  c.titulo.addEventListener('change', () => {
    aplicar({ titulo: c.titulo.value });
  });
  c.notas.addEventListener('change', () => {
    aplicar({ notas: c.notas.value });
  });
  c.prazo.addEventListener('change', () => {
    aplicar({ prazo: c.prazo.value === '' ? null : c.prazo.value });
  });
  c.hora.addEventListener('change', () => {
    aplicar({ hora: c.hora.value === '' ? null : c.hora.value });
  });
  c.cada.addEventListener('change', gravarRepeticao);
  c.unidade.addEventListener('change', gravarRepeticao);
  c.lista.addEventListener('change', () => {
    aplicar({ listaId: c.lista.value });
  });
  c.estrela.addEventListener('click', () => {
    loja.mudarApp((e) => alternarEstrela(e, id));
  });
  c.concluir.addEventListener('click', concluirOuReabrir);
}

// Põe a tarefa nos controles, sem mexer no que está com foco (a pessoa pode estar digitando).
function preencherControles(c: Controles, t: Tarefa): void {
  const livre = (el: HTMLElement): boolean => document.activeElement !== el;
  if (livre(c.titulo)) c.titulo.value = t.titulo;
  if (livre(c.notas)) c.notas.value = t.notas;
  if (livre(c.prazo)) c.prazo.value = t.prazo ?? '';
  if (livre(c.hora)) c.hora.value = t.hora ?? '';
  if (livre(c.cada)) c.cada.value = String(t.repeticao?.cada ?? 1);
  if (livre(c.unidade)) c.unidade.value = t.repeticao?.unidade ?? '';
  habilitarControles(c, t);
}

// Hora e repetição só existem com data.
function habilitarControles(c: Controles, t: Tarefa): void {
  c.hora.disabled = t.prazo === null;
  c.unidade.disabled = t.prazo === null;
  c.cada.disabled = t.prazo === null || t.repeticao === null;
  c.lista.value = t.listaId;
  c.estrela.textContent = t.estrela ? 'Remover estrela' : 'Marcar com estrela';
  c.concluir.textContent = t.feita ? 'Reabrir' : 'Concluir';
}

// "Virar tarefa" só aparece em tarefa de lista reservada; "Virar hábito", em toda tarefa.
function botoesDoFluxo(
  id: string,
  fechar: () => void,
  ctx: Contexto,
): { linha: HTMLElement; atualizar: (t: Tarefa) => void } {
  const virarDaIdeia = botao(
    'Virar tarefa',
    () => {
      fechar();
      aoVirarTarefa(id);
    },
    { variante: 'fantasma' },
  );
  const virarHabito = botao(
    'Virar hábito',
    () => {
      fechar();
      aoVirarHabito(id, ctx);
    },
    { variante: 'fantasma' },
  );
  return {
    linha: h('div', { class: 'linha-acoes tarefas-fluxo' }, virarDaIdeia, virarHabito),
    atualizar: (t) => {
      virarDaIdeia.hidden = t.listaId !== LISTA_IDEIAS && t.listaId !== LISTA_PROBLEMAS;
    },
  };
}

function montarDetalhes(corpo: HTMLElement, fechar: () => void, id: string, ctx: Contexto): void {
  const inicial = tarefaPorId(loja.app(), id);
  if (!inicial) return;
  const c = criarControles(inicial);
  const subs = secaoSubtarefas(id, ctx);
  const fluxo = botoesDoFluxo(id, fechar, ctx);
  ligarControles(c, id, () => {
    const t = tarefaPorId(loja.app(), id);
    if (t) alternarConclusao(t, ctx);
    fechar();
  });
  const sincronizar = (): void => {
    const t = tarefaPorId(loja.app(), id);
    if (!t) {
      fechar();
      return;
    }
    preencherControles(c, t);
    fluxo.atualizar(t);
    subs.atualizar();
  };
  const cancelar = loja.assinar(() => {
    if (!corpo.isConnected) cancelar();
    else sincronizar();
  });
  sincronizar();
  trocar(
    corpo,
    campo('Título', c.titulo),
    campo('Notas', c.notas),
    h('div', { class: 'tarefas-duas' }, campo('Data', c.prazo), campo('Hora', c.hora)),
    h(
      'div',
      { class: 'tarefas-duas' },
      campo('Repetir a cada', c.cada),
      campo('Unidade', c.unidade, 'Repetir exige data.'),
    ),
    campo('Lista', c.lista),
    subs.bloco,
    fluxo.linha,
    h(
      'div',
      { class: 'linha-acoes tarefas-rodape' },
      botao(
        'Excluir',
        () => {
          fechar();
          excluir(id);
        },
        { variante: 'perigo', icone: 'lixo' },
      ),
      c.estrela,
      c.concluir,
    ),
  );
}

function abrirDetalhes(id: string, ctx: Contexto): void {
  abrirFolha('Tarefa', (corpo, fechar) => {
    montarDetalhes(corpo, fechar, id, ctx);
  });
}

// ---------------------------------------------------------------- tela

function ferramentas(est: Estado, redesenhar: () => void): HTMLElement {
  const busca = entrada('', {
    placeholder: 'Buscar tarefas',
    aoMudar: (v) => {
      est.busca = v;
      redesenhar();
    },
  });
  busca.type = 'search';
  busca.setAttribute('aria-label', 'Buscar tarefas');
  const ordem = seletor(
    ORDENS.map((o) => ({ valor: o.valor, rotulo: `Ordenar: ${o.rotulo.toLowerCase()}` })),
    est.ordem,
  );
  ordem.setAttribute('aria-label', 'Ordenar tarefas');
  ordem.addEventListener('change', () => {
    est.ordem = ORDENS.find((o) => o.valor === ordem.value)?.valor ?? 'data';
    redesenhar();
  });
  return h('div', { class: 'tarefas-ferramentas' }, busca, ordem);
}

// Tecla N foca o campo de adicionar, fora de campos de texto e com a folha fechada.
function atalhoN(titulo: HTMLInputElement): () => void {
  const tecla = (ev: KeyboardEvent): void => {
    if (ev.key.toLowerCase() !== 'n' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ehCampoDeTexto(ev.target) || document.querySelector('dialog[open]')) return;
    ev.preventDefault();
    titulo.focus();
  };
  document.addEventListener('keydown', tecla);
  return () => {
    document.removeEventListener('keydown', tecla);
  };
}

export const montar: MontarTela = (raiz, ctx) => {
  const est: Estado = { busca: '', ordem: 'data', mostrarConcluidas: false };
  const colunaListas = h('nav', { class: 'tarefas-listas', attrs: { 'aria-label': 'Listas' } });
  const corpo = h('div', { class: 'tarefas-corpo' });
  const { form, titulo } = formularioAdicao(ctx);
  const redesenharCorpo = (): void => {
    desenharCorpo(corpo, est, ctx, refazer);
  };
  function refazer(): void {
    desenharListas(colunaListas, ctx);
    redesenharCorpo();
  }
  trocar(
    raiz,
    cabecalhoTela('Tarefas', 'Suas listas, com datas, repetição e subtarefas.', ferramentas(est, redesenharCorpo)),
    h('div', { class: 'tarefas-grade' }, colunaListas, h('div', { class: 'tarefas-principal' }, form, corpo)),
  );
  refazer();
  const cancelar = loja.assinar(refazer);
  const removerAtalho = atalhoN(titulo);
  return () => {
    cancelar();
    removerAtalho();
  };
};
