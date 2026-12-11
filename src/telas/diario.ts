// Tela Diário: provisória, substituída pela versão completa.

import { cabecalhoTela, vazio } from '../ui/componentes.ts';
import { trocar } from '../ui/dom.ts';
import type { MontarTela } from './tipos.ts';

export const montar: MontarTela = (raiz) => {
  trocar(raiz, cabecalhoTela('Diário'), vazio('Em construção.'));
  return () => undefined;
};
