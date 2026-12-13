// Painel geral da tela Hoje: junta os módulos do núcleo em listas e números prontos para
// desenhar. Funções puras: o dia, a hora e o relógio chegam por parâmetro.

import type { EstadoApp, Habito, ItemRotina, Registro, Rotina, Tarefa } from './app-foco.ts';
import { itensDoDia, type ItemAgenda } from './agenda.ts';
import { proximoAlarme, type ProximoAlarme } from './alarmes.ts';
import { diaCompleto } from './diario.ts';
import { horaDeMinutos, type DataIso } from './datas.ts';
import { minutosFocadosNoDia, type DiaDe } from './foco.ts';
import { abertasDaLista, type ListaReservada } from './fluxo.ts';
import { resumoDoDia, sequencias, situacaoDoDia, valeNoDia, habitosVisiveis, type SituacaoDia } from './habitos.ts';
import { metasDoPeriodo, periodoAtual } from './metas.ts';
import { horarioDaRotina, marcasDoDia, progressoDoDia, rotinaDoDia, type Horario, type Progresso } from './rotinas.ts';
import { agruparPorPrazo } from './tarefas.ts';
import type { EstadoWeb, Meta } from './web.ts';

export const LIMITE_TAREFAS_PAINEL = 7;
export const LIMITE_PROXIMOS_ITENS = 3;
export const LIMITE_CAIXA_PAINEL = 6;

const MEIO_DIA = 12 * 60;
const FIM_DA_TARDE = 18 * 60;

// "Bom dia" antes das 12h, "Boa tarde" antes das 18h, "Boa noite" depois.
export function saudacao(minutos: number): string {
  if (minutos < MEIO_DIA) return 'Bom dia';
  return minutos < FIM_DA_TARDE ? 'Boa tarde' : 'Boa noite';
}

// Frase da visão, sem espaços nas pontas; null quando não há.
export function fraseDaVisao(web: EstadoWeb): string | null {
  const frase = web.visao.frase.trim();
  return frase === '' ? null : frase;
}

// ---------------------------------------------------------------- tarefas

export interface TarefasDoDia {
  itens: Tarefa[]; // atrasadas primeiro, depois as de hoje (até o limite)
  total: number; // todas as atrasadas e de hoje, com ou sem limite
  atrasadas: number;
  deHoje: number;
}

export function tarefasDoDia(app: EstadoApp, hoje: DataIso, limite = LIMITE_TAREFAS_PAINEL): TarefasDoDia {
  const todas = agruparPorPrazo(
    app.tarefas.filter((t) => !t.feita),
    hoje,
  )
    .filter((g) => g.chave === 'atrasadas' || g.chave === 'hoje')
    .flatMap((g) => g.tarefas);
  // Todas têm prazo até hoje, então quem não vence hoje está atrasada.
  const deHoje = todas.filter((t) => t.prazo === hoje).length;
  return { itens: todas.slice(0, limite), total: todas.length, atrasadas: todas.length - deHoje, deHoje };
}

// ------------------------------------------------------- ideias e problemas

export interface CaixaDoPainel {
  itens: Tarefa[]; // as mais novas, até o limite
  total: number; // todas as abertas da lista, com ou sem limite
}

export function caixaDoPainel(app: EstadoApp, lista: ListaReservada, limite = LIMITE_CAIXA_PAINEL): CaixaDoPainel {
  const abertas = abertasDaLista(app, lista);
  return { itens: abertas.slice(0, limite), total: abertas.length };
}

// ---------------------------------------------------------------- hábitos

export interface HabitoDoDia {
  habito: Habito;
  valor: Registro | undefined;
  situacao: SituacaoDia;
  emRisco: boolean; // tem sequência e a perde se ficar em branco hoje
}

// Hábitos ativos que pedem algo hoje, na ordem do app.
export function habitosDoDia(app: EstadoApp, hoje: DataIso): HabitoDoDia[] {
  return habitosVisiveis(app, false)
    .filter((habito) => valeNoDia(habito, hoje, app.pausas))
    .map((habito) => {
      const registro = app.registros[habito.id];
      const valor = registro?.[hoje];
      const situacao = situacaoDoDia(habito, registro, hoje, { hoje, pausas: app.pausas });
      const semHoje = Object.fromEntries(Object.entries(registro ?? {}).filter(([dia]) => dia !== hoje));
      const aberto = situacao === 'vazio' || situacao === 'parcial';
      const emRisco = aberto && sequencias(habito, semHoje, hoje, app.pausas).atual > 0;
      return { habito, valor, situacao, emRisco };
    });
}

// ----------------------------------------------------------------- rotina

export interface AgoraDaRotina {
  rotina: Rotina;
  progresso: Progresso;
  horario: Horario;
  proximos: ItemRotina[]; // os próximos itens sem marca, na ordem da rotina
}

// A rotina do dia com o item do horário atual, o próximo e o que falta marcar. null sem rotina hoje.
export function agoraDaRotina(
  app: EstadoApp,
  hoje: DataIso,
  minutos: number,
  limite = LIMITE_PROXIMOS_ITENS,
): AgoraDaRotina | null {
  const rotina = rotinaDoDia(app, hoje);
  if (!rotina) return null;
  const marcadas = marcasDoDia(app, rotina.id, hoje);
  return {
    rotina,
    progresso: progressoDoDia(app, rotina.id, hoje),
    horario: horarioDaRotina(rotina.itens, marcadas, horaDeMinutos(minutos)),
    proximos: rotina.itens.filter((i) => i.tipo === 'item' && !marcadas.includes(i.id)).slice(0, limite),
  };
}

// ----------------------------------------------------------------- faixa

export interface NumerosDoDia {
  tarefas: { total: number; atrasadas: number };
  habitos: { feitos: number; devidos: number };
  rotina: { existe: boolean; percentual: number };
  foco: { minutos: number };
}

export interface FonteDoDia {
  app: EstadoApp;
  web: EstadoWeb;
  hoje: DataIso;
  diaDe: DiaDe; // instante (ms) -> dia local
}

export function numerosDoDia({ app, web, hoje, diaDe }: FonteDoDia): NumerosDoDia {
  const tarefas = tarefasDoDia(app, hoje, 0);
  const rotina = rotinaDoDia(app, hoje);
  return {
    tarefas: { total: tarefas.total, atrasadas: tarefas.atrasadas },
    habitos: resumoDoDia(app, hoje),
    rotina: { existe: rotina !== null, percentual: rotina ? progressoDoDia(app, rotina.id, hoje).percentual : 0 },
    foco: { minutos: minutosFocadosNoDia(web.sessoesFoco, hoje, diaDe) },
  };
}

// ----------------------------------------------------------------- lateral

export interface AgendaDoDia {
  itens: ItemAgenda[];
  alarme: ProximoAlarme | null;
}

export function agendaDoDia(app: EstadoApp, web: EstadoWeb, hoje: DataIso, minutos: number): AgendaDoDia {
  return { itens: itensDoDia(app, web, hoje), alarme: proximoAlarme(web, { dia: hoje, minutos }) };
}

// Metas do horizonte semana no período em curso.
export const metasDaSemana = (web: EstadoWeb, hoje: DataIso): Meta[] =>
  metasDoPeriodo(web, 'semana', periodoAtual('semana', hoje));

export interface Fechamento {
  entregue: string;
  otimizado: string;
  completo: boolean; // os dois campos preenchidos
}

export function fechamentoDoDia(web: EstadoWeb, hoje: DataIso): Fechamento {
  const entrada = web.diario[hoje];
  const entregue = entrada?.entregue ?? '';
  const otimizado = entrada?.otimizado ?? '';
  return { entregue, otimizado, completo: entrada !== undefined && diaCompleto(entrada) };
}
