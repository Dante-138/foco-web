// Alarmes do site: quais disparos são devidos numa janela de tempo e as mudanças na lista
// de alarmes. Lógica pura: a hora local já decomposta chega por parâmetro.

import { ocorrenciasNoIntervalo } from './agenda.ts';
import type { DataIso, Hora } from './datas.ts';
import { diaDaSemana, diferencaDias, ehDataIso, ehHora, horaDeMinutos, minutosDoDia, somarDias } from './datas.ts';
import type { Alarme, EstadoWeb } from './web.ts';

const MIN_DIA = 1440;
// Quantos dias depois do inicial uma janela de verificação varre, no máximo (a janela normal é de segundos).
const MAX_DIAS_JANELA = 8;
// Alarme de evento pode vir de dias antes; olhamos eventos até estes dias depois da janela.
const MAX_DIAS_ANTECEDENCIA = 8;
// Quantos dias à frente procurar o próximo alarme.
const DIAS_PROXIMO = 7;

// Hora local decomposta: o dia e os minutos desde a meia-noite.
export interface Instante {
  dia: DataIso;
  minutos: number;
}

export interface Disparo {
  id: string; // estável: o mesmo alarme no mesmo dia e hora tem sempre o mesmo id
  titulo: string;
  texto: string;
  origem: 'alarme' | 'evento';
  origemId: string;
  unico: boolean; // alarme de data única (desligar depois de tocar)
}

export interface Agendado {
  dia: DataIso;
  hora: Hora;
  disparo: Disparo;
  abs: number; // minutos desde a meia-noite do dia inicial da janela
}

const absoluto = (base: DataIso, instante: Instante): number =>
  diferencaDias(base, instante.dia) * MIN_DIA + instante.minutos;

function doAlarme(alarme: Alarme, dia: DataIso): Disparo {
  return {
    id: `alarme:${alarme.id}:${dia}:${alarme.hora}`,
    titulo: alarme.rotulo,
    texto: `Alarme das ${alarme.hora}`,
    origem: 'alarme',
    origemId: alarme.id,
    unico: alarme.dias.length === 0,
  };
}

const alarmeToca = (alarme: Alarme, dia: DataIso): boolean =>
  alarme.ligado && (alarme.dias.length > 0 ? alarme.dias.includes(diaDaSemana(dia)) : alarme.data === dia);

interface Janela {
  base: DataIso;
  inicio: number; // exclusivo
  fim: number; // inclusivo
  dias: number;
}

const naJanela = (janela: Janela, abs: number): boolean => abs > janela.inicio && abs <= janela.fim;

function agendadosDosAlarmes(alarmes: readonly Alarme[], janela: Janela): Agendado[] {
  const saida: Agendado[] = [];
  for (let n = 0; n <= janela.dias; n++) {
    const dia = somarDias(janela.base, n);
    for (const alarme of alarmes) {
      const abs = n * MIN_DIA + minutosDoDia(alarme.hora);
      if (alarmeToca(alarme, dia) && naJanela(janela, abs)) {
        saida.push({ dia, hora: alarme.hora, disparo: doAlarme(alarme, dia), abs });
      }
    }
  }
  return saida;
}

function agendadosDosEventos(web: EstadoWeb, janela: Janela, ate: DataIso): Agendado[] {
  const ocorrencias = ocorrenciasNoIntervalo(web.eventos, janela.base, somarDias(ate, MAX_DIAS_ANTECEDENCIA));
  const saida: Agendado[] = [];
  for (const { evento, data } of ocorrencias) {
    const { inicio, alarmeMin: antes } = evento;
    if (inicio === null || antes === null) continue; // sem hora ou sem alarme: não alarma
    const abs = diferencaDias(janela.base, data) * MIN_DIA + minutosDoDia(inicio) - antes;
    if (!naJanela(janela, abs)) continue;
    saida.push({
      dia: somarDias(janela.base, Math.floor(abs / MIN_DIA)),
      hora: horaDeMinutos(abs),
      abs,
      disparo: {
        id: `evento:${evento.id}:${data}`,
        titulo: evento.titulo,
        texto: antes === 0 ? `Começa às ${inicio}` : `Começa às ${inicio} (em ${String(antes)} min)`,
        origem: 'evento',
        origemId: evento.id,
        unico: false,
      },
    });
  }
  return saida;
}

// Tudo o que dispara na janela (de, ate]: o instante "de" não entra, o "ate" entra, assim
// janelas seguidas não repetem nem perdem disparos. Em ordem de horário.
export function agendadosNaJanela(web: EstadoWeb, de: Instante, ate: Instante): Agendado[] {
  const fim = absoluto(de.dia, ate);
  if (fim <= de.minutos) return [];
  const janela: Janela = {
    base: de.dia,
    inicio: de.minutos,
    fim,
    dias: Math.min(diferencaDias(de.dia, ate.dia), MAX_DIAS_JANELA),
  };
  return [...agendadosDosAlarmes(web.alarmes, janela), ...agendadosDosEventos(web, janela, ate.dia)].sort(
    (a, b) => a.abs - b.abs,
  );
}

export const disparosDevidos = (web: EstadoWeb, de: Instante, ate: Instante): Disparo[] =>
  agendadosNaJanela(web, de, ate).map((a) => a.disparo);

export interface ProximoAlarme {
  dia: DataIso;
  hora: Hora;
  titulo: string;
  origem: 'alarme' | 'evento';
}

// O primeiro alarme (ou aviso de evento) depois de "agora", nos próximos 7 dias.
export function proximoAlarme(web: EstadoWeb, agora: Instante): ProximoAlarme | null {
  const limite: Instante = { dia: somarDias(agora.dia, DIAS_PROXIMO), minutos: agora.minutos };
  const primeiro = agendadosNaJanela(web, agora, limite)[0];
  if (!primeiro) return null;
  return {
    dia: primeiro.dia,
    hora: primeiro.hora,
    titulo: primeiro.disparo.titulo,
    origem: primeiro.disparo.origem,
  };
}

// ---------------------------------------------------------------- mudanças

export interface DadosAlarme {
  rotulo: string;
  hora: Hora;
  dias: number[];
  data: DataIso | null;
}

const diasValidos = (dias: readonly number[]): number[] =>
  [...new Set(dias.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);

const comAlarmes = (web: EstadoWeb, alarmes: Alarme[]): EstadoWeb => ({ ...web, alarmes });

// Hora inválida não cria nada (devolve o mesmo estado).
export function criarAlarme(web: EstadoWeb, id: string, dados: DadosAlarme): EstadoWeb {
  if (!ehHora(dados.hora) || web.alarmes.some((a) => a.id === id)) return web;
  const alarme: Alarme = {
    id,
    rotulo: dados.rotulo.trim() || 'Alarme',
    hora: dados.hora,
    dias: diasValidos(dados.dias),
    data: ehDataIso(dados.data) ? dados.data : null,
    ligado: true,
  };
  return comAlarmes(web, [...web.alarmes, alarme]);
}

export function editarAlarme(web: EstadoWeb, id: string, dados: DadosAlarme): EstadoWeb {
  if (!ehHora(dados.hora) || !web.alarmes.some((a) => a.id === id)) return web;
  return comAlarmes(
    web,
    web.alarmes.map((a) =>
      a.id === id
        ? {
            ...a,
            rotulo: dados.rotulo.trim() || 'Alarme',
            hora: dados.hora,
            dias: diasValidos(dados.dias),
            data: ehDataIso(dados.data) ? dados.data : null,
          }
        : a,
    ),
  );
}

export function ligarAlarme(web: EstadoWeb, id: string, ligado: boolean): EstadoWeb {
  if (!web.alarmes.some((a) => a.id === id && a.ligado !== ligado)) return web;
  return comAlarmes(
    web,
    web.alarmes.map((a) => (a.id === id ? { ...a, ligado } : a)),
  );
}

export function excluirAlarme(web: EstadoWeb, id: string): EstadoWeb {
  if (!web.alarmes.some((a) => a.id === id)) return web;
  return comAlarmes(
    web,
    web.alarmes.filter((a) => a.id !== id),
  );
}
