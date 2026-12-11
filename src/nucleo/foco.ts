// Timer de foco: estado puro (o instante atual chega por parâmetro) e contas das sessões
// concluídas. Quem mexe no relógio e no armazenamento é o serviço de alarmes.

import type { DataIso } from './datas.ts';
import { diasDaSemanaDe } from './datas.ts';
import type { EstadoWeb, SessaoFoco } from './web.ts';

const MS_MINUTO = 60_000;

export interface Predefinicao {
  id: string;
  rotulo: string;
  foco: number; // minutos de foco
  pausa: number; // minutos de pausa depois do foco
}

export const PREDEFINICOES: readonly Predefinicao[] = [
  { id: '25-5', rotulo: '25 / 5', foco: 25, pausa: 5 },
  { id: '50-10', rotulo: '50 / 10', foco: 50, pausa: 10 },
  { id: '90-15', rotulo: '90 / 15', foco: 90, pausa: 15 },
];

export type EstadoTimer = 'ocioso' | 'rodando' | 'pausado';
export type TipoTimer = 'foco' | 'pausa';

export interface TimerFoco {
  estado: EstadoTimer;
  tipo: TipoTimer;
  minutos: number; // duração do trecho atual
  focoMin: number; // duração do foco escolhido (volta para ela ao zerar)
  pausaMin: number;
  rotulo: string;
  iniciadoEm: number; // instante em que começou ou retomou (só vale rodando)
  decorridoMs: number; // tempo já corrido antes da última pausa
}

export function timerOcioso(foco: number, pausa: number): TimerFoco {
  return {
    estado: 'ocioso',
    tipo: 'foco',
    minutos: foco,
    focoMin: foco,
    pausaMin: pausa,
    rotulo: '',
    iniciadoEm: 0,
    decorridoMs: 0,
  };
}

export const timerInicial = (): TimerFoco => timerOcioso(25, 5);

export interface OpcoesInicio {
  minutos: number;
  rotulo: string;
  agora: number;
  pausaMin?: number;
  tipo?: TipoTimer;
}

// Começa um trecho do zero. Duração fora de 1 a 1440 minutos vira o limite mais próximo.
export function iniciarTimer(opcoes: OpcoesInicio): TimerFoco {
  const minutos = Math.min(1440, Math.max(1, Math.round(opcoes.minutos)));
  const tipo = opcoes.tipo ?? 'foco';
  return {
    estado: 'rodando',
    tipo,
    minutos,
    focoMin: minutos,
    pausaMin: opcoes.pausaMin ?? 5,
    rotulo: opcoes.rotulo.trim(),
    iniciadoEm: opcoes.agora,
    decorridoMs: 0,
  };
}

// Começa do zero o trecho em que o timer está parado (foco ou pausa), guardando o resto.
export const comecarTimer = (timer: TimerFoco, rotulo: string, agora: number): TimerFoco => ({
  ...timer,
  estado: 'rodando',
  rotulo: timer.tipo === 'foco' ? rotulo.trim() : timer.rotulo,
  iniciadoEm: agora,
  decorridoMs: 0,
});

export function decorridoMs(timer: TimerFoco, agora: number): number {
  const corrido = timer.estado === 'rodando' ? Math.max(0, agora - timer.iniciadoEm) : 0;
  return timer.decorridoMs + corrido;
}

export const restanteMs = (timer: TimerFoco, agora: number): number =>
  Math.max(0, timer.minutos * MS_MINUTO - decorridoMs(timer, agora));

export const terminou = (timer: TimerFoco, agora: number): boolean =>
  timer.estado === 'rodando' && restanteMs(timer, agora) === 0;

export function pausarTimer(timer: TimerFoco, agora: number): TimerFoco {
  if (timer.estado !== 'rodando') return timer;
  return { ...timer, estado: 'pausado', decorridoMs: decorridoMs(timer, agora), iniciadoEm: 0 };
}

export function retomarTimer(timer: TimerFoco, agora: number): TimerFoco {
  if (timer.estado !== 'pausado') return timer;
  return { ...timer, estado: 'rodando', iniciadoEm: agora };
}

// Volta ao foco parado, com a duração do foco escolhido.
export function zerarTimer(timer: TimerFoco): TimerFoco {
  return { ...timerOcioso(timer.focoMin, timer.pausaMin), rotulo: timer.rotulo };
}

// Escolhe uma predefinição (zera o que estava correndo).
export const escolherPredefinicao = (timer: TimerFoco, predefinicao: Predefinicao): TimerFoco => ({
  ...timerOcioso(predefinicao.foco, predefinicao.pausa),
  rotulo: timer.rotulo,
});

// Fim de um trecho: depois do foco vem a pausa (parada, esperando o início); depois da
// pausa, volta ao foco parado.
export function concluirTimer(timer: TimerFoco): TimerFoco {
  if (timer.tipo === 'pausa') return zerarTimer(timer);
  return { ...timer, estado: 'ocioso', tipo: 'pausa', minutos: timer.pausaMin, iniciadoEm: 0, decorridoMs: 0 };
}

export interface RegistroSessao {
  id: string;
  timer: TimerFoco;
  agora: number; // instante do fim
}

// Guarda a sessão de foco concluída. Pausa não conta; mesmo id não entra duas vezes.
export function registrarSessao(web: EstadoWeb, registro: RegistroSessao): EstadoWeb {
  const { id, timer, agora } = registro;
  if (timer.tipo !== 'foco' || web.sessoesFoco.some((s) => s.id === id)) return web;
  const sessao: SessaoFoco = {
    id,
    inicio: agora - timer.minutos * MS_MINUTO,
    minutos: timer.minutos,
    rotulo: timer.rotulo,
  };
  return { ...web, sessoesFoco: [...web.sessoesFoco, sessao] };
}

// diaDe converte um instante (ms) no dia local; o núcleo não conhece fuso.
export type DiaDe = (ms: number) => DataIso;

export const sessoesDoDia = (sessoes: readonly SessaoFoco[], dia: DataIso, diaDe: DiaDe): SessaoFoco[] =>
  sessoes.filter((s) => diaDe(s.inicio) === dia).sort((a, b) => a.inicio - b.inicio);

const somaMinutos = (sessoes: readonly SessaoFoco[]): number => sessoes.reduce((total, s) => total + s.minutos, 0);

export const minutosFocadosNoDia = (sessoes: readonly SessaoFoco[], dia: DataIso, diaDe: DiaDe): number =>
  somaMinutos(sessoesDoDia(sessoes, dia, diaDe));

// Semana de segunda a domingo que contém "hoje".
export function minutosFocadosNaSemana(sessoes: readonly SessaoFoco[], hoje: DataIso, diaDe: DiaDe): number {
  const semana = new Set(diasDaSemanaDe(hoje));
  return somaMinutos(sessoes.filter((s) => semana.has(diaDe(s.inicio))));
}

const doisDigitos = (n: number): string => String(n).padStart(2, '0');

// Relógio do timer: "05:00" ou "1:30:00" (arredonda os segundos para cima).
export function formatarRelogio(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const horas = Math.floor(total / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const segundos = total % 60;
  return horas > 0
    ? `${String(horas)}:${doisDigitos(minutos)}:${doisDigitos(segundos)}`
    : `${doisDigitos(minutos)}:${doisDigitos(segundos)}`;
}

// "45 min", "1 h", "1 h 30 min".
export function formatarMinutos(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = Math.round(minutos % 60);
  if (h === 0) return `${String(m)} min`;
  return m === 0 ? `${String(h)} h` : `${String(h)} h ${String(m)} min`;
}
