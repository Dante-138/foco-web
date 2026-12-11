// Painel: a barra de captura (ideia, tarefa ou problema com um Enter) e as caixas de ideias e
// de problemas a resolver, com o primeiro passo do fluxo: a ideia vira tarefa.

import {
  ETIQUETA_IDEIA,
  ETIQUETA_PROBLEMA,
  capturar,
  ideiasAbertas,
  notaParaTarefa,
  partesDaNota,
} from '../nucleo/fluxo.ts';
import { arquivar } from '../nucleo/notas.ts';
import { criarTarefa } from '../nucleo/tarefas.ts';
import type { Nota } from '../nucleo/web.ts';
import { loja } from '../dados/loja.ts';
import { aviso, botao } from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import type { Contexto } from './tipos.ts';

type Tipo = 'ideia' | 'tarefa' | 'problema';

const MENSAGEM: Record<Tipo, string> = {
  ideia: 'Ideia anotada.',
  tarefa: 'Tarefa criada.',
  problema: 'Problema anotado.',
};

export function barraDeCaptura(ctx: Contexto): HTMLElement {
  const campo = h('input', {
    class: 'entrada captura-campo',
    attrs: {
      type: 'text',
      autocomplete: 'off',
      'aria-label': 'Capturar',
      placeholder: 'Anote uma ideia, tarefa ou problema e aperte Enter',
    },
  });
  const guardar = (tipo: Tipo): void => {
    const texto = campo.value.trim();
    if (texto === '') {
      campo.focus();
      return;
    }
    if (tipo === 'tarefa') loja.mudarApp((e) => criarTarefa(e, { id: ctx.gerarId(), titulo: texto }, ctx.agora()));
    else {
      const etiqueta = tipo === 'ideia' ? ETIQUETA_IDEIA : ETIQUETA_PROBLEMA;
      loja.mudarWeb((w) => capturar(w, { id: ctx.gerarId(), texto, etiqueta, agora: ctx.agora() }));
    }
    campo.value = '';
    campo.focus();
    aviso(MENSAGEM[tipo]);
  };
  campo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      guardar('ideia');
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
          guardar('ideia');
        },
        { variante: 'primario' },
      ),
      botao('Tarefa', () => {
        guardar('tarefa');
      }),
      botao('Problema', () => {
        guardar('problema');
      }),
    ),
  );
}

function linhaDaCaixa(nota: Nota, etiqueta: string, ctx: Contexto): HTMLElement {
  const paraTarefa = (): void => {
    const novos = notaParaTarefa(
      { app: loja.app(), web: loja.web() },
      { notaId: nota.id, tarefaId: ctx.gerarId() },
      ctx.agora(),
    );
    loja.mudarApp(() => novos.app);
    loja.mudarWeb(() => novos.web);
    aviso('Virou tarefa.');
  };
  const problema = etiqueta === ETIQUETA_PROBLEMA;
  const fechar = (): void => {
    loja.mudarWeb((w) => ({ ...w, notas: arquivar(w.notas, nota.id, true, ctx.agora()) }));
    aviso(problema ? 'Problema resolvido.' : 'Ideia arquivada.', () => {
      loja.mudarWeb((w) => ({ ...w, notas: arquivar(w.notas, nota.id, false, ctx.agora()) }));
    });
  };
  return h(
    'li',
    { class: 'linha caixa-linha' },
    h('span', { class: 'linha-texto' }, partesDaNota(nota).titulo),
    botao('Virar tarefa', paraTarefa, { variante: 'fantasma' }),
    botao(problema ? 'Resolvido' : 'Arquivar', fechar, { variante: 'fantasma' }),
  );
}

export function desenharCaixa(zona: HTMLElement, ctx: Contexto, etiqueta: string): void {
  const notas = ideiasAbertas(loja.web(), etiqueta).slice(0, 6);
  if (notas.length === 0) {
    const texto =
      etiqueta === ETIQUETA_PROBLEMA ? 'Nenhum problema em aberto.' : 'Nenhuma ideia na caixa. Anote acima.';
    trocar(zona, h('p', { class: 'secundario' }, texto));
    return;
  }
  trocar(zona, h('ul', { class: 'lista' }, ...notas.map((n) => linhaDaCaixa(n, etiqueta, ctx))));
}
