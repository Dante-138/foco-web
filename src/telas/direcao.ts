// Direção: metas, diário e visão numa seção só, com um seletor no topo. Cada parte é a sua
// própria tela (metas.ts, diario.ts, visao.ts); esta só alterna entre elas.

import { segmentos } from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import { montar as metas } from './metas.ts';
import { montar as diario } from './diario.ts';
import { montar as visao } from './visao.ts';
import type { MontarTela } from './tipos.ts';

export type ParteDirecao = 'metas' | 'diario' | 'visao';

const PARTES: readonly { valor: ParteDirecao; rotulo: string; montar: MontarTela }[] = [
  { valor: 'metas', rotulo: 'Metas', montar: metas },
  { valor: 'diario', rotulo: 'Diário', montar: diario },
  { valor: 'visao', rotulo: 'Visão', montar: visao },
];

export function direcao(inicial: ParteDirecao): MontarTela {
  return (raiz, ctx) => {
    const seletor = h('div', { class: 'direcao-seletor' });
    const area = h('div');
    let limpar: () => void = () => undefined;
    const mostrar = (parte: string): void => {
      const escolhida = PARTES.find((p) => p.valor === parte) ?? PARTES[0];
      if (!escolhida) return;
      limpar();
      trocar(seletor, segmentos(PARTES, escolhida.valor, mostrar));
      area.replaceChildren();
      limpar = escolhida.montar(area, ctx);
    };
    trocar(raiz, seletor, area);
    mostrar(inicial);
    return () => {
      limpar();
    };
  };
}
