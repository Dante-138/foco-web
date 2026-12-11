// Tela Foco e alarmes: timer de foco (anel, predefinições, sessões do dia e da semana) e
// lista de alarmes do site. O timer e a conferência dos alarmes vivem em
// src/servicos/alarmes.ts, que continua valendo quando a pessoa sai desta tela.

import {
  criarAlarme,
  editarAlarme,
  excluirAlarme,
  ligarAlarme,
  proximoAlarme,
  type DadosAlarme,
} from '../nucleo/alarmes.ts';
import { DIAS_CURTOS, ehDataIso, ehHora, rotuloRelativo } from '../nucleo/datas.ts';
import {
  PREDEFINICOES,
  formatarMinutos,
  formatarRelogio,
  minutosFocadosNaSemana,
  minutosFocadosNoDia,
  restanteMs,
  sessoesDoDia,
  type TimerFoco,
} from '../nucleo/foco.ts';
import type { Alarme } from '../nucleo/web.ts';
import { loja } from '../dados/loja.ts';
import {
  assinarTimer,
  comecarFoco,
  diaLocalDe,
  escolherFoco,
  instanteLocal,
  pausarFoco,
  pedirPermissaoNotificacao,
  permissaoNotificacao,
  retomarFoco,
  timerAtivo,
  zerarFoco,
} from '../servicos/alarmes.ts';
import {
  abrirFolha,
  botao,
  botaoIcone,
  cabecalhoTela,
  campo,
  cartao,
  chip,
  confirmar,
  entrada,
  marcador,
  segmentos,
  vazio,
} from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import type { Contexto, MontarTela } from './tipos.ts';
import './foco.css';

const NS = 'http://www.w3.org/2000/svg';
const RAIO = 108;
const CIRCUNFERENCIA = 2 * Math.PI * RAIO;
// Dias na ordem da tela (segunda primeiro) com o número do dia da semana (0 = domingo).
const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0] as const;
const DIAS_UTEIS = [1, 2, 3, 4, 5];

// ------------------------------------------------------------------ anel

interface Anel {
  no: HTMLElement;
  atualizar: (fracao: number, classe: string) => void;
}

function criarAnel(relogio: HTMLElement, estado: HTMLElement): Anel {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 240 240');
  svg.setAttribute('aria-hidden', 'true');
  const trilha = document.createElementNS(NS, 'circle');
  const progresso = document.createElementNS(NS, 'circle');
  for (const [circulo, classe] of [
    [trilha, 'foco-anel-trilha'],
    [progresso, 'foco-anel-progresso'],
  ] as const) {
    circulo.setAttribute('class', classe);
    circulo.setAttribute('cx', '120');
    circulo.setAttribute('cy', '120');
    circulo.setAttribute('r', String(RAIO));
  }
  progresso.setAttribute('stroke-dasharray', String(CIRCUNFERENCIA));
  svg.append(trilha, progresso);
  const no = h('div', { class: 'foco-anel' }, svg, h('div', { class: 'foco-centro' }, relogio, estado));
  return {
    no,
    atualizar(fracao, classe) {
      progresso.setAttribute('stroke-dashoffset', String(CIRCUNFERENCIA * (1 - Math.min(1, Math.max(0, fracao)))));
      no.className = `foco-anel ${classe}`.trim();
    },
  };
}

// ----------------------------------------------------------------- timer

const nomeEstado = (t: TimerFoco): string => {
  const base = t.tipo === 'foco' ? 'Foco' : 'Pausa';
  if (t.estado === 'pausado') return `${base} pausado`;
  return t.estado === 'rodando' ? base : `${base} pronto`;
};

function cartaoTimer(ctx: Contexto): { no: HTMLElement; tick: () => void; limpar: () => void } {
  const relogio = h('div', { class: 'foco-relogio', attrs: { role: 'timer' } });
  const estado = h('div', { class: 'foco-estado' });
  const anel = criarAnel(relogio, estado);
  const topo = h('div', { class: 'foco-topo' });
  const botoes = h('div', { class: 'foco-botoes' });
  const rotulo = entrada(timerAtivo().rotulo, { placeholder: 'No que você vai focar?' });
  rotulo.classList.add('foco-rotulo');
  rotulo.maxLength = 80;
  rotulo.setAttribute('aria-label', 'Rótulo do foco');

  const tick = (): void => {
    const t = timerAtivo();
    const restante = restanteMs(t, ctx.agora());
    relogio.textContent = formatarRelogio(restante);
    estado.textContent = nomeEstado(t);
    anel.atualizar(restante / (t.minutos * 60_000), t.estado === 'pausado' ? 'pausado' : t.tipo);
  };
  const desenhar = (): void => {
    const t = timerAtivo();
    desenharTopo(topo, t);
    desenharBotoes(botoes, t, rotulo);
    rotulo.disabled = t.estado !== 'ocioso' || t.tipo === 'pausa';
    if (t.estado === 'ocioso' && t.tipo === 'foco' && document.activeElement !== rotulo) rotulo.value = t.rotulo;
    tick();
  };
  desenhar();
  const sair = assinarTimer(desenhar);
  return {
    no: cartao(null, h('div', { class: 'foco-timer' }, topo, anel.no, rotulo, botoes)),
    tick,
    limpar: sair,
  };
}

function desenharTopo(topo: HTMLElement, t: TimerFoco): void {
  if (t.estado !== 'ocioso' || t.tipo === 'pausa') {
    trocar(
      topo,
      chip(
        t.tipo === 'foco' ? `Foco de ${formatarMinutos(t.minutos)}` : `Pausa de ${formatarMinutos(t.minutos)}`,
        t.tipo === 'foco' ? 'acento' : 'ok',
      ),
    );
    return;
  }
  const atual = PREDEFINICOES.find((p) => p.foco === t.focoMin && p.pausa === t.pausaMin)?.id ?? '';
  trocar(
    topo,
    segmentos(
      PREDEFINICOES.map((p) => ({ valor: p.id, rotulo: p.rotulo })),
      atual,
      (id) => {
        const escolhida = PREDEFINICOES.find((p) => p.id === id);
        if (escolhida) escolherFoco(escolhida);
      },
    ),
  );
}

function desenharBotoes(botoes: HTMLElement, t: TimerFoco, rotulo: HTMLInputElement): void {
  const zerar = botao('Zerar', zerarFoco, { variante: 'fantasma' });
  if (t.estado === 'rodando') trocar(botoes, botao('Pausar', pausarFoco, { variante: 'secundario' }), zerar);
  else if (t.estado === 'pausado') trocar(botoes, botao('Retomar', retomarFoco, { variante: 'primario' }), zerar);
  else {
    const iniciar = botao(
      t.tipo === 'foco' ? 'Iniciar foco' : 'Iniciar pausa',
      () => {
        comecarFoco(rotulo.value);
      },
      { variante: 'primario' },
    );
    trocar(botoes, iniciar, t.tipo === 'pausa' ? zerar : null);
  }
}

// ---------------------------------------------------------------- sessões

function cartaoSessoes(ctx: Contexto): { no: HTMLElement; desenhar: () => void } {
  const corpo = h('div', { class: 'foco-resumo' });
  const lista = h('ul', { class: 'lista foco-sessoes' });
  const desenhar = (): void => {
    const sessoes = loja.web().sessoesFoco;
    const hoje = ctx.hoje();
    const doDia = sessoesDoDia(sessoes, hoje, diaLocalDe);
    trocar(
      corpo,
      h(
        'div',
        { class: 'foco-resumo-item' },
        h('span', { class: 'secundario' }, 'Hoje'),
        h('span', { class: 'numero-grande' }, formatarMinutos(minutosFocadosNoDia(sessoes, hoje, diaLocalDe))),
        h('span', { class: 'secundario' }, doDia.length === 1 ? '1 sessão' : `${String(doDia.length)} sessões`),
      ),
      h(
        'div',
        { class: 'foco-resumo-item' },
        h('span', { class: 'secundario' }, 'Na semana'),
        h('span', { class: 'numero-grande' }, formatarMinutos(minutosFocadosNaSemana(sessoes, hoje, diaLocalDe))),
        h('span', { class: 'secundario' }, 'segunda a domingo'),
      ),
    );
    trocar(
      lista,
      doDia
        .slice()
        .reverse()
        .slice(0, 8)
        .map((s) => linhaSessao(s.inicio, s.minutos, s.rotulo)),
    );
  };
  return { no: cartao('Sessões', corpo, lista), desenhar };
}

function linhaSessao(inicio: number, minutos: number, rotulo: string): HTMLElement {
  const d = new Date(inicio);
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return h(
    'li',
    { class: 'linha' },
    h('span', { class: 'secundario' }, hora),
    h('span', { class: 'linha-texto' }, rotulo || 'Foco'),
    chip(formatarMinutos(minutos)),
  );
}

// ---------------------------------------------------------------- alarmes

function descreverRepeticao(alarme: Alarme, hoje: string): string {
  if (alarme.dias.length === 7) return 'Todos os dias';
  if (alarme.dias.join() === DIAS_UTEIS.join()) return 'Dias úteis';
  if (alarme.dias.length > 0) return alarme.dias.map((d) => DIAS_CURTOS[d] ?? '').join(', ');
  return alarme.data === null ? 'Sem data' : rotuloRelativo(alarme.data, hoje);
}

function linhaAlarme(ctx: Contexto, alarme: Alarme): HTMLElement {
  const mudarLigado = (ligado: boolean): void => {
    loja.mudarWeb((w) => ligarAlarme(w, alarme.id, ligado));
  };
  return h(
    'li',
    { class: alarme.ligado ? 'linha foco-alarme' : 'linha foco-alarme desligado' },
    h('span', { class: 'foco-hora' }, alarme.hora),
    h(
      'div',
      { class: 'foco-alarme-info' },
      h('span', { class: 'foco-alarme-rotulo' }, alarme.rotulo),
      chip(descreverRepeticao(alarme, ctx.hoje()), alarme.ligado ? 'acento' : 'neutro'),
    ),
    marcador(alarme.ligado, `Alarme ${alarme.rotulo} ligado`, mudarLigado),
    botao(
      'Editar',
      () => {
        abrirFormulario(ctx, alarme);
      },
      { variante: 'fantasma' },
    ),
    botaoIcone('lixo', `Excluir alarme ${alarme.rotulo}`, () => {
      confirmar(`Excluir o alarme "${alarme.rotulo}"?`, 'Excluir', () => {
        loja.mudarWeb((w) => excluirAlarme(w, alarme.id));
      });
    }),
  );
}

function textoProximo(ctx: Contexto): string {
  const proximo = proximoAlarme(loja.web(), instanteLocal(ctx.agora()));
  if (!proximo) return 'Nenhum alarme nos próximos 7 dias.';
  return `Próximo: ${proximo.titulo}, ${rotuloRelativo(proximo.dia, ctx.hoje()).toLowerCase()} às ${proximo.hora}.`;
}

function blocoPermissao(): HTMLElement {
  const bloco = h('div', { class: 'foco-permissao' });
  const desenhar = (): void => {
    const permissao = permissaoNotificacao();
    if (permissao === 'granted') trocar(bloco, chip('Notificações ligadas', 'ok'));
    else if (permissao === 'indisponivel')
      trocar(bloco, 'Este navegador não tem notificações. O aviso aparece só na tela.');
    else if (permissao === 'denied')
      trocar(bloco, 'Notificações bloqueadas. Libere nas configurações do site no navegador.');
    else
      trocar(
        bloco,
        botao(
          'Permitir notificações',
          () => {
            void pedirPermissaoNotificacao().then(desenhar);
          },
          { variante: 'secundario' },
        ),
        'Para o aviso aparecer mesmo com outra aba à frente.',
      );
  };
  desenhar();
  return bloco;
}

function cartaoAlarmes(ctx: Contexto): { no: HTMLElement; desenhar: () => void; proximo: () => void } {
  const proximo = h('p', { class: 'foco-proximo' });
  const lista = h('ul', { class: 'lista' });
  const desenhar = (): void => {
    const alarmes = loja
      .web()
      .alarmes.slice()
      .sort((a, b) => a.hora.localeCompare(b.hora));
    trocar(
      lista,
      alarmes.length > 0
        ? alarmes.map((a) => linhaAlarme(ctx, a))
        : [h('li', { class: 'foco-vazio' }, vazio('Nenhum alarme ainda. Crie o primeiro.'))],
    );
    proximo.textContent = textoProximo(ctx);
  };
  const no = cartao(
    null,
    h(
      'div',
      { class: 'foco-alarmes-topo' },
      h('h2', { class: 'cartao-titulo' }, 'Alarmes'),
      botao(
        'Novo alarme',
        () => {
          abrirFormulario(ctx, null);
        },
        { variante: 'primario', icone: 'mais' },
      ),
    ),
    blocoPermissao(),
    proximo,
    lista,
    h(
      'p',
      { class: 'foco-nota' },
      'O alarme do site só toca com o site aberto. O celular toca pelo app Foco, mesmo fechado.',
    ),
  );
  return {
    no,
    desenhar,
    proximo: () => {
      proximo.textContent = textoProximo(ctx);
    },
  };
}

// ------------------------------------------------------------ formulário

interface Rascunho {
  rotulo: string;
  hora: string;
  modo: 'semana' | 'data';
  dias: Set<number>;
  data: string;
}

function rascunhoDe(ctx: Contexto, alarme: Alarme | null): Rascunho {
  if (!alarme) return { rotulo: '', hora: '07:00', modo: 'semana', dias: new Set(DIAS_UTEIS), data: ctx.hoje() };
  return {
    rotulo: alarme.rotulo,
    hora: alarme.hora,
    modo: alarme.dias.length > 0 ? 'semana' : 'data',
    dias: new Set(alarme.dias),
    data: alarme.data ?? ctx.hoje(),
  };
}

function seletorDias(dias: Set<number>): HTMLElement {
  return h(
    'div',
    { class: 'foco-dias', attrs: { role: 'group', 'aria-label': 'Dias da semana' } },
    ...ORDEM_DIAS.map((dia) => {
      const el = h(
        'button',
        { class: 'foco-dia', attrs: { type: 'button', 'aria-pressed': dias.has(dia) ? 'true' : 'false' } },
        DIAS_CURTOS[dia],
      );
      el.addEventListener('click', () => {
        if (dias.has(dia)) dias.delete(dia);
        else dias.add(dia);
        el.setAttribute('aria-pressed', dias.has(dia) ? 'true' : 'false');
      });
      return el;
    }),
  );
}

function validar(r: Rascunho): string {
  if (!ehHora(r.hora)) return 'Informe a hora do alarme.';
  if (r.modo === 'semana' && r.dias.size === 0) return 'Marque ao menos um dia da semana.';
  if (r.modo === 'data' && !ehDataIso(r.data)) return 'Informe a data do alarme.';
  return '';
}

const dadosDe = (r: Rascunho): DadosAlarme => ({
  rotulo: r.rotulo,
  hora: r.hora,
  dias: r.modo === 'semana' ? [...r.dias] : [],
  data: r.modo === 'data' ? r.data : null,
});

function abrirFormulario(ctx: Contexto, existente: Alarme | null): void {
  abrirFolha(existente ? 'Editar alarme' : 'Novo alarme', (corpo, fechar) => {
    const r = rascunhoDe(ctx, existente);
    const campoRotulo = entrada(r.rotulo, { placeholder: 'Alarme' });
    const campoHora = entrada(r.hora, { tipo: 'time' });
    const campoData = entrada(r.data, { tipo: 'date' });
    const erro = h('p', { class: 'foco-erro', attrs: { role: 'alert' } });
    const repeticao = h('div');
    const desenharRepeticao = (): void => {
      trocar(
        repeticao,
        h(
          'div',
          { class: 'foco-modo' },
          segmentos(
            [
              { valor: 'semana', rotulo: 'Dias da semana' },
              { valor: 'data', rotulo: 'Data única' },
            ],
            r.modo,
            (modo) => {
              r.modo = modo === 'data' ? 'data' : 'semana';
              desenharRepeticao();
            },
          ),
        ),
        r.modo === 'semana' ? seletorDias(r.dias) : campo('Data', campoData),
      );
    };
    desenharRepeticao();
    const salvar = (evento: SubmitEvent): void => {
      evento.preventDefault();
      r.rotulo = campoRotulo.value;
      r.hora = campoHora.value;
      r.data = campoData.value;
      erro.textContent = validar(r);
      if (erro.textContent !== '') return;
      const id = existente?.id ?? ctx.gerarId();
      loja.mudarWeb((w) => (existente ? editarAlarme(w, id, dadosDe(r)) : criarAlarme(w, id, dadosDe(r))));
      fechar();
    };
    trocar(
      corpo,
      h(
        'form',
        { on: { submit: salvar } },
        campo('Rótulo', campoRotulo),
        campo('Hora', campoHora),
        repeticao,
        erro,
        h(
          'div',
          { class: 'linha-acoes' },
          botao('Cancelar', fechar, { variante: 'fantasma' }),
          botao('Salvar', () => undefined, { variante: 'primario', tipo: 'submit' }),
        ),
      ),
    );
  });
}

// ------------------------------------------------------------------ tela

export const montar: MontarTela = (raiz, ctx) => {
  const timer = cartaoTimer(ctx);
  const sessoes = cartaoSessoes(ctx);
  const alarmes = cartaoAlarmes(ctx);
  trocar(
    raiz,
    cabecalhoTela('Foco e alarmes', 'Um bloco de foco de cada vez, e alarmes para não perder a hora.'),
    h('div', { class: 'foco-grade' }, h('div', { class: 'foco-coluna' }, timer.no, sessoes.no), alarmes.no),
  );
  const redesenhar = (): void => {
    sessoes.desenhar();
    alarmes.desenhar();
  };
  redesenhar();
  const sairLoja = loja.assinar(redesenhar);
  let minutoAnterior = instanteLocal(ctx.agora()).minutos;
  const relogio = setInterval(() => {
    timer.tick();
    const minuto = instanteLocal(ctx.agora()).minutos;
    if (minuto !== minutoAnterior) {
      minutoAnterior = minuto;
      alarmes.proximo();
    }
  }, 500);
  return () => {
    clearInterval(relogio);
    sairLoja();
    timer.limpar();
  };
};
