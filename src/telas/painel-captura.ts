// Painel: a barra de captura (ideia, tarefa ou problema) e as caixas de ideias e de problemas.
// Ideia e problema são tarefas das listas reservadas Ideias e Problemas (ver docs/PONTE.md),
// então o app enxerga as mesmas listas. A regra está em src/nucleo/fluxo.ts.

import {
  LISTA_IDEIAS,
  LISTA_PROBLEMAS,
  SEM_LISTA_DE_TAREFAS,
  capturar,
  listaDeTarefas,
  type ListaReservada,
} from '../nucleo/fluxo.ts';
import {
  LIMITE_NOTAS,
  concluirTarefa,
  desfazerConclusao,
  escolherVisao,
  tarefaPorId,
  type OpcoesConclusao,
} from '../nucleo/tarefas.ts';
import type { Tarefa } from '../nucleo/app-foco.ts';
import { caixaDoPainel } from '../nucleo/painel.ts';
import { loja } from '../dados/loja.ts';
import { tomarEntrada } from '../servicos/entrada.ts';
import { aviso, botao } from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import { virarTarefaDaIdeia } from './fluxo-acoes.ts';
import type { Contexto } from './tipos.ts';

type Destino = ListaReservada | 'tarefa';

const MENSAGEM: Record<Destino, string> = {
  [LISTA_IDEIAS]: 'Ideia anotada',
  [LISTA_PROBLEMAS]: 'Problema anotado',
  tarefa: 'Tarefa criada',
};

// Texto que veio de fora (compartilhar ou atalho): preenche o campo uma vez, sem gravar nada. A
// barra ainda não está na página: o foco vai no fim da montagem.
function receberDeFora(campo: HTMLInputElement): void {
  const deFora = tomarEntrada();
  if (deFora === null) return;
  campo.value = deFora;
  queueMicrotask(() => {
    campo.focus();
  });
}

export function barraDeCaptura(ctx: Contexto): HTMLElement {
  const campo = h('input', {
    class: 'entrada captura-campo',
    attrs: {
      type: 'text',
      autocomplete: 'off',
      maxlength: LIMITE_NOTAS,
      'aria-label': 'Capturar',
      placeholder: 'Ideia, tarefa ou problema',
    },
  });
  receberDeFora(campo);
  const guardar = (destino: Destino): void => {
    if (campo.value.trim() === '') {
      campo.focus();
      return;
    }
    const antes = loja.app();
    const dados = { id: ctx.gerarId(), texto: campo.value, agora: ctx.agora() };
    loja.mudarApp((e) => capturar(e, destino === 'tarefa' ? dados : { ...dados, lista: destino }));
    if (loja.app() === antes) {
      aviso(destino === 'tarefa' && !listaDeTarefas(antes) ? SEM_LISTA_DE_TAREFAS : 'Nada anotado');
      return;
    }
    campo.value = '';
    campo.focus();
    aviso(MENSAGEM[destino]);
  };
  campo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      guardar(LISTA_IDEIAS);
    }
  });
  return h(
    'section',
    { class: 'captura', attrs: { 'aria-label': 'Capturar' } },
    campo,
    h(
      'div',
      { class: 'captura-acoes' },
      botao(
        'Ideia',
        () => {
          guardar(LISTA_IDEIAS);
        },
        { variante: 'primario' },
      ),
      botao('Tarefa', () => {
        guardar('tarefa');
      }),
      botao('Problema', () => {
        guardar(LISTA_PROBLEMAS);
      }),
    ),
  );
}

function aoEncerrar(tarefa: Tarefa, ctx: Contexto, mensagem: string): void {
  const proximoId = ctx.gerarId();
  const opcoes: OpcoesConclusao = { agora: ctx.agora(), hoje: ctx.hoje(), proximoId, gerarId: ctx.gerarId };
  const repeticao = tarefaPorId(loja.app(), tarefa.id)?.repeticao ?? null;
  loja.mudarApp((e) => concluirTarefa(e, tarefa.id, opcoes));
  aviso(mensagem, () => {
    loja.mudarApp((e) => desfazerConclusao(e, { id: tarefa.id, repeticao, proximoId }));
  });
}

function linhaDaCaixa(tarefa: Tarefa, ctx: Contexto): HTMLElement {
  const problema = tarefa.listaId === LISTA_PROBLEMAS;
  return h(
    'li',
    { class: 'linha caixa-linha' },
    h('span', { class: 'linha-texto' }, tarefa.titulo),
    botao(
      'Virar tarefa',
      () => {
        virarTarefaDaIdeia(tarefa.id);
      },
      { variante: 'fantasma' },
    ),
    botao(
      problema ? 'Resolvido' : 'Arquivar',
      () => {
        aoEncerrar(tarefa, ctx, problema ? 'Problema resolvido' : 'Ideia arquivada');
      },
      { variante: 'fantasma' },
    ),
  );
}

export function desenharCaixa(zona: HTMLElement, ctx: Contexto, lista: ListaReservada): void {
  const { itens, total } = caixaDoPainel(loja.app(), lista);
  if (itens.length === 0) {
    const texto = lista === LISTA_PROBLEMAS ? 'Nenhum problema' : 'Nenhuma ideia';
    trocar(zona, h('p', { class: 'secundario' }, texto));
    return;
  }
  const restantes = total - itens.length;
  trocar(
    zona,
    h('ul', { class: 'lista' }, ...itens.map((t) => linhaDaCaixa(t, ctx))),
    restantes > 0 ? h('p', { class: 'secundario' }, `e mais ${String(restantes)}`) : null,
    restantes > 0 ? linkVerTodas(lista) : null,
  );
}

// Abre a lista reservada na tela Tarefas: o clique escolhe a visão e o href leva até lá.
function linkVerTodas(lista: ListaReservada): HTMLAnchorElement {
  return h(
    'a',
    {
      class: 'hoje-link caixa-ver-todas',
      attrs: {
        href: '#tarefas',
        'aria-label': lista === LISTA_PROBLEMAS ? 'Ver todos os problemas' : 'Ver todas as ideias',
      },
      on: {
        click: () => {
          loja.mudarApp((e) => escolherVisao(e, lista));
        },
      },
    },
    'Ver todas',
  );
}
