// Montagem do DOM sem HTML em texto (o lint proíbe innerHTML): h() cria o elemento,
// aplica classe, atributos e eventos e põe os filhos como nós ou texto.
//
//   h('button', { class: 'botao', on: { click: salvar } }, 'Salvar')

type Filho = Node | string | number | null | undefined | false;
type Ouvintes = Partial<{ [K in keyof HTMLElementEventMap]: (evento: HTMLElementEventMap[K]) => void }>;

export interface Props {
  class?: string;
  attrs?: Record<string, string | number | boolean | null | undefined>;
  on?: Ouvintes;
  dataset?: Record<string, string>;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...filhos: (Filho | Filho[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  for (const [nome, valor] of Object.entries(props.attrs ?? {})) {
    if (valor === true) el.setAttribute(nome, '');
    else if (valor !== false && valor !== null && valor !== undefined) el.setAttribute(nome, String(valor));
  }
  for (const [nome, valor] of Object.entries(props.dataset ?? {})) el.dataset[nome] = valor;
  for (const [evento, ouvinte] of Object.entries(props.on ?? {})) {
    el.addEventListener(evento, ouvinte as EventListener);
  }
  anexar(el, filhos.flat());
  return el;
}

export function anexar(pai: Node, filhos: Filho[]): void {
  for (const filho of filhos) {
    if (filho === null || filho === undefined || filho === false) continue;
    pai.appendChild(
      typeof filho === 'string' || typeof filho === 'number' ? document.createTextNode(String(filho)) : filho,
    );
  }
}

// Largura em % pelo CSSOM: a CSP (style-src 'self') bloqueia o atributo style no HTML, mas
// não a propriedade definida por script.
export function comLargura<T extends HTMLElement>(el: T, percentual: number): T {
  el.style.width = `${String(Math.min(100, Math.max(0, percentual)))}%`;
  return el;
}

export function trocar(pai: Element, ...filhos: (Filho | Filho[])[]): void {
  pai.replaceChildren();
  anexar(pai, filhos.flat());
}

// Ícones em SVG montados por createElementNS (traço simples, 24x24).
const CAMINHOS: Record<string, string> = {
  hoje: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  tarefas: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  habitos: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  rotinas: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  agenda: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  notas: 'M6 3h9l5 5v13H6zM14 3v6h6M9 13h6M9 17h6',
  diario: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  metas: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 11.5v1',
  foco: 'M12 8v5l2 2M9 2h6M12 4a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  visao: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  ponte: 'M3 16c3-6 15-6 18 0M3 16v3M21 16v3M8 12v7M16 12v7M3 19h18',
  direcao: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5 13.4 13.4 8.5 15.5l2.1-4.9z',
  mais: 'M12 5v14M5 12h14',
  lixo: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  estrela: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
  fechar: 'M6 6l12 12M18 6 6 18',
  menu: 'M4 6h16M4 12h16M4 18h16',
  busca: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
};

export function icone(nome: keyof typeof CAMINHOS, classe = 'icone'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', classe);
  const caminho = document.createElementNS(ns, 'path');
  caminho.setAttribute('d', CAMINHOS[nome] ?? CAMINHOS['mais'] ?? '');
  svg.appendChild(caminho);
  return svg;
}
