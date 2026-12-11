// Esqueleto do site: barra lateral com as seções, área da tela e a rota pelo hash
// (#tarefas, #agenda...). O hash funciona no GitHub Pages sem configuração de servidor.

import { formatarLongo } from './nucleo/datas.ts';
import { h, icone, trocar } from './ui/dom.ts';
import type { Contexto, MontarTela } from './telas/tipos.ts';
import { montar as hoje } from './telas/hoje.ts';
import { montar as tarefas } from './telas/tarefas.ts';
import { montar as rotinas } from './telas/rotinas.ts';
import { montar as habitos } from './telas/habitos.ts';
import { montar as foco } from './telas/foco.ts';
import { montar as agenda } from './telas/agenda.ts';
import { montar as metas } from './telas/metas.ts';
import { montar as notas } from './telas/notas.ts';
import { montar as diario } from './telas/diario.ts';
import { montar as visao } from './telas/visao.ts';
import { montar as ponte } from './telas/ponte.ts';

interface Rota {
  id: string;
  titulo: string;
  grupo: string;
  montar: MontarTela;
}

const INICIO: Rota = { id: 'hoje', titulo: 'Hoje', grupo: '', montar: hoje };

export const ROTAS: readonly Rota[] = [
  INICIO,
  { id: 'tarefas', titulo: 'Tarefas', grupo: 'Executar', montar: tarefas },
  { id: 'rotinas', titulo: 'Rotinas', grupo: 'Executar', montar: rotinas },
  { id: 'habitos', titulo: 'Hábitos', grupo: 'Executar', montar: habitos },
  { id: 'foco', titulo: 'Foco e alarmes', grupo: 'Executar', montar: foco },
  { id: 'agenda', titulo: 'Agenda', grupo: 'Planejar', montar: agenda },
  { id: 'metas', titulo: 'Metas', grupo: 'Planejar', montar: metas },
  { id: 'notas', titulo: 'Notas', grupo: 'Registrar', montar: notas },
  { id: 'diario', titulo: 'Diário', grupo: 'Registrar', montar: diario },
  { id: 'visao', titulo: 'Visão', grupo: 'Você', montar: visao },
  { id: 'ponte', titulo: 'Ponte com o app', grupo: 'Você', montar: ponte },
];

const rotaDoHash = (): Rota => ROTAS.find((r) => `#${r.id}` === location.hash) ?? INICIO;

function navegacao(): HTMLElement {
  const grupos = [...new Set(ROTAS.map((r) => r.grupo))];
  return h(
    'nav',
    { class: 'nav', attrs: { 'aria-label': 'Seções' } },
    ...grupos.map((grupo) =>
      h(
        'div',
        { class: 'nav-grupo' },
        grupo ? h('p', { class: 'nav-titulo' }, grupo) : null,
        ...ROTAS.filter((r) => r.grupo === grupo).map((r) =>
          h(
            'a',
            { class: 'nav-item', attrs: { href: `#${r.id}` }, dataset: { rota: r.id } },
            icone(r.id),
            h('span', {}, r.titulo),
          ),
        ),
      ),
    ),
  );
}

export function iniciarLayout(raiz: HTMLElement, ctx: Contexto): void {
  const area = h('main', { class: 'tela', attrs: { id: 'tela', tabindex: '-1' } });
  const data = h('p', { class: 'lateral-data' });
  const lateral = h(
    'aside',
    { class: 'lateral' },
    h('div', { class: 'marca' }, h('span', { class: 'marca-ponto' }), 'Foco'),
    data,
    navegacao(),
    h('p', { class: 'lateral-versao' }, `v${__VERSAO__} · ${__COMMIT__}`),
  );
  const alternar = h(
    'button',
    {
      class: 'botao-icone menu-movel',
      attrs: { type: 'button', 'aria-label': 'Abrir menu' },
      on: { click: () => lateral.classList.toggle('aberta') },
    },
    icone('menu'),
  );
  trocar(raiz, h('div', { class: 'casca' }, lateral, h('div', { class: 'conteudo' }, alternar, area)));

  let limpar: () => void = () => undefined;
  const mostrar = (): void => {
    const rota = rotaDoHash();
    limpar();
    area.replaceChildren();
    data.textContent = formatarLongo(ctx.hoje());
    for (const item of lateral.querySelectorAll<HTMLAnchorElement>('.nav-item')) {
      item.toggleAttribute('aria-current', item.dataset['rota'] === rota.id);
    }
    lateral.classList.remove('aberta');
    document.title = `${rota.titulo} · Foco`;
    limpar = rota.montar(area, ctx);
  };
  window.addEventListener('hashchange', mostrar);
  mostrar();
}
