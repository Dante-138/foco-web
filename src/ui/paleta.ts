// Paleta de comandos: Ctrl+K (Cmd+K no Mac) em qualquer tela. Vai para uma seção ou cria
// tarefa ou nota com o texto digitado (regras em nucleo/comandos.ts).

import { resultados, type Destino, type Resultado } from '../nucleo/comandos.ts';
import { SEM_LISTA_DE_TAREFAS, capturar, listaDeTarefas } from '../nucleo/fluxo.ts';
import { criarNota } from '../nucleo/notas.ts';
import { LIMITE_NOTAS } from '../nucleo/tarefas.ts';
import { loja } from '../dados/loja.ts';
import type { Contexto } from '../telas/tipos.ts';
import { abrirFolha, aviso } from './componentes.ts';
import { h, trocar } from './dom.ts';

// Ir para uma seção ou criar nota: a paleta já fechou. Tarefa é criada por `criarTarefaDaPaleta`.
function executar(r: Resultado, ctx: Contexto): void {
  if (r.tipo === 'ir') {
    ctx.navegar(r.destino);
    return;
  }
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
  aviso('Nota criada');
}

// Cria a tarefa do texto. Criada: avisa e devolve null (a paleta fecha). Nada criado: devolve a
// causa para a paleta mostrar ('' quando não é a falta de lista comum) e ela fica aberta.
function criarTarefaDaPaleta(r: Exclude<Resultado, { tipo: 'ir' }>, ctx: Contexto): string | null {
  const prazo = r.tipo === 'tarefa-hoje' ? ctx.hoje() : null;
  const antes = loja.app();
  loja.mudarApp((e) => capturar(e, { id: ctx.gerarId(), texto: r.texto, agora: ctx.agora(), prazo }));
  if (loja.app() === antes) return listaDeTarefas(antes) ? '' : SEM_LISTA_DE_TAREFAS;
  aviso(prazo ? 'Tarefa para hoje' : 'Tarefa criada');
  return null;
}

// Ir e nota fecham a paleta e depois executam; tarefa cria primeiro e só fecha se criou. Devolve
// a causa a mostrar quando a paleta fica aberta, ou null quando fechou.
function escolherResultado(r: Resultado, ctx: Contexto, fechar: () => void): string | null {
  if (r.tipo === 'ir' || r.tipo === 'nota') {
    fechar();
    executar(r, ctx);
    return null;
  }
  const causa = criarTarefaDaPaleta(r, ctx);
  if (causa === null) fechar();
  return causa;
}

function linhaDoResultado(r: Resultado, ativa: boolean, aoEscolher: () => void): HTMLElement {
  return h(
    'li',
    {
      class: ativa ? 'linha paleta-item ativo' : 'linha paleta-item',
      attrs: { role: 'option', 'aria-selected': ativa ? 'true' : 'false' },
      on: { click: aoEscolher },
    },
    r.rotulo,
  );
}

export function abrirPaleta(ctx: Contexto, destinos: readonly Destino[]): void {
  abrirFolha('Buscar ou criar', (corpo, fechar) => {
    const campo = h('input', {
      class: 'entrada',
      attrs: {
        type: 'text',
        autocomplete: 'off',
        'aria-label': 'Buscar ou criar',
        maxlength: LIMITE_NOTAS,
        placeholder: 'Seção, ou t tarefa, h tarefa para hoje, n nota',
      },
    });
    const lista = h('ul', { class: 'lista paleta-lista', attrs: { role: 'listbox', 'aria-label': 'Resultados' } });
    const causa = h('p', { class: 'secundario', attrs: { role: 'status' } });
    let itens: Resultado[] = [];
    let atual = 0;
    const escolher = (r: Resultado | undefined): void => {
      if (!r) return;
      const aberta = escolherResultado(r, ctx, fechar);
      if (aberta === null) return;
      causa.textContent = aberta;
      campo.focus();
    };
    const desenhar = (): void => {
      itens = resultados(campo.value, destinos);
      const linhas = itens.map((r, i) =>
        linhaDoResultado(r, i === atual, () => {
          escolher(r);
        }),
      );
      trocar(lista, linhas);
    };
    campo.addEventListener('input', () => {
      causa.textContent = '';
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
    trocar(corpo, campo, lista, causa);
    desenhar();
    queueMicrotask(() => {
      campo.focus();
    });
  });
}
