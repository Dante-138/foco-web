// Contrato de toda tela do site.
//
// montar(raiz, ctx) desenha a tela dentro de raiz e devolve a função de limpeza (cancelar
// assinaturas da loja, timers e ouvintes globais). O layout chama a limpeza ao trocar de tela.
//
// Regras para quem escreve uma tela:
// - Dados só pela loja (src/dados/loja.ts): loja.app(), loja.web(), loja.mudarApp(fn),
//   loja.mudarWeb(fn) e loja.assinar(fn). A regra de negócio fica no núcleo, em função pura.
// - Ao mudar a loja, redesenhe só as listas; formulário com foco não é redesenhado.
// - Interface com as peças de src/ui/componentes.ts e as classes de src/estilo.css.

import type { DataIso } from '../nucleo/datas.ts';

export interface Contexto {
  hoje: () => DataIso; // dia local de agora
  agora: () => number; // Date.now()
  gerarId: () => string;
  navegar: (rota: string) => void; // ex.: navegar('tarefas')
}

export type MontarTela = (raiz: HTMLElement, ctx: Contexto) => () => void;
