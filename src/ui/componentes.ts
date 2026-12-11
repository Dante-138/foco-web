// Peças de interface reaproveitadas por todas as telas. Mesmo visual em todo o site:
// quem faz uma tela nova monta com estas peças e com as classes de estilo.css.

import { h, icone, trocar } from './dom.ts';

type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo';

export function botao(
  rotulo: string,
  aoClicar: (evento: MouseEvent) => void,
  opcoes: { variante?: Variante; icone?: string; titulo?: string; tipo?: 'button' | 'submit' } = {},
): HTMLButtonElement {
  const { variante = 'secundario', tipo = 'button' } = opcoes;
  return h(
    'button',
    {
      class: `botao botao-${variante}`,
      attrs: { type: tipo, title: opcoes.titulo, 'aria-label': rotulo === '' ? opcoes.titulo : undefined },
      on: { click: aoClicar },
    },
    opcoes.icone ? icone(opcoes.icone) : null,
    rotulo,
  );
}

export function botaoIcone(
  nomeIcone: string,
  titulo: string,
  aoClicar: (evento: MouseEvent) => void,
): HTMLButtonElement {
  return h(
    'button',
    { class: 'botao-icone', attrs: { type: 'button', title: titulo, 'aria-label': titulo }, on: { click: aoClicar } },
    icone(nomeIcone),
  );
}

export function campo(
  rotulo: string,
  controle: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  dica?: string,
): HTMLLabelElement {
  return h(
    'label',
    { class: 'campo' },
    h('span', { class: 'campo-rotulo' }, rotulo),
    controle,
    dica ? h('small', { class: 'campo-dica' }, dica) : null,
  );
}

export function entrada(
  valor: string,
  opcoes: { tipo?: string; placeholder?: string; id?: string; aoMudar?: (valor: string) => void } = {},
): HTMLInputElement {
  const el = h('input', {
    class: 'entrada',
    attrs: { type: opcoes.tipo ?? 'text', placeholder: opcoes.placeholder, id: opcoes.id, autocomplete: 'off' },
  });
  el.value = valor;
  const aoMudar = opcoes.aoMudar;
  if (aoMudar)
    el.addEventListener('input', () => {
      aoMudar(el.value);
    });
  return el;
}

export function areaTexto(
  valor: string,
  opcoes: { linhas?: number; placeholder?: string; id?: string } = {},
): HTMLTextAreaElement {
  const el = h('textarea', {
    class: 'entrada',
    attrs: { rows: opcoes.linhas ?? 4, placeholder: opcoes.placeholder, id: opcoes.id },
  });
  el.value = valor;
  return el;
}

export function seletor(
  opcoes: readonly { valor: string; rotulo: string }[],
  atual: string,
  id?: string,
): HTMLSelectElement {
  const el = h(
    'select',
    { class: 'entrada', attrs: { id } },
    ...opcoes.map((o) => h('option', { attrs: { value: o.valor } }, o.rotulo)),
  );
  el.value = atual;
  return el;
}

export function marcador(marcado: boolean, rotulo: string, aoMudar: (marcado: boolean) => void): HTMLInputElement {
  const el = h('input', { class: 'marcador', attrs: { type: 'checkbox', 'aria-label': rotulo } });
  el.checked = marcado;
  el.addEventListener('change', () => {
    aoMudar(el.checked);
  });
  return el;
}

// Cabeçalho de toda tela: título grande, subtítulo e ações à direita.
export function cabecalhoTela(titulo: string, subtitulo?: string, ...acoes: HTMLElement[]): HTMLElement {
  return h(
    'header',
    { class: 'tela-cabecalho' },
    h(
      'div',
      {},
      h('h1', { class: 'tela-titulo' }, titulo),
      subtitulo ? h('p', { class: 'tela-subtitulo' }, subtitulo) : null,
    ),
    acoes.length ? h('div', { class: 'tela-acoes' }, ...acoes) : null,
  );
}

export function cartao(titulo: string | null, ...conteudo: (Node | string | null)[]): HTMLElement {
  return h('section', { class: 'cartao' }, titulo ? h('h2', { class: 'cartao-titulo' }, titulo) : null, ...conteudo);
}

export function vazio(mensagem: string, acao?: HTMLElement): HTMLElement {
  return h('div', { class: 'vazio' }, h('p', {}, mensagem), acao ?? null);
}

export function chip(textoChip: string, tom: 'neutro' | 'acento' | 'perigo' | 'ok' = 'neutro'): HTMLElement {
  return h('span', { class: `chip chip-${tom}` }, textoChip);
}

// Controle segmentado (abas pequenas dentro de uma tela).
export function segmentos(
  opcoes: readonly { valor: string; rotulo: string }[],
  atual: string,
  aoEscolher: (valor: string) => void,
): HTMLElement {
  return h(
    'div',
    { class: 'segmentos', attrs: { role: 'tablist' } },
    ...opcoes.map((o) =>
      h(
        'button',
        {
          class: o.valor === atual ? 'segmento ativo' : 'segmento',
          attrs: { type: 'button', role: 'tab', 'aria-selected': o.valor === atual ? 'true' : 'false' },
          on: {
            click: () => {
              aoEscolher(o.valor);
            },
          },
        },
        o.rotulo,
      ),
    ),
  );
}

// Folha (janela modal) com <dialog>. Devolve o corpo para a tela preencher e a função de fechar.
export function abrirFolha(titulo: string, montarCorpo: (corpo: HTMLElement, fechar: () => void) => void): () => void {
  const corpo = h('div', { class: 'folha-corpo' });
  const dialogo = h('dialog', { class: 'folha', attrs: { 'aria-label': titulo } });
  const fechar = (): void => {
    dialogo.close();
    dialogo.remove();
  };
  trocar(
    dialogo,
    h('header', { class: 'folha-topo' }, h('h2', {}, titulo), botaoIcone('fechar', 'Fechar', fechar)),
    corpo,
  );
  dialogo.addEventListener('cancel', (evento) => {
    evento.preventDefault();
    fechar();
  });
  document.body.appendChild(dialogo);
  montarCorpo(corpo, fechar);
  dialogo.showModal();
  return fechar;
}

export function confirmar(pergunta: string, rotuloSim: string, aoConfirmar: () => void): void {
  abrirFolha('Confirmar', (corpo, fechar) => {
    trocar(
      corpo,
      h('p', {}, pergunta),
      h(
        'div',
        { class: 'linha-acoes' },
        botao('Cancelar', fechar, { variante: 'fantasma' }),
        botao(
          rotuloSim,
          () => {
            fechar();
            aoConfirmar();
          },
          { variante: 'perigo' },
        ),
      ),
    );
  });
}

// Aviso no rodapé, com "Desfazer" opcional. Some sozinho em 6 s.
let avisoAtual: HTMLElement | null = null;
export function aviso(mensagem: string, desfazer?: () => void): void {
  avisoAtual?.remove();
  const el = h(
    'div',
    { class: 'aviso', attrs: { role: 'status' } },
    h('span', {}, mensagem),
    desfazer
      ? h(
          'button',
          {
            class: 'aviso-acao',
            attrs: { type: 'button' },
            on: {
              click: () => {
                desfazer();
                el.remove();
              },
            },
          },
          'Desfazer',
        )
      : null,
  );
  avisoAtual = el;
  document.body.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 6000);
}
