// Tela Hoje: painel geral do dia. Cabeçalho, faixa de números, o que fazer agora (rotina),
// tarefas e hábitos de hoje, agenda, metas da semana e o fechamento do dia. Sem dado de
// exemplo: o que falta vira orientação. Os campos de entrada não são redesenhados.

import './hoje.css';
import { loja } from '../dados/loja.ts';
import type { ItemRotina, Tarefa } from '../nucleo/app-foco.ts';
import { formatarLongo, rotuloRelativo, type DataIso } from '../nucleo/datas.ts';
import { salvarEntrada } from '../nucleo/diario.ts';
import { formatarMinutos } from '../nucleo/foco.ts';
import { alternarMarca } from '../nucleo/habitos.ts';
import {
  agendaDoDia,
  agoraDaRotina,
  fechamentoDoDia,
  fraseDaVisao,
  habitosDoDia,
  metasDaSemana,
  numerosDoDia,
  saudacao,
  tarefasDoDia,
  type HabitoDoDia,
} from '../nucleo/painel.ts';
import { emQuanto, marcarItem } from '../nucleo/rotinas.ts';
import { concluirTarefa, desfazerConclusao, rotuloPrazo, tarefaPorId } from '../nucleo/tarefas.ts';
import { LISTA_IDEIAS, LISTA_PROBLEMAS, criarTarefaComum, listaDeTarefas } from '../nucleo/fluxo.ts';
import { diaLocalDe, instanteLocal } from '../servicos/alarmes.ts';
import { aviso, cartao, chip, entrada, marcador, vazio } from '../ui/componentes.ts';
import { comLargura, h, trocar } from '../ui/dom.ts';
import { barraDeCaptura, desenharCaixa } from './painel-captura.ts';
import type { Contexto, MontarTela } from './tipos.ts';

const ESPERA_FECHAMENTO_MS = 600;
const REDESENHO_MS = 60_000;

const link = (rota: string, texto: string, classe = 'hoje-link'): HTMLAnchorElement =>
  h('a', { class: classe, attrs: { href: `#${rota}` } }, texto);

const percentual = (valor: number): string => `${String(Math.round(valor))}%`;

// ----------------------------------------------------------------- cabeçalho

function desenharTopo(topo: HTMLElement, ctx: Contexto): void {
  const web = loja.web();
  const frase = fraseDaVisao(web);
  trocar(
    topo,
    h('h1', { class: 'tela-titulo' }, saudacao(instanteLocal(ctx.agora()).minutos)),
    h('p', { class: 'tela-subtitulo' }, formatarLongo(ctx.hoje())),
    frase ? h('p', { class: 'hoje-frase' }, frase, ' ', link('visao', 'Visão', 'hoje-link secundario')) : null,
  );
}

// -------------------------------------------------------------------- faixa

function numero(rota: string, rotulo: string, valor: string, detalhe: string): HTMLElement {
  return h(
    'a',
    { class: 'cartao hoje-numero', attrs: { href: `#${rota}` } },
    h('span', { class: 'secundario' }, rotulo),
    h('span', { class: 'numero-grande' }, valor),
    h('span', { class: 'secundario' }, detalhe),
  );
}

function desenharFaixa(faixa: HTMLElement, ctx: Contexto): void {
  const n = numerosDoDia({ app: loja.app(), web: loja.web(), hoje: ctx.hoje(), diaDe: diaLocalDe });
  const atrasadas = n.tarefas.atrasadas;
  trocar(
    faixa,
    numero(
      'tarefas',
      'Tarefas',
      String(n.tarefas.total),
      atrasadas > 0 ? `${String(atrasadas)} atrasada${atrasadas === 1 ? '' : 's'}` : 'para hoje',
    ),
    numero('habitos', 'Hábitos', `${String(n.habitos.feitos)}/${String(n.habitos.devidos)}`, 'cumpridos hoje'),
    numero(
      'rotinas',
      'Rotina do dia',
      n.rotina.existe ? percentual(n.rotina.percentual) : '-',
      n.rotina.existe ? 'feito' : 'sem rotina hoje',
    ),
    numero('foco', 'Foco', formatarMinutos(n.foco.minutos), 'hoje'),
  );
}

// -------------------------------------------------------------------- agora

function linhaDeItem(item: ItemRotina, rotinaId: string, ctx: Contexto): HTMLElement {
  return h(
    'li',
    { class: 'linha' },
    marcador(false, item.texto, () => {
      loja.mudarApp((e) => marcarItem(e, { rotinaId, itemId: item.id, marcado: true, hoje: ctx.hoje() }));
    }),
    h('span', { class: 'linha-texto' }, item.texto),
    item.hora ? h('span', { class: 'secundario' }, item.hora) : null,
  );
}

function desenharAgora(zona: HTMLElement, ctx: Contexto): void {
  const agora = agoraDaRotina(loja.app(), ctx.hoje(), instanteLocal(ctx.agora()).minutos);
  if (!agora) {
    trocar(
      zona,
      vazio('Nenhuma rotina para hoje.', link('rotinas', 'Criar ou ajustar rotinas', 'botao botao-secundario')),
    );
    return;
  }
  const { rotina, progresso, horario, proximos } = agora;
  trocar(
    zona,
    h(
      'div',
      { class: 'hoje-topo-cartao' },
      h('strong', {}, rotina.nome),
      h('span', { class: 'secundario' }, `${String(progresso.feitos)} de ${String(progresso.total)}`),
      horario.atrasados > 0
        ? chip(`${String(horario.atrasados)} atrasado${horario.atrasados === 1 ? '' : 's'}`, 'perigo')
        : null,
    ),
    h(
      'div',
      {
        class: 'barra-progresso',
        attrs: { role: 'progressbar', 'aria-valuenow': progresso.percentual, 'aria-valuemin': 0, 'aria-valuemax': 100 },
      },
      comLargura(h('span'), progresso.percentual),
    ),
    horario.atual
      ? h(
          'p',
          { class: 'hoje-agora' },
          chip(horario.atualFeito ? 'Feito' : 'Agora', horario.atualFeito ? 'ok' : 'acento'),
          ' ',
          horario.atual.texto,
          ' ',
          h('span', { class: 'secundario' }, horario.atual.hora ?? ''),
        )
      : null,
    horario.proximo && horario.faltam !== null
      ? h('p', { class: 'secundario' }, `Próximo: ${horario.proximo.texto}, ${emQuanto(horario.faltam)}`)
      : null,
    proximos.length > 0
      ? h('ul', { class: 'lista' }, ...proximos.map((i) => linhaDeItem(i, rotina.id, ctx)))
      : h(
          'p',
          { class: 'secundario' },
          progresso.total === 0 ? 'A rotina não tem itens.' : 'Tudo marcado na rotina de hoje.',
        ),
  );
}

// ------------------------------------------------------------------ tarefas

function concluir(id: string, ctx: Contexto): void {
  const antes = tarefaPorId(loja.app(), id);
  if (!antes) return;
  const proximoId = ctx.gerarId();
  loja.mudarApp((e) =>
    concluirTarefa(e, id, { agora: ctx.agora(), hoje: ctx.hoje(), proximoId, gerarId: ctx.gerarId }),
  );
  aviso('Tarefa concluída', () => {
    loja.mudarApp((e) => desfazerConclusao(e, { id, repeticao: antes.repeticao, proximoId }));
  });
}

function linhaDeTarefa(t: Tarefa, hoje: DataIso, ctx: Contexto): HTMLElement {
  const atrasada = t.prazo !== null && t.prazo < hoje;
  return h(
    'li',
    { class: 'linha' },
    marcador(false, t.titulo, () => {
      concluir(t.id, ctx);
    }),
    h('span', { class: 'linha-texto' }, t.titulo),
    atrasada && t.prazo ? chip(rotuloPrazo(t.prazo, hoje), 'perigo') : null,
    t.hora ? h('span', { class: 'secundario' }, t.hora) : null,
  );
}

function desenharTarefas(zona: HTMLElement, ctx: Contexto): void {
  const hoje = ctx.hoje();
  const { itens, total } = tarefasDoDia(loja.app(), hoje);
  trocar(
    zona,
    itens.length === 0
      ? h('p', { class: 'secundario' }, 'Nada para hoje. Adicione abaixo o que precisa sair do papel.')
      : h('ul', { class: 'lista' }, ...itens.map((t) => linhaDeTarefa(t, hoje, ctx))),
    total > itens.length ? h('p', { class: 'secundario' }, `e mais ${String(total - itens.length)}`) : null,
  );
}

function adicionarRapido(ctx: Contexto): HTMLElement {
  const titulo = entrada('', { placeholder: 'Adicionar tarefa para hoje (Enter)' });
  titulo.setAttribute('aria-label', 'Nova tarefa para hoje');
  const adicionar = (): void => {
    const antes = loja.app();
    loja.mudarApp((e) =>
      criarTarefaComum(e, { id: ctx.gerarId(), titulo: titulo.value, prazo: ctx.hoje() }, ctx.agora()),
    );
    if (loja.app() !== antes) titulo.value = '';
    else if (titulo.value.trim() !== '' && !listaDeTarefas(antes)) aviso('Falta uma lista de tarefas');
    titulo.focus();
  };
  titulo.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') adicionar();
  });
  return h('div', { class: 'hoje-adicionar' }, titulo);
}

// ------------------------------------------------------------------ hábitos

function textoDoValor(x: HabitoDoDia): string {
  const meta = x.habito.meta ?? 1;
  const unidade = x.habito.unidade ? ` ${x.habito.unidade}` : '';
  return `${typeof x.valor === 'number' ? String(x.valor) : '0'} / ${String(meta)}${unidade}`;
}

function linhaDeHabito(x: HabitoDoDia, ctx: Contexto): HTMLElement {
  const feito = x.situacao === 'feito';
  const risco = x.emRisco ? chip('Sequência em risco', 'perigo') : null;
  if (x.habito.tipo === 'numero') {
    return h(
      'li',
      { class: 'linha' },
      h(
        'a',
        { class: 'hoje-habito', attrs: { href: '#habitos' } },
        h('span', { class: 'linha-texto' }, x.habito.nome),
        h('span', { class: 'secundario' }, textoDoValor(x)),
      ),
      risco,
      feito ? chip('Meta batida', 'ok') : null,
    );
  }
  return h(
    'li',
    { class: feito ? 'linha feita' : 'linha' },
    h(
      'button',
      {
        class: 'hoje-habito',
        attrs: { type: 'button', 'aria-pressed': feito ? 'true' : 'false', title: 'Marcar: feito, pulado, em branco' },
        on: {
          click: () => {
            loja.mudarApp((e) => alternarMarca(e, x.habito.id, ctx.hoje()));
          },
        },
      },
      h(
        'span',
        { class: feito ? 'hoje-marca feito' : 'hoje-marca' },
        feito ? 'Sim' : x.situacao === 'pulado' ? 'Pulou' : 'Não',
      ),
      h('span', { class: 'linha-texto' }, x.habito.nome),
    ),
    risco,
  );
}

function desenharHabitos(zona: HTMLElement, ctx: Contexto): void {
  const lista = habitosDoDia(loja.app(), ctx.hoje());
  trocar(
    zona,
    lista.length === 0
      ? vazio('Nenhum hábito agendado para hoje.', link('habitos', 'Ver hábitos', 'botao botao-secundario'))
      : h('ul', { class: 'lista' }, ...lista.map((x) => linhaDeHabito(x, ctx))),
  );
}

// ------------------------------------------------------------------- agenda

function desenharAgenda(zona: HTMLElement, ctx: Contexto): void {
  const { itens, alarme } = agendaDoDia(loja.app(), loja.web(), ctx.hoje(), instanteLocal(ctx.agora()).minutos);
  trocar(
    zona,
    itens.length === 0
      ? h('p', { class: 'secundario' }, 'Nada na agenda hoje. ', link('agenda', 'Abrir agenda'))
      : h(
          'ul',
          { class: 'lista' },
          ...itens.map((i) =>
            h(
              'li',
              { class: 'linha' },
              h('span', { class: 'hoje-hora secundario' }, i.hora ?? 'Dia'),
              h('span', { class: 'linha-texto' }, i.titulo),
            ),
          ),
        ),
    alarme
      ? h(
          'p',
          { class: 'secundario hoje-alarme' },
          `Próximo alarme: ${alarme.hora}, ${rotuloRelativo(alarme.dia, ctx.hoje()).toLowerCase()} - ${alarme.titulo}`,
        )
      : null,
  );
}

// -------------------------------------------------------------------- metas

function desenharMetas(zona: HTMLElement, ctx: Contexto): void {
  const metas = metasDaSemana(loja.web(), ctx.hoje());
  trocar(
    zona,
    metas.length === 0
      ? h('p', { class: 'secundario' }, 'Sem metas para esta semana. ', link('metas', 'Definir metas'))
      : h(
          'ul',
          { class: 'lista' },
          ...metas.map((m) =>
            h(
              'li',
              { class: m.feita ? 'hoje-meta feita' : 'hoje-meta' },
              h(
                'div',
                { class: 'hoje-topo-cartao' },
                h('span', { class: 'linha-texto' }, m.titulo),
                h('span', { class: 'secundario' }, percentual(m.progresso)),
              ),
              h('div', { class: 'barra-progresso' }, comLargura(h('span'), m.progresso)),
            ),
          ),
        ),
  );
}

// ------------------------------------------------------------- fechamento

interface Fechamento {
  elemento: HTMLElement;
  atualizar: (dia: DataIso) => void;
  gravarJa: () => void;
}

function campoFechamento(rotulo: string): { rotulo: HTMLElement; caixa: HTMLTextAreaElement } {
  const caixa = h('textarea', { class: 'entrada', attrs: { rows: 2, placeholder: 'O que foi?' } });
  return { rotulo: h('span', { class: 'campo-rotulo' }, rotulo), caixa };
}

function montarFechamento(ctx: Contexto): Fechamento {
  const selo = h('span', { class: 'hoje-selo' });
  const entregue = campoFechamento('Entreguei');
  const otimizado = campoFechamento('Otimizei');
  let espera: ReturnType<typeof setTimeout> | null = null;
  let pendente = false;
  const gravarJa = (): void => {
    if (espera !== null) clearTimeout(espera);
    espera = null;
    if (!pendente) return;
    pendente = false;
    const dados = { entregue: entregue.caixa.value, otimizado: otimizado.caixa.value };
    loja.mudarWeb((w) => {
      const atual = w.diario[ctx.hoje()];
      return salvarEntrada(
        w,
        ctx.hoje(),
        { texto: atual?.texto ?? '', humor: atual?.humor ?? null, ...dados },
        ctx.agora(),
      );
    });
  };
  const agendar = (): void => {
    pendente = true;
    if (espera !== null) clearTimeout(espera);
    espera = setTimeout(gravarJa, ESPERA_FECHAMENTO_MS);
  };
  entregue.caixa.addEventListener('input', agendar);
  otimizado.caixa.addEventListener('input', agendar);
  // Atualiza o selo sempre; só mexe no texto de um campo que não está com foco nem com gravação pendente.
  const atualizar = (dia: DataIso): void => {
    const f = fechamentoDoDia(loja.web(), dia);
    trocar(selo, f.completo ? chip('Dia completo', 'ok') : null);
    if (pendente) return;
    for (const [campo, valor] of [
      [entregue.caixa, f.entregue],
      [otimizado.caixa, f.otimizado],
    ] as const) {
      if (document.activeElement !== campo && campo.value !== valor) campo.value = valor;
    }
  };
  const elemento = h(
    'div',
    { class: 'hoje-fechamento' },
    h('label', { class: 'campo' }, entregue.rotulo, entregue.caixa),
    h('label', { class: 'campo' }, otimizado.rotulo, otimizado.caixa),
    h('div', { class: 'hoje-rodape' }, selo, link('diario', 'Abrir diário')),
  );
  return { elemento, atualizar, gravarJa };
}

// -------------------------------------------------------------------- tela

export const montar: MontarTela = (raiz, ctx) => {
  const topo = h('header', { class: 'hoje-topo' });
  const faixa = h('div', { class: 'hoje-faixa' });
  const agora = h('div');
  const tarefas = h('div');
  const habitos = h('div');
  const agenda = h('div');
  const metas = h('div');
  const ideias = h('div');
  const problemas = h('div');
  const fechamento = montarFechamento(ctx);

  const redesenhar = (): void => {
    desenharTopo(topo, ctx);
    desenharFaixa(faixa, ctx);
    desenharAgora(agora, ctx);
    desenharTarefas(tarefas, ctx);
    desenharHabitos(habitos, ctx);
    desenharAgenda(agenda, ctx);
    desenharMetas(metas, ctx);
    desenharCaixa(ideias, ctx, LISTA_IDEIAS);
    desenharCaixa(problemas, ctx, LISTA_PROBLEMAS);
    fechamento.atualizar(ctx.hoje());
  };

  trocar(
    raiz,
    topo,
    barraDeCaptura(ctx),
    faixa,
    h(
      'div',
      { class: 'hoje-grade' },
      h(
        'div',
        { class: 'hoje-coluna' },
        cartao('Agora', agora),
        cartao('Tarefas de hoje', tarefas, adicionarRapido(ctx), link('tarefas', 'Ver todas')),
        cartao('Hábitos de hoje', habitos),
      ),
      h(
        'div',
        { class: 'hoje-coluna' },
        cartao('Ideias', ideias),
        cartao('Problemas', problemas),
        cartao('Agenda de hoje', agenda),
        cartao('Metas da semana', metas, link('metas', 'Ver metas')),
        cartao('Fechamento do dia', fechamento.elemento),
      ),
    ),
  );

  redesenhar();
  const desassinar = loja.assinar(redesenhar);
  const relogio = setInterval(redesenhar, REDESENHO_MS);
  return () => {
    clearInterval(relogio);
    desassinar();
    fechamento.gravarJa();
  };
};
