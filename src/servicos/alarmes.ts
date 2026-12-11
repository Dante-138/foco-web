// Alarmes e timer de foco do site. Rodam com o site aberto, fora das telas:
//
// - a cada 20 s confere os alarmes e os avisos de evento devidos desde a última conferência;
// - guarda o timer de foco ativo (a tela só mostra e comanda), então o fim do foco é
//   avisado mesmo com a pessoa em outra tela;
// - cada disparo vira notificação do navegador (se permitida), bipe curto e aviso na tela.
//
// O navegador não toca nada com o site fechado: o celular toca pelo app.

import { disparosDevidos, ligarAlarme, type Disparo, type Instante } from '../nucleo/alarmes.ts';
import { paraIso } from '../nucleo/datas.ts';
import {
  comecarTimer,
  concluirTimer,
  escolherPredefinicao,
  pausarTimer,
  registrarSessao,
  retomarTimer,
  terminou,
  timerInicial,
  zerarTimer,
  type Predefinicao,
  type TimerFoco,
} from '../nucleo/foco.ts';
import { loja } from '../dados/loja.ts';
import type { Contexto } from '../telas/tipos.ts';
import { aviso } from '../ui/componentes.ts';

const INTERVALO_ALARMES_MS = 20_000;
const INTERVALO_TIMER_MS = 1000;
// Se o navegador ficou suspenso mais que isto, os disparos antigos são descartados.
const LACUNA_MAXIMA_MS = 10 * 60_000;
const CHAVE_TIMER = 'foco-web:timer';

// ------------------------------------------------------------ hora local

export function diaLocalDe(ms: number): string {
  const d = new Date(ms);
  return paraIso(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function instanteLocal(ms: number): Instante {
  const d = new Date(ms);
  return { dia: diaLocalDe(ms), minutos: d.getHours() * 60 + d.getMinutes() };
}

// ---------------------------------------------------------------- avisos

export type PermissaoNotificacao = NotificationPermission | 'indisponivel';

export const permissaoNotificacao = (): PermissaoNotificacao =>
  typeof Notification === 'undefined' ? 'indisponivel' : Notification.permission;

export async function pedirPermissaoNotificacao(): Promise<PermissaoNotificacao> {
  if (typeof Notification === 'undefined') return 'indisponivel';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

let audio: AudioContext | null = null;

function contextoAudio(): AudioContext | null {
  try {
    audio ??= new AudioContext();
    return audio;
  } catch {
    return null;
  }
}

// O navegador só libera o som depois de um gesto da pessoa: o primeiro clique ou tecla
// já prepara o áudio para quando um alarme tocar.
function prepararAudioNoGesto(): void {
  const liberar = (): void => {
    void contextoAudio()
      ?.resume()
      .catch(() => undefined);
  };
  document.addEventListener('pointerdown', liberar, { once: true });
  document.addEventListener('keydown', liberar, { once: true });
}

// Três bipes curtos, sem arquivo de som. Falha em silêncio (sem gesto, sem áudio).
export function tocarBipe(): void {
  try {
    const ac = contextoAudio();
    if (!ac || ac.state === 'closed') return;
    void ac.resume().catch(() => undefined);
    for (let i = 0; i < 3; i++) {
      const inicio = ac.currentTime + i * 0.3;
      const osc = ac.createOscillator();
      const ganho = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      ganho.gain.setValueAtTime(0.0001, inicio);
      ganho.gain.exponentialRampToValueAtTime(0.25, inicio + 0.02);
      ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.2);
      osc.connect(ganho).connect(ac.destination);
      osc.start(inicio);
      osc.stop(inicio + 0.22);
    }
  } catch {
    // Sem som: o aviso na tela e a notificação continuam valendo.
  }
}

function anunciar(titulo: string, texto: string, tag: string): void {
  if (permissaoNotificacao() === 'granted') {
    try {
      new Notification(titulo, { body: texto, tag });
    } catch {
      // Alguns navegadores móveis só aceitam notificação pelo service worker.
    }
  }
  tocarBipe();
  aviso(`${titulo}: ${texto}`);
}

// ----------------------------------------------------------------- timer

function timerGuardado(): TimerFoco {
  try {
    const bruto: unknown = JSON.parse(localStorage.getItem(CHAVE_TIMER) ?? 'null');
    if (bruto === null || typeof bruto !== 'object') return timerInicial();
    const t = bruto as Record<string, unknown>;
    const numeros = [t['minutos'], t['focoMin'], t['pausaMin'], t['iniciadoEm'], t['decorridoMs']];
    const valido =
      numeros.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) &&
      typeof t['rotulo'] === 'string' &&
      (t['estado'] === 'ocioso' || t['estado'] === 'rodando' || t['estado'] === 'pausado') &&
      (t['tipo'] === 'foco' || t['tipo'] === 'pausa');
    return valido ? (bruto as TimerFoco) : timerInicial();
  } catch {
    return timerInicial();
  }
}

let timer: TimerFoco = timerGuardado();
const ouvintesTimer = new Set<() => void>();
let ctxServico: Contexto | null = null;

const agoraMs = (): number => (ctxServico ? ctxServico.agora() : Date.now());

function definirTimer(novo: TimerFoco): void {
  if (novo === timer) return;
  timer = novo;
  try {
    localStorage.setItem(CHAVE_TIMER, JSON.stringify(novo));
  } catch {
    // Sem armazenamento: o timer só não sobrevive a recarregar a página.
  }
  for (const ouvinte of ouvintesTimer) ouvinte();
}

export const timerAtivo = (): TimerFoco => timer;

export function assinarTimer(ouvinte: () => void): () => void {
  ouvintesTimer.add(ouvinte);
  return () => {
    ouvintesTimer.delete(ouvinte);
  };
}

export const comecarFoco = (rotulo: string): void => {
  definirTimer(comecarTimer(timer, rotulo, agoraMs()));
};
export const pausarFoco = (): void => {
  definirTimer(pausarTimer(timer, agoraMs()));
};
export const retomarFoco = (): void => {
  definirTimer(retomarTimer(timer, agoraMs()));
};
export const zerarFoco = (): void => {
  definirTimer(zerarTimer(timer));
};
export const escolherFoco = (predefinicao: Predefinicao): void => {
  definirTimer(escolherPredefinicao(timer, predefinicao));
};

function conferirTimer(): void {
  const agora = agoraMs();
  if (!terminou(timer, agora)) return;
  const concluido = timer;
  if (concluido.tipo === 'foco') {
    // O fim real foi quando o tempo acabou, não quando a conferência pegou (aba suspensa).
    const fimReal = concluido.iniciadoEm + concluido.minutos * 60_000 - concluido.decorridoMs;
    const id = ctxServico ? ctxServico.gerarId() : `foco-${String(agora)}`;
    loja.mudarWeb((web) => registrarSessao(web, { id, timer: concluido, agora: Math.min(fimReal, agora) }));
    anunciar(
      'Foco concluído',
      `${String(concluido.minutos)} min. Hora da pausa de ${String(concluido.pausaMin)} min.`,
      'foco',
    );
  } else {
    anunciar('Pausa terminou', 'Pronto para o próximo foco.', 'foco');
  }
  definirTimer(concluirTimer(concluido));
}

// --------------------------------------------------------------- alarmes

const tocados = new Set<string>();
let ultimaConferencia = 0;

function tocar(disparo: Disparo): void {
  if (tocados.has(disparo.id)) return;
  tocados.add(disparo.id);
  if (tocados.size > 200) tocados.delete(tocados.values().next().value ?? '');
  anunciar(disparo.titulo, disparo.texto, disparo.id);
  if (disparo.unico) loja.mudarWeb((web) => ligarAlarme(web, disparo.origemId, false));
}

function conferirAlarmes(): void {
  const agora = agoraMs();
  const desde = agora - ultimaConferencia > LACUNA_MAXIMA_MS ? agora - 60_000 : ultimaConferencia;
  ultimaConferencia = agora;
  for (const disparo of disparosDevidos(loja.web(), instanteLocal(desde), instanteLocal(agora))) tocar(disparo);
}

let iniciado = false;

export function iniciarAlarmes(ctx: Contexto): void {
  if (iniciado) return;
  iniciado = true;
  ctxServico = ctx;
  ultimaConferencia = ctx.agora();
  prepararAudioNoGesto();
  setInterval(conferirAlarmes, INTERVALO_ALARMES_MS);
  setInterval(conferirTimer, INTERVALO_TIMER_MS);
  conferirTimer();
}
