// Hábitos: o que o site faz com habitos, registros, notasHabito e pausas do app Foco (v11).
// Reproduz as regras do app (www/js/nucleo/habito-calculo.js, pausas.js, em-risco.js):
// dia agendado, folga automática, sequência, pontuação no estilo do Loop e taxa recente.
// Funções puras: recebem o estado e devolvem um estado novo, sem relógio nem DOM.

import { COR_HABITO_PADRAO, CORES_APP } from './app-foco.ts';
import type { EstadoApp, Habito, Pausa, Registro } from './app-foco.ts';
import { diaDaSemana, ehHora, inicioDaSemana, somarDias } from './datas.ts';
import type { DataIso } from './datas.ts';

export const LIMITES_HABITO = { nome: 60, unidade: 12, nota: 300 } as const;
export const TODOS_OS_DIAS: readonly number[] = [0, 1, 2, 3, 4, 5, 6];
export const DIAS_DA_TAXA = 30;

// Campos que o formulário de hábito preenche. A normalização é do núcleo.
export interface CamposHabito {
  nome: string;
  cor: string;
  tipo: 'simnao' | 'numero';
  unidade: string;
  meta: number;
  diasDaSemana: number[];
  lembrete: string;
}

type RegistroDoHabito = Record<DataIso, Registro>;

// Situação de um dia de um hábito, para a grade e o mapa de calor.
export type SituacaoDia = 'feito' | 'parcial' | 'pulado' | 'folga' | 'vazio' | 'futuro';

const cortar = (valor: string, limite: number): string => valor.trim().slice(0, limite).trim();

// ---------------------------------------------------------------- cadastro

function normalizar(campos: CamposHabito): Omit<Habito, 'id' | 'arquivado'> {
  const numerico = campos.tipo === 'numero';
  const dias = [...new Set(campos.diasDaSemana.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  return {
    nome: cortar(campos.nome, LIMITES_HABITO.nome) || 'Hábito',
    cor: (CORES_APP as readonly string[]).includes(campos.cor) ? campos.cor : COR_HABITO_PADRAO,
    tipo: numerico ? 'numero' : 'simnao',
    unidade: numerico ? cortar(campos.unidade, LIMITES_HABITO.unidade) || null : null,
    meta: numerico ? (Number.isFinite(campos.meta) && campos.meta > 0 ? campos.meta : 1) : null,
    diasDaSemana: dias.length ? dias : [...TODOS_OS_DIAS],
    lembrete: ehHora(campos.lembrete) ? campos.lembrete : null,
  };
}

export const camposPadrao = (): CamposHabito => ({
  nome: '',
  cor: COR_HABITO_PADRAO,
  tipo: 'simnao',
  unidade: '',
  meta: 1,
  diasDaSemana: [...TODOS_OS_DIAS],
  lembrete: '',
});

export const camposDoHabito = (habito: Habito): CamposHabito => ({
  nome: habito.nome,
  cor: habito.cor,
  tipo: habito.tipo,
  unidade: habito.unidade ?? '',
  meta: habito.meta ?? 1,
  diasDaSemana: [...habito.diasDaSemana],
  lembrete: habito.lembrete ?? '',
});

export const acharHabito = (estado: EstadoApp, id: string): Habito | undefined =>
  estado.habitos.find((h) => h.id === id);

export function criarHabito(estado: EstadoApp, id: string, campos: CamposHabito): EstadoApp {
  if (acharHabito(estado, id)) return estado;
  const habito: Habito = { id, arquivado: false, ...normalizar(campos) };
  return { ...estado, habitos: [...estado.habitos, habito] };
}

function mudarHabito(estado: EstadoApp, id: string, mudanca: (h: Habito) => Habito): EstadoApp {
  if (!acharHabito(estado, id)) return estado;
  return { ...estado, habitos: estado.habitos.map((h) => (h.id === id ? mudanca(h) : h)) };
}

export const editarHabito = (estado: EstadoApp, id: string, campos: CamposHabito): EstadoApp =>
  mudarHabito(estado, id, (h) => ({ ...h, ...normalizar(campos) }));

export const arquivarHabito = (estado: EstadoApp, id: string): EstadoApp =>
  mudarHabito(estado, id, (h) => ({ ...h, arquivado: true }));

export const desarquivarHabito = (estado: EstadoApp, id: string): EstadoApp =>
  mudarHabito(estado, id, (h) => ({ ...h, arquivado: false }));

const semChave = <T>(mapa: Record<string, T>, chave: string): Record<string, T> =>
  Object.fromEntries(Object.entries(mapa).filter(([k]) => k !== chave));

// Apaga o hábito, os registros e as notas dele; itens de rotina ligados a ele perdem a ligação
// (o app faz o mesmo ao sanear).
export function excluirHabito(estado: EstadoApp, id: string): EstadoApp {
  if (!acharHabito(estado, id)) return estado;
  return {
    ...estado,
    habitos: estado.habitos.filter((h) => h.id !== id),
    registros: semChave(estado.registros, id),
    notasHabito: semChave(estado.notasHabito, id),
    rotinas: estado.rotinas.map((r) => ({
      ...r,
      itens: r.itens.map((i) => (i.habitoId === id ? { ...i, habitoId: null } : i)),
    })),
  };
}

// ------------------------------------------------------------- marcações

// Põe (ou tira, com null) o valor de um dia, sem deixar mapa vazio para trás.
function comDia<T>(mapa: Record<string, Record<DataIso, T>>, id: string, dia: DataIso, valor: T | null) {
  const outros = Object.entries(mapa[id] ?? {}).filter(([d]) => d !== dia);
  const porDia = Object.fromEntries(valor === null ? outros : [...outros, [dia, valor]]);
  return outros.length === 0 && valor === null ? semChave(mapa, id) : { ...mapa, [id]: porDia };
}

// Sim ou não: vazio -> feito -> pulado -> vazio.
export function proximaMarca(atual: Registro | undefined): 'feito' | 'pulado' | null {
  if (atual === 'feito') return 'pulado';
  if (atual === 'pulado') return null;
  return 'feito';
}

export function alternarMarca(estado: EstadoApp, id: string, dia: DataIso): EstadoApp {
  if (acharHabito(estado, id)?.tipo !== 'simnao') return estado;
  return { ...estado, registros: comDia(estado.registros, id, dia, proximaMarca(estado.registros[id]?.[dia])) };
}

// Numérico: define o valor do dia; vazio, negativo ou inválido remove.
export function definirValor(estado: EstadoApp, id: string, dia: DataIso, valor: number | null): EstadoApp {
  if (acharHabito(estado, id)?.tipo !== 'numero') return estado;
  const valido = Number.isFinite(valor) && Number(valor) >= 0 ? valor : null;
  return { ...estado, registros: comDia(estado.registros, id, dia, valido) };
}

// Nota do dia: texto vazio apaga; o limite é o do app.
export function definirNota(estado: EstadoApp, id: string, dia: DataIso, texto: string): EstadoApp {
  if (!acharHabito(estado, id)) return estado;
  const limpo = cortar(texto, LIMITES_HABITO.nota);
  return { ...estado, notasHabito: comDia(estado.notasHabito, id, dia, limpo === '' ? null : limpo) };
}

// ------------------------------------------------------- dia e situação

export const emPausa = (pausas: readonly Pausa[], dia: DataIso): boolean =>
  pausas.some((p) => p.de <= dia && dia <= p.ate);

// O hábito pede algo neste dia? Fora dos dias dele, ou em pausa, o dia é folga automática.
export const valeNoDia = (habito: Habito, dia: DataIso, pausas: readonly Pausa[]): boolean =>
  !emPausa(pausas, dia) && habito.diasDaSemana.includes(diaDaSemana(dia));

// Valor como as contas enxergam: o registrado ou, em dia de folga sem registro, 'pulado'.
export function valorDoDia(
  habito: Habito,
  registro: RegistroDoHabito | undefined,
  dia: DataIso,
  pausas: readonly Pausa[],
): Registro | undefined {
  const valor = registro?.[dia];
  return valor !== undefined || valeNoDia(habito, dia, pausas) ? valor : 'pulado';
}

export const metaDe = (habito: Habito): number => habito.meta ?? 1;

export function cumprido(habito: Habito, valor: Registro | undefined): boolean {
  if (habito.tipo === 'numero') return typeof valor === 'number' && valor >= metaDe(habito);
  return valor === 'feito';
}

export interface ContextoDia {
  hoje: DataIso;
  pausas: readonly Pausa[];
}

export function situacaoDoDia(
  habito: Habito,
  registro: RegistroDoHabito | undefined,
  dia: DataIso,
  ctx: ContextoDia,
): SituacaoDia {
  if (dia > ctx.hoje) return 'futuro';
  const valor = registro?.[dia];
  if (valor === 'pulado') return 'pulado';
  if (cumprido(habito, valor)) return 'feito';
  if (typeof valor === 'number') return 'parcial';
  return valeNoDia(habito, dia, ctx.pausas) ? 'vazio' : 'folga';
}

// ------------------------------------------------- sequência e pontuação

const diasRegistrados = (registro: RegistroDoHabito, ate: DataIso): DataIso[] =>
  Object.keys(registro)
    .filter((d) => d <= ate)
    .sort();

// Dias entre duas datas, sem contar as pontas, que o hábito pedia.
function devidosEntre(habito: Habito, de: DataIso, ate: DataIso, pausas: readonly Pausa[]): number {
  let n = 0;
  for (let d = somarDias(de, 1); d < ate; d = somarDias(d, 1)) if (valeNoDia(habito, d, pausas)) n += 1;
  return n;
}

// Sequência atual e recorde. Pulado, folga e pausa não quebram nem contam; dia em branco que o
// hábito pedia quebra. A atual vale até ontem: hoje ainda em branco não a interrompe.
export function sequencias(
  habito: Habito,
  registro: RegistroDoHabito | undefined,
  dia: DataIso,
  pausas: readonly Pausa[],
): { atual: number; melhor: number } {
  const reg = registro ?? {};
  let corrida = 0;
  let melhor = 0;
  let anterior: DataIso | null = null;
  for (const d of diasRegistrados(reg, dia)) {
    if (anterior === null || devidosEntre(habito, anterior, d, pausas) > 0) corrida = 0;
    if (cumprido(habito, reg[d])) corrida += 1;
    else if (reg[d] !== 'pulado') corrida = 0;
    melhor = Math.max(melhor, corrida);
    anterior = d;
  }
  const viva = anterior !== null && devidosEntre(habito, anterior, dia, pausas) === 0;
  return { atual: viva ? corrida : 0, melhor };
}

const PESO = 0.5 ** (1 / 13);

function parteCumprida(habito: Habito, valor: Registro | undefined): number {
  if (habito.tipo !== 'numero') return valor === 'feito' ? 1 : 0;
  return typeof valor === 'number' ? Math.min(1, valor / metaDe(habito)) : 0;
}

// Pontuação de 0 a 1 como a do Loop: média em que os dias recentes pesam mais. Dia em branco
// conta como não feito; pulado, folga e pausa não mexem. Hoje só entra depois de registrado.
export function pontuacao(
  habito: Habito,
  registro: RegistroDoHabito | undefined,
  dia: DataIso,
  pausas: readonly Pausa[],
): number {
  const reg = registro ?? {};
  let pontos = 0;
  let anterior: DataIso | null = null;
  for (const d of diasRegistrados(reg, dia)) {
    if (anterior) pontos *= PESO ** devidosEntre(habito, anterior, d, pausas);
    if (reg[d] !== 'pulado') pontos = pontos * PESO + parteCumprida(habito, reg[d]) * (1 - PESO);
    anterior = d;
  }
  if (anterior) pontos *= PESO ** devidosEntre(habito, anterior, dia, pausas);
  return pontos;
}

// Percentual (0 a 100) dos dias cumpridos nos últimos `dias` dias, contando só os dias que o
// hábito pedia, a partir do primeiro registro. Pulado e folga ficam fora; hoje só entra se
// cumprido. null quando não há dia a contar.
export function taxaRecente(
  habito: Habito,
  registro: RegistroDoHabito | undefined,
  ctx: ContextoDia,
  dias: number = DIAS_DA_TAXA,
): number | null {
  // Sem registro, hoje é o único dia que poderia contar e não cumprido ele fica fora: devolve null.
  const primeiro = Object.keys(registro ?? {}).sort()[0] ?? ctx.hoje;
  let devidos = 0;
  let feitos = 0;
  for (let i = 0; i < dias; i += 1) {
    const d = somarDias(ctx.hoje, -i);
    const valor = valorDoDia(habito, registro, d, ctx.pausas);
    const feito = cumprido(habito, valor);
    const conta = d >= primeiro && valor !== 'pulado' && (feito || d !== ctx.hoje);
    if (conta) devidos += 1;
    if (conta && feito) feitos += 1;
  }
  return devidos === 0 ? null : Math.round((feitos / devidos) * 100);
}

// ------------------------------------------------------ grade e resumos

// Hábitos da tela: ativos na ordem do app; arquivados só se pedidos, no fim.
export function habitosVisiveis(estado: EstadoApp, comArquivados: boolean): Habito[] {
  const ativos = estado.habitos.filter((h) => !h.arquivado);
  return comArquivados ? [...ativos, ...estado.habitos.filter((h) => h.arquivado)] : ativos;
}

// Os `quantos` últimos dias até hoje, do mais antigo ao mais novo.
export const ultimosDias = (hoje: DataIso, quantos: number): DataIso[] =>
  Array.from({ length: quantos }, (_, i) => somarDias(hoje, i + 1 - quantos));

// Mapa de calor: `semanas` colunas (segunda a domingo), a última é a semana de hoje.
export function semanasDoMapa(hoje: DataIso, semanas: number): DataIso[][] {
  const inicio = somarDias(inicioDaSemana(hoje), -7 * (semanas - 1));
  return Array.from({ length: semanas }, (_, s) => Array.from({ length: 7 }, (__, d) => somarDias(inicio, s * 7 + d)));
}

// Quantos hábitos ativos pedem algo hoje e quantos já foram cumpridos.
export function resumoDoDia(estado: EstadoApp, hoje: DataIso): { feitos: number; devidos: number } {
  let feitos = 0;
  let devidos = 0;
  for (const habito of habitosVisiveis(estado, false)) {
    const situacao = situacaoDoDia(habito, estado.registros[habito.id], hoje, { hoje, pausas: estado.pausas });
    if (situacao === 'feito') feitos += 1;
    if (situacao === 'feito' || situacao === 'vazio' || situacao === 'parcial') devidos += 1;
  }
  return { feitos, devidos };
}
