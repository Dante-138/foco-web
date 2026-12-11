// Agenda: ocorrências dos eventos num intervalo, já com as repetições expandidas.
// Lógica pura.

import type { DataIso } from './datas.ts';
import { diaDaSemana, diferencaDias, somarDias } from './datas.ts';
import type { Evento } from './web.ts';

export interface Ocorrencia {
  evento: Evento;
  data: DataIso;
}

// Maior intervalo aceito, para uma consulta errada não varrer anos.
export const MAX_DIAS_INTERVALO = 400;

function ocorreEm(evento: Evento, dia: DataIso): boolean {
  switch (evento.repete) {
    case 'nao':
      return dia === evento.data;
    case 'diaria':
      return true;
    case 'semanal':
      return diaDaSemana(dia) === diaDaSemana(evento.data);
    case 'mensal':
      return dia.slice(8) === evento.data.slice(8);
    case 'anual':
      return dia.slice(5) === evento.data.slice(5);
  }
}

const ordemDoDia = (o: Ocorrencia): string => `${o.data} ${o.evento.inicio ?? '00:00'} ${o.evento.inicio ? '1' : '0'}`;

// Ocorrências entre "de" e "ate" (datas incluídas), em ordem de data e hora; evento de dia
// inteiro vem antes dos com hora no mesmo dia.
export function ocorrenciasNoIntervalo(eventos: readonly Evento[], de: DataIso, ate: DataIso): Ocorrencia[] {
  const total = Math.min(diferencaDias(de, ate), MAX_DIAS_INTERVALO);
  const saida: Ocorrencia[] = [];
  for (const evento of eventos) {
    for (let n = Math.max(0, diferencaDias(de, evento.data)); n <= total; n++) {
      const dia = somarDias(de, n);
      if (ocorreEm(evento, dia)) saida.push({ evento, data: dia });
    }
  }
  return saida.sort((a, b) => ordemDoDia(a).localeCompare(ordemDoDia(b)));
}
