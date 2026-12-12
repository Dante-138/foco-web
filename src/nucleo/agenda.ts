// Agenda: eventos (criar, editar, excluir, validar), ocorrências com as repetições expandidas
// e os itens de cada dia (eventos, tarefas com prazo e itens de rotina com hora).
// Lógica pura.

import type { EstadoApp } from './app-foco.ts';
import type { DataIso, Hora } from './datas.ts';
import {
  diaDaSemana,
  diferencaDias,
  ehDataIso,
  ehHora,
  formatarLongo,
  inicioDaSemana,
  mesDe,
  minutosDoDia,
  NOMES_MESES,
  paraIso,
  somarDias,
} from './datas.ts';
import type { CorNota, EstadoWeb, Evento } from './web.ts';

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

// Dia inteiro tem a chave "data ", prefixo de qualquer "data hora": vem primeiro no dia.
const ordemDoDia = (o: Ocorrencia): string => `${o.data} ${o.evento.inicio ?? ''}`;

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

// ---------------------------------------------------------------- eventos

// Campos de um evento sem o id (o id é dado ao criar).
export type DadosEvento = Omit<Evento, 'id'>;

// Opções de alarme, em minutos antes do início (null = sem alarme).
export const ALARMES_MIN = [5, 10, 15, 30, 60] as const;

const COR_PADRAO: CorNota = 'azul';

// Evento em branco para o formulário: com hora, das 09:00 às 10:00.
export const eventoVazio = (data: DataIso): DadosEvento => ({
  titulo: '',
  data,
  inicio: '09:00',
  fim: '10:00',
  local: '',
  notas: '',
  repete: 'nao',
  alarmeMin: null,
  cor: COR_PADRAO,
});

// Primeiro problema do evento, ou null se está válido.
export function validarEvento(dados: DadosEvento): string | null {
  if (dados.titulo.trim() === '') return 'Dê um título ao evento.';
  if (!ehDataIso(dados.data)) return 'A data é inválida.';
  if (dados.inicio === null) return null;
  if (!ehHora(dados.inicio)) return 'A hora de início é inválida.';
  if (dados.fim !== null) {
    if (!ehHora(dados.fim)) return 'A hora de fim é inválida.';
    if (minutosDoDia(dados.fim) <= minutosDoDia(dados.inicio)) return 'O fim precisa ser depois do início.';
  }
  return null;
}

// Dia inteiro não tem fim nem alarme; textos sem espaço nas pontas.
function normalizar(dados: DadosEvento): DadosEvento {
  const diaInteiro = dados.inicio === null;
  return {
    ...dados,
    titulo: dados.titulo.trim(),
    local: dados.local.trim(),
    fim: diaInteiro ? null : dados.fim,
    alarmeMin: diaInteiro ? null : dados.alarmeMin,
  };
}

export function criarEvento(web: EstadoWeb, dados: DadosEvento, id: string): EstadoWeb {
  return { ...web, eventos: [...web.eventos, { ...normalizar(dados), id }] };
}

// Id que não existe: devolve o mesmo estado.
export function editarEvento(web: EstadoWeb, id: string, dados: DadosEvento): EstadoWeb {
  if (!web.eventos.some((e) => e.id === id)) return web;
  return { ...web, eventos: web.eventos.map((e) => (e.id === id ? { ...normalizar(dados), id } : e)) };
}

export function excluirEvento(web: EstadoWeb, id: string): EstadoWeb {
  if (!web.eventos.some((e) => e.id === id)) return web;
  return { ...web, eventos: web.eventos.filter((e) => e.id !== id) };
}

// ------------------------------------------------------------------ itens

export type TipoItem = 'evento' | 'tarefa' | 'rotina';

export interface ItemAgenda {
  tipo: TipoItem;
  id: string; // do evento, da tarefa ou da rotina
  itemId: string | null; // só rotina: o item dentro da rotina
  titulo: string;
  data: DataIso;
  hora: Hora | null; // null = dia inteiro (ou tarefa sem hora)
  fim: Hora | null;
  local: string;
  cor: CorNota | null; // só evento
}

// Empate de data e hora fica na ordem em que a lista é montada (evento, tarefa, rotina); a
// ordenação é estável.
const ordemDoItem = (i: ItemAgenda): string => `${i.data} ${i.hora ?? ''}`;

function itensDeApp(app: EstadoApp, dia: DataIso): ItemAgenda[] {
  const saida: ItemAgenda[] = [];
  for (const t of app.tarefas) {
    if (t.feita || t.prazo !== dia) continue;
    saida.push({
      tipo: 'tarefa',
      id: t.id,
      itemId: null,
      titulo: t.titulo,
      data: dia,
      hora: t.hora,
      fim: null,
      local: '',
      cor: null,
    });
  }
  const semana = diaDaSemana(dia);
  for (const r of app.rotinas) {
    if (!r.diasDaSemana.includes(semana)) continue;
    for (const item of r.itens) {
      if (item.tipo !== 'item' || item.hora === null) continue;
      saida.push({
        tipo: 'rotina',
        id: r.id,
        itemId: item.id,
        titulo: item.texto,
        data: dia,
        hora: item.hora,
        fim: null,
        local: '',
        cor: null,
      });
    }
  }
  return saida;
}

// Itens de "de" a "ate" (datas incluídas): eventos com repetição, tarefas não feitas com
// prazo no dia e itens de rotina com hora nos dias da rotina (rotina sem dias não aparece).
// Em ordem de data e hora; sem hora (dia inteiro) vem primeiro no dia.
export function itensNoIntervalo(app: EstadoApp, web: EstadoWeb, de: DataIso, ate: DataIso): ItemAgenda[] {
  const total = Math.min(diferencaDias(de, ate), MAX_DIAS_INTERVALO);
  const saida: ItemAgenda[] = ocorrenciasNoIntervalo(web.eventos, de, ate).map(({ evento, data }): ItemAgenda => ({
    tipo: 'evento',
    id: evento.id,
    itemId: null,
    titulo: evento.titulo,
    data,
    hora: evento.inicio,
    fim: evento.fim,
    local: evento.local,
    cor: evento.cor,
  }));
  for (let n = 0; n <= total; n++) saida.push(...itensDeApp(app, somarDias(de, n)));
  return saida.sort((a, b) => ordemDoItem(a).localeCompare(ordemDoItem(b)));
}

export const itensDoDia = (app: EstadoApp, web: EstadoWeb, dia: DataIso): ItemAgenda[] =>
  itensNoIntervalo(app, web, dia, dia);

// ---------------------------------------------------------------- período

export type VisaoAgenda = 'mes' | 'semana' | 'dia';

// O mês 13 de paraIso vira janeiro do ano seguinte na conta de datas.
const diasNoMes = (ano: number, mes: number): number => diferencaDias(paraIso(ano, mes, 1), paraIso(ano, mes + 1, 1));

// Intervalo mostrado: a grade de 6 semanas do mês, a semana (segunda a domingo) ou o dia.
export function periodoDaVisao(visao: VisaoAgenda, ancora: DataIso): { de: DataIso; ate: DataIso } {
  if (visao === 'dia') return { de: ancora, ate: ancora };
  if (visao === 'semana') {
    const de = inicioDaSemana(ancora);
    return { de, ate: somarDias(de, 6) };
  }
  const { ano, mes } = mesDe(ancora);
  const de = inicioDaSemana(paraIso(ano, mes, 1));
  return { de, ate: somarDias(de, 41) }; // 42 dias, como gradeDoMes
}

// Anda um período (passo -1 ou 1). No mês mantém o dia, limitado ao fim do mês novo.
export function moverAncora(visao: VisaoAgenda, ancora: DataIso, passo: number): DataIso {
  if (visao === 'dia') return somarDias(ancora, passo);
  if (visao === 'semana') return somarDias(ancora, passo * 7);
  const { ano, mes } = mesDe(ancora);
  const total = ano * 12 + (mes - 1) + passo;
  const novoAno = Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  const dia = Math.min(Number(ancora.slice(8)), diasNoMes(novoAno, novoMes));
  return paraIso(novoAno, novoMes, dia);
}

const nomeMes = (iso: DataIso): string => String(NOMES_MESES[mesDe(iso).mes - 1]);
const diaDoMes = (iso: DataIso): number => Number(iso.slice(8));

// "dezembro de 2026", "7 a 13 de dezembro de 2026" ou "quarta-feira, 9 de dezembro de 2026".
export function tituloDoPeriodo(visao: VisaoAgenda, ancora: DataIso): string {
  const ano = ancora.slice(0, 4);
  if (visao === 'dia') return `${formatarLongo(ancora)} de ${ano}`;
  if (visao === 'mes') return `${nomeMes(ancora)} de ${ano}`;
  const { de, ate } = periodoDaVisao('semana', ancora);
  const anoFim = ate.slice(0, 4);
  if (de.slice(0, 7) === ate.slice(0, 7)) return `${diaDoMes(de)} a ${diaDoMes(ate)} de ${nomeMes(de)} de ${anoFim}`;
  const inicio = `${diaDoMes(de)} de ${nomeMes(de)}${de.slice(0, 4) === anoFim ? '' : ` de ${de.slice(0, 4)}`}`;
  return `${inicio} a ${diaDoMes(ate)} de ${nomeMes(ate)} de ${anoFim}`;
}
