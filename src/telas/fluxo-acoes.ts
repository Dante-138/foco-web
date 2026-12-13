// Os passos do fluxo ideia > tarefa > hábito > rotina, iguais em todas as telas que os oferecem:
// chamam o núcleo (src/nucleo/fluxo.ts), aplicam o estado novo e oferecem o Desfazer, que desfaz
// só o que o passo fez. Quem chama fecha antes a folha de onde veio: o aviso fica no corpo da
// página, atrás de qualquer folha aberta. Passo recusado pelo núcleo deixa o estado como está.

import type { Habito, Rotina } from '../nucleo/app-foco.ts';
import {
  SEM_LISTA_DE_TAREFAS,
  desfazerHabito,
  habitoParaRotina,
  tarefaParaHabito,
  tirarDaRotina,
  virarTarefa,
} from '../nucleo/fluxo.ts';
import { LIMITES_ROTINA } from '../nucleo/rotinas.ts';
import { moverTarefa, tarefaPorId } from '../nucleo/tarefas.ts';
import { loja } from '../dados/loja.ts';
import { abrirFolha, aviso, botao } from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import type { Contexto } from './tipos.ts';

// "Virar tarefa": a ideia ou o problema vai para a lista das tarefas comuns.
export function virarTarefaDaIdeia(id: string): void {
  const antes = tarefaPorId(loja.app(), id);
  if (!antes) return;
  const app = loja.app();
  loja.mudarApp((e) => virarTarefa(e, id));
  if (loja.app() === app) {
    aviso(SEM_LISTA_DE_TAREFAS);
    return;
  }
  aviso('Virou tarefa', () => {
    loja.mudarApp((e) => moverTarefa(e, id, antes.listaId));
  });
}

// "Virar hábito": nasce um hábito diário com o nome da tarefa, e a tarefa é concluída. Se o
// núcleo recusa, não avisa nada: o Desfazer apagaria um hábito que já existia.
export function virarHabitoDaTarefa(id: string, ctx: Contexto): void {
  const antes = tarefaPorId(loja.app(), id);
  if (!antes) return;
  const app = loja.app();
  const habitoId = ctx.gerarId();
  loja.mudarApp((e) => tarefaParaHabito(e, { tarefaId: id, habitoId }, ctx.agora()));
  if (loja.app() === app) return;
  aviso('Virou hábito', () => {
    loja.mudarApp((e) => desfazerHabito(e, { habitoId, antes }));
  });
}

function poeNaRotina(habito: Habito, rotina: Rotina, ctx: Contexto): void {
  const itemId = ctx.gerarId();
  const app = loja.app();
  loja.mudarApp((e) => habitoParaRotina(e, { habitoId: habito.id, rotinaId: rotina.id, itemId }));
  if (loja.app() === app) {
    aviso(`Uma rotina pode ter até ${String(LIMITES_ROTINA.itens)} linhas.`);
    return;
  }
  aviso('Posto na rotina', () => {
    loja.mudarApp((e) => tirarDaRotina(e, { rotinaId: rotina.id, itemId }));
  });
}

// "Pôr na rotina": um item com o nome do hábito, ligado a ele, no fim da rotina. Com uma rotina
// só, põe nela; com mais de uma, pergunta qual. A folha do hábito (`fechar`) e a da escolha
// fecham antes do aviso.
export function porHabitoNaRotina(habito: Habito, fechar: () => void, ctx: Contexto): void {
  const rotinas = loja.app().rotinas;
  const [unica] = rotinas;
  if (unica && rotinas.length === 1) {
    fechar();
    poeNaRotina(habito, unica, ctx);
    return;
  }
  abrirFolha('Pôr na rotina', (corpo, fecharEscolha) => {
    trocar(
      corpo,
      h(
        'div',
        { class: 'fluxo-escolhas' },
        ...rotinas.map((rotina) =>
          botao(rotina.nome, () => {
            fecharEscolha();
            fechar();
            poeNaRotina(habito, rotina, ctx);
          }),
        ),
      ),
    );
  });
}
