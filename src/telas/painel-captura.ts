// Painel: a barra de captura (ideia, tarefa ou problema) e as caixas de ideias e de problemas.
// Ideia e problema são tarefas das listas reservadas Ideias e Problemas (ver docs/PONTE.md),
// então o app enxerga as mesmas listas. A regra está em src/nucleo/fluxo.ts.

import {
  LISTA_IDEIAS,
  LISTA_PROBLEMAS,
  abertasDaLista,
  capturar,
  listaDeTarefas,
  virarTarefa,
  type ListaReservada,
} from '../nucleo/fluxo.ts';
import {
  LIMITE_NOTAS,
  concluirTarefa,
  desfazerConclusao,
  moverTarefa,
  tarefaPorId,
  type OpcoesConclusao,
} from '../nucleo/tarefas.ts';
import type { Tarefa } from '../nucleo/app-foco.ts';
import { loja } from '../dados/loja.ts';
import { aviso, botao } from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import type { Contexto } from './tipos.ts';

const LINHAS_POR_CAIXA = 6;

type Destino = ListaReservada | 'tarefa';

const MENSAGEM: Record<Destino, string> = {
  [LISTA_IDEIAS]: 'Ideia anotada',
  [LISTA_PROBLEMAS]: 'Problema anotado',
  tarefa: 'Tarefa criada',
};

export function barraDeCaptura(ctx: Contexto): HTMLElement {
  const campo = h('input', {
    class: 'entrada captura-campo',
    attrs: {
      type: 'text',
      autocomplete: 'off',
      maxlength: LIMITE_NOTAS,
      'aria-label': 'Capturar',
      placeholder: 'Anote uma ideia, tarefa ou problema e aperte Enter',
    },
  });
  const guardar = (destino: Destino): void => {
    if (campo.value.trim() === '') {
      campo.focus();
      return;
    }
    const antes = loja.app();
    const dados = { id: ctx.gerarId(), texto: campo.value, agora: ctx.agora() };
    loja.mudarApp((e) => capturar(e, destino === 'tarefa' ? dados : { ...dados, lista: destino }));
    if (loja.app() === antes) {
      aviso(destino === 'tarefa' && !listaDeTarefas(antes) ? 'Falta uma lista de tarefas' : 'Nada anotado');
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

function aoVirarTarefa(tarefa: Tarefa): void {
  const antes = loja.app();
  loja.mudarApp((e) => virarTarefa(e, tarefa.id));
  if (loja.app() === antes) {
    aviso('Falta uma lista de tarefas');
    return;
  }
  aviso('Virou tarefa', () => {
    loja.mudarApp((e) => moverTarefa(e, tarefa.id, tarefa.listaId));
  });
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
        aoVirarTarefa(tarefa);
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
  const tarefas = abertasDaLista(loja.app(), lista).slice(0, LINHAS_POR_CAIXA);
  if (tarefas.length === 0) {
    const texto = lista === LISTA_PROBLEMAS ? 'Nenhum problema em aberto.' : 'Nenhuma ideia na caixa. Anote acima.';
    trocar(zona, h('p', { class: 'secundario' }, texto));
    return;
  }
  trocar(zona, h('ul', { class: 'lista' }, ...tarefas.map((t) => linhaDaCaixa(t, ctx))));
}
