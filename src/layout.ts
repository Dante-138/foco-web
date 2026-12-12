// Esqueleto do site: barra lateral com as seções, área da tela e a rota pelo hash
// (#tarefas, #agenda...). O hash funciona no GitHub Pages sem configuração de servidor.
//
// Poucas seções de propósito. Primeiro as do app, na mesma ordem dele (Hoje, Hábitos,
// Rotinas, Tarefas); depois as que só o site tem. Metas, diário e visão são uma seção só
// (Direção). A ponte fica no rodapé do menu.

import { formatarLongo } from './nucleo/datas.ts';
import { h, icone, trocar } from './ui/dom.ts';
import type { Contexto, MontarTela } from './telas/tipos.ts';
import { montar as hoje } from './telas/hoje.ts';
import { montar as habitos } from './telas/habitos.ts';
import { montar as rotinas } from './telas/rotinas.ts';
import { montar as tarefas } from './telas/tarefas.ts';
import { montar as agenda } from './telas/agenda.ts';
import { montar as notas } from './telas/notas.ts';
import { montar as foco } from './telas/foco.ts';
import { direcao } from './telas/direcao.ts';
import { montar as ponte } from './telas/ponte.ts';
import { abrirPaleta } from './ui/paleta.ts';

type Menu = 'app' | 'site' | 'rodape' | 'atalho';

interface Rota {
  id: string;
  titulo: string;
  menu: Menu;
  item: string; // item do menu que fica marcado
  montar: MontarTela;
}

const INICIO: Rota = { id: 'hoje', titulo: 'Hoje', menu: 'app', item: 'hoje', montar: hoje };

export const ROTAS: readonly Rota[] = [
  INICIO,
  { id: 'habitos', titulo: 'Hábitos', menu: 'app', item: 'habitos', montar: habitos },
  { id: 'rotinas', titulo: 'Rotinas', menu: 'app', item: 'rotinas', montar: rotinas },
  { id: 'tarefas', titulo: 'Tarefas', menu: 'app', item: 'tarefas', montar: tarefas },
  { id: 'agenda', titulo: 'Agenda', menu: 'site', item: 'agenda', montar: agenda },
  { id: 'notas', titulo: 'Notas', menu: 'site', item: 'notas', montar: notas },
  { id: 'foco', titulo: 'Foco e alarmes', menu: 'site', item: 'foco', montar: foco },
  { id: 'direcao', titulo: 'Direção', menu: 'site', item: 'direcao', montar: direcao('metas') },
  { id: 'ponte', titulo: 'Ponte com o app', menu: 'rodape', item: 'ponte', montar: ponte },
  // Atalhos para uma parte da Direção (links da tela Hoje, por exemplo).
  { id: 'metas', titulo: 'Metas', menu: 'atalho', item: 'direcao', montar: direcao('metas') },
  { id: 'diario', titulo: 'Diário', menu: 'atalho', item: 'direcao', montar: direcao('diario') },
  { id: 'visao', titulo: 'Visão', menu: 'atalho', item: 'direcao', montar: direcao('visao') },
];

const rotaDoHash = (): Rota => ROTAS.find((r) => `#${r.id}` === location.hash) ?? INICIO;

const itemDoMenu = (r: Rota): HTMLAnchorElement =>
  h(
    'a',
    { class: 'nav-item', attrs: { href: `#${r.id}` }, dataset: { rota: r.id } },
    icone(r.id),
    h('span', {}, r.titulo),
  );

function navegacao(menu: Menu, classe: string): HTMLElement {
  return h(
    'nav',
    { class: classe, attrs: { 'aria-label': menu === 'rodape' ? 'Ajustes' : 'Seções' } },
    ...ROTAS.filter((r) => r.menu === menu).map(itemDoMenu),
  );
}

// Celular e janela estreita: o menu abre por cima da tela, com um véu que fecha ao tocar.
function menuMovel(lateral: HTMLElement): {
  veu: HTMLElement;
  alternar: HTMLButtonElement;
  abrirMenu: (aberto: boolean) => void;
} {
  const veu = h('div', { class: 'veu' });
  // No celular, o "Mais" da barra de abas abre o menu com as outras seções. Sem aria-label: o
  // nome acessível é o texto visível, e o aria-expanded diz se o menu está aberto.
  const alternar = h(
    'button',
    { class: 'aba-item', attrs: { type: 'button', 'aria-expanded': 'false' } },
    h('span', { class: 'pilula' }, icone('menu')),
    h('span', { class: 'aba-rotulo' }, 'Mais'),
  );
  const abrirMenu = (aberto: boolean): void => {
    const estavaAberto = lateral.classList.contains('aberta');
    // Fechada, a lateral some (e o que estiver com o foco dentro dela o perde): o foco volta ao "Mais".
    const devolverFoco = estavaAberto && !aberto && lateral.contains(document.activeElement);
    lateral.classList.toggle('aberta', aberto);
    document.body.classList.toggle('menu-aberto', aberto);
    alternar.setAttribute('aria-expanded', String(aberto));
    // Ao abrir, o foco entra no menu: ele vem antes da barra de abas na página, e o Tab a partir do
    // "Mais" não chegaria nele.
    if (aberto && !estavaAberto) lateral.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
    if (devolverFoco) alternar.focus({ preventScroll: true });
  };
  alternar.addEventListener('click', () => {
    abrirMenu(!lateral.classList.contains('aberta'));
  });
  veu.addEventListener('click', () => {
    abrirMenu(false);
  });
  document.addEventListener('keydown', (evento) => {
    // Com uma folha aberta por cima (a paleta, por exemplo), o Escape é dela: o menu continua aberto, o
    // foco volta ao botão que abriu a folha e o Escape seguinte fecha o menu.
    if (evento.key === 'Escape' && !document.querySelector('dialog[open]')) abrirMenu(false);
  });
  return { veu, alternar, abrirMenu };
}

// Celular: a mesma barra de abas do app (Hoje, Hábitos, Rotinas, Tarefas) e o "Mais".
function barraDeAbas(mais: HTMLButtonElement): HTMLElement {
  const abas = ROTAS.filter((r) => r.menu === 'app').map((r) =>
    h(
      'a',
      { class: 'aba-item', attrs: { href: `#${r.id}` }, dataset: { rota: r.id } },
      h('span', { class: 'pilula' }, icone(r.id)),
      h('span', { class: 'aba-rotulo' }, r.titulo),
    ),
  );
  return h('nav', { class: 'abas', attrs: { 'aria-label': 'Abas' } }, ...abas, mais);
}

// Botão "Buscar ou criar" na lateral e o atalho Ctrl+K (Cmd+K) em qualquer tela.
function ligarPaleta(ctx: Contexto): HTMLButtonElement {
  const destinos = ROTAS.filter((r) => r.menu !== 'atalho').map((r) => ({ id: r.id, titulo: r.titulo }));
  document.addEventListener('keydown', (evento) => {
    if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k') {
      evento.preventDefault();
      abrirPaleta(ctx, destinos);
    }
  });
  return h(
    'button',
    {
      class: 'botao-paleta',
      attrs: { type: 'button' },
      on: {
        click: () => {
          abrirPaleta(ctx, destinos);
        },
      },
    },
    icone('busca'),
    h('span', {}, 'Buscar ou criar'),
    h('kbd', {}, 'Ctrl K'),
  );
}

export function iniciarLayout(raiz: HTMLElement, ctx: Contexto): void {
  const area = h('main', { class: 'tela', attrs: { id: 'tela', tabindex: '-1' } });
  const data = h('p', { class: 'lateral-data' });
  const lateral = h(
    'aside',
    { class: 'lateral' },
    h(
      'div',
      { class: 'marca' },
      h('img', { class: 'marca-logo', attrs: { src: './favicon.svg', alt: '', width: 28, height: 28 } }),
      'Foco',
    ),
    data,
    ligarPaleta(ctx),
    h(
      'div',
      { class: 'nav' },
      navegacao('app', 'nav-grupo'),
      h('hr', { class: 'nav-divisor' }),
      navegacao('site', 'nav-grupo'),
    ),
    h(
      'div',
      { class: 'lateral-rodape' },
      navegacao('rodape', 'nav-grupo'),
      h('p', { class: 'lateral-versao' }, `v${__VERSAO__} · ${__COMMIT__}`),
    ),
  );
  const { veu, alternar, abrirMenu } = menuMovel(lateral);
  trocar(
    raiz,
    h('div', { class: 'casca' }, lateral, veu, h('div', { class: 'conteudo' }, area)),
    barraDeAbas(alternar),
  );

  let limpar: () => void = () => undefined;
  const mostrar = (): void => {
    const rota = rotaDoHash();
    limpar();
    area.replaceChildren();
    data.textContent = formatarLongo(ctx.hoje());
    for (const item of raiz.querySelectorAll<HTMLAnchorElement>('.nav-item, a.aba-item')) {
      item.toggleAttribute('aria-current', item.dataset['rota'] === rota.item);
    }
    abrirMenu(false);
    document.title = `${rota.titulo} · Foco`;
    limpar = rota.montar(area, ctx);
  };
  window.addEventListener('hashchange', mostrar);
  mostrar();
}
