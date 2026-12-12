// Datas e horas como texto: 'AAAA-MM-DD' e 'HH:MM'. Lógica pura: o dia de hoje e a hora
// atual chegam por parâmetro, nunca do relógio. As contas usam UTC por dentro para que
// horário de verão e fuso não mudem o resultado.

export type DataIso = string;
export type Hora = string;

const DIA_MS = 86_400_000;

export const NOMES_DIAS = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
] as const;
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;
export const NOMES_MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

const doisDigitos = (n: number): string => String(n).padStart(2, '0');

export function paraIso(ano: number, mes: number, dia: number): DataIso {
  return `${String(ano).padStart(4, '0')}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
}

// Início do dia em UTC. setUTCFullYear com os três campos: Date.UTC trataria os anos de 0 a
// 99 como 1900 a 1999.
function dataUtc(ano: number, mes: number, dia: number): Date {
  const data = new Date(0);
  data.setUTCFullYear(ano, mes - 1, dia);
  return data;
}

export function ehDataIso(valor: unknown): valor is DataIso {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [a, m, d] = valor.split('-').map(Number) as [number, number, number];
  const data = dataUtc(a, m, d);
  // Mês fora de 1 a 12 ou dia fora do mês deslocam o mês de data: só ele precisa conferir.
  return data.getUTCMonth() === m - 1;
}

export function ehHora(valor: unknown): valor is Hora {
  if (typeof valor !== 'string' || !/^\d{2}:\d{2}$/.test(valor)) return false;
  const [h, m] = valor.split(':').map(Number) as [number, number];
  return h <= 23 && m <= 59;
}

function utc(iso: DataIso): number {
  const [a, m, d] = iso.split('-').map(Number) as [number, number, number];
  return dataUtc(a, m, d).getTime();
}

function deUtc(ms: number): DataIso {
  const data = new Date(ms);
  return paraIso(data.getUTCFullYear(), data.getUTCMonth() + 1, data.getUTCDate());
}

export const somarDias = (iso: DataIso, dias: number): DataIso => deUtc(utc(iso) + dias * DIA_MS);

// Quantos dias de "de" até "ate" (negativo se "ate" vem antes).
export const diferencaDias = (de: DataIso, ate: DataIso): number => Math.round((utc(ate) - utc(de)) / DIA_MS);

// 0 = domingo ... 6 = sábado.
export const diaDaSemana = (iso: DataIso): number => new Date(utc(iso)).getUTCDay();

// Segunda-feira da semana do dia (a semana começa na segunda).
export function inicioDaSemana(iso: DataIso): DataIso {
  const recuo = (diaDaSemana(iso) + 6) % 7;
  return somarDias(iso, -recuo);
}

export const diasDaSemanaDe = (iso: DataIso): DataIso[] => {
  const inicio = inicioDaSemana(iso);
  return [0, 1, 2, 3, 4, 5, 6].map((n) => somarDias(inicio, n));
};

// Grade de um mês para o calendário: 6 semanas de segunda a domingo, começando na
// semana do dia 1. mes vai de 1 a 12.
export function gradeDoMes(ano: number, mes: number): DataIso[] {
  const inicio = inicioDaSemana(paraIso(ano, mes, 1));
  return Array.from({ length: 42 }, (_, n) => somarDias(inicio, n));
}

export const mesDe = (iso: DataIso): { ano: number; mes: number } => {
  const [a, m] = iso.split('-').map(Number) as [number, number];
  return { ano: a, mes: m };
};

// "qua, 10/12". Data inválida vira texto vazio.
export function formatarCurto(iso: DataIso): string {
  if (!ehDataIso(iso)) return '';
  const [, m, d] = iso.split('-') as [string, string, string];
  return `${String(DIAS_CURTOS[diaDaSemana(iso)])}, ${d}/${m}`;
}

// "quarta-feira, 10 de dezembro". Data inválida vira texto vazio.
export function formatarLongo(iso: DataIso): string {
  if (!ehDataIso(iso)) return '';
  const [, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${String(NOMES_DIAS[diaDaSemana(iso)])}, ${String(d)} de ${String(NOMES_MESES[m - 1])}`;
}

// "Hoje", "Amanhã", "Ontem" ou a data curta.
export function rotuloRelativo(iso: DataIso, hoje: DataIso): string {
  const n = diferencaDias(hoje, iso);
  if (n === 0) return 'Hoje';
  if (n === 1) return 'Amanhã';
  if (n === -1) return 'Ontem';
  return formatarCurto(iso);
}

export function minutosDoDia(hora: Hora): number {
  const [h, m] = hora.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

export const horaDeMinutos = (minutos: number): Hora => {
  const total = ((Math.trunc(minutos) % 1440) + 1440) % 1440;
  return `${doisDigitos(Math.floor(total / 60))}:${doisDigitos(total % 60)}`;
};

// Semana ISO no formato '2026-W50' (a semana pertence ao ano da sua quinta-feira).
export function semanaIso(iso: DataIso): string {
  const quinta = somarDias(inicioDaSemana(iso), 3);
  const ano = Number(quinta.slice(0, 4));
  const primeiraQuinta = somarDias(inicioDaSemana(paraIso(ano, 1, 4)), 3);
  const numero = diferencaDias(primeiraQuinta, quinta) / 7 + 1;
  return `${String(ano)}-W${doisDigitos(numero)}`;
}
