// Paleta de comandos: Ctrl+K (Cmd+K no Mac) em qualquer tela. Vai para uma seção ou cria
// tarefa ou nota com o texto digitado (regras em nucleo/comandos.ts).

import { resultados, type Destino, type Resultado } from '../nucleo/comandos.ts';
import { criarTarefaComum } from '../nucleo/fluxo.ts';
import { criarNota } from '../nucleo/notas.ts';
import { loja } from '../dados/loja.ts';
import type { Contexto } from '../telas/tipos.ts';
import { abrirFolha, aviso } from './componentes.ts';
import { h, trocar } from './dom.ts';

function executar(r: Resultado, ctx: Contexto): void {
  if (r.tipo === 'ir') {
    ctx.navegar(r.destino);
    return;
  }
  if (r.tipo === 'nota') {
    const dados = {
      id: ctx.gerarId(),
      checklist: false,
      titulo: '',
      texto: r.texto,
      itens: [],
      cor: 'padrao' as const,
      etiquetas: [],
      agora: ctx.agora(),
    };
    loja.mudarWeb((w) => ({ ...w, notas: criarNota(w.notas, dados) }));
    aviso('Nota criada.');
    return;
  }
  const prazo = r.tipo === 'tarefa-hoje' ? ctx.hoje() : null;
  const antes = loja.app();
  loja.mudarApp((e) => criarTarefaComum(e, { id: ctx.gerarId(), titulo: r.texto, prazo }, ctx.agora()));
  if (loja.app() === antes) {
    aviso('Falta uma lista de tarefas');
    return;
  }
  aviso(prazo ? 'Tarefa criada para hoje.' : 'Tarefa criada.');
}

export function abrirPaleta(ctx: Contexto, destinos: readonly Destino[]): void {
  abrirFolha('Buscar ou criar', (corpo, fechar) => {
    const campo = h('input', {
      class: 'entrada',
      attrs: {
        type: 'text',
        autocomplete: 'off',
        'aria-label': 'Buscar ou criar',
        placeholder: 'Seção, ou t tarefa, h tarefa para hoje, n nota',
      },
    });
    const lista = h('ul', { class: 'lista paleta-lista', attrs: { role: 'listbox', 'aria-label': 'Resultados' } });
    let itens: Resultado[] = [];
    let atual = 0;
    const escolher = (r: Resultado | undefined): void => {
      if (!r) return;
      fechar();
      executar(r, ctx);
    };
    const desenhar = (): void => {
      itens = resultados(campo.value, destinos);
      const linhas = itens.map((r, i) =>
        h(
          'li',
          {
            class: i === atual ? 'linha paleta-item ativo' : 'linha paleta-item',
            attrs: { role: 'option', 'aria-selected': i === atual ? 'true' : 'false' },
            on: {
              click: () => {
                escolher(r);
              },
            },
          },
          r.rotulo,
        ),
      );
      trocar(lista, linhas);
    };
    campo.addEventListener('input', () => {
      atual = 0;
      desenhar();
    });
    campo.addEventListener('keydown', (evento) => {
      if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
        evento.preventDefault();
        const passo = evento.key === 'ArrowDown' ? 1 : -1;
        atual = (atual + passo + itens.length) % Math.max(1, itens.length);
        desenhar();
      } else if (evento.key === 'Enter') {
        evento.preventDefault();
        escolher(itens[atual]);
      }
    });
    trocar(corpo, campo, lista);
    desenhar();
    queueMicrotask(() => {
      campo.focus();
    });
  });
}
