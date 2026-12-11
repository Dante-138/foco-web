// Metas por horizonte (ano, trimestre, mês, semana) e a revisão semanal.
// Períodos: '2026', '2026-T4', '2026-12' e a semana ISO '2026-W50' (de datas.ts).
// Lógica pura: o dia de hoje e a hora chegam por parâmetro.

import type { DataIso } from './datas.ts';
import { NOMES_MESES, inicioDaSemana, paraIso, semanaIso, somarDias } from './datas.ts';
import type { EstadoWeb, Horizonte, Meta, Revisao } from './web.ts';

const doisDigitos = (n: number): string => String(n).padStart(2, '0');

export function periodoAtual(horizonte: Horizonte, hoje: DataIso): string {
  const ano = hoje.slice(0, 4);
  const mes = Number(hoje.slice(5, 7));
  switch (horizonte) {
    case 'ano':
      return ano;
    case 'trimestre':
      return `${ano}-T${String(Math.ceil(mes / 3))}`;
    case 'mes':
      return hoje.slice(0, 7);
    case 'semana':
      return semanaIso(hoje);
  }
}

const PADROES: Record<Horizonte, RegExp> = {
  ano: /^(\d{4})$/,
  trimestre: /^(\d{4})-T([1-4])$/,
  mes: /^(\d{4})-(0[1-9]|1[0-2])$/,
  semana: /^(\d{4})-W(\d{2})$/,
};

// Segunda-feira da semana ISO 'ano-Wnn'.
function segundaDaSemana(ano: number, semana: number): DataIso {
  return somarDias(inicioDaSemana(paraIso(ano, 1, 4)), (semana - 1) * 7);
}

// Soma passo períodos (positivo ou negativo). Período fora do formato volta como veio.
function deslocar(horizonte: Horizonte, periodo: string, passo: number): string {
  const partes = PADROES[horizonte].exec(periodo);
  if (partes === null) return periodo;
  const ano = Number(partes[1]);
  const n = Number(partes[2] ?? 0);
  switch (horizonte) {
    case 'ano':
      return String(ano + passo).padStart(4, '0');
    case 'trimestre': {
      const total = ano * 4 + (n - 1) + passo;
      return `${String(Math.floor(total / 4)).padStart(4, '0')}-T${String((total % 4) + 1)}`;
    }
    case 'mes': {
      const total = ano * 12 + (n - 1) + passo;
      return `${String(Math.floor(total / 12)).padStart(4, '0')}-${doisDigitos((total % 12) + 1)}`;
    }
    case 'semana':
      return semanaIso(somarDias(segundaDaSemana(ano, n), passo * 7));
  }
}

export const periodoAnterior = (horizonte: Horizonte, periodo: string): string => deslocar(horizonte, periodo, -1);
export const periodoSeguinte = (horizonte: Horizonte, periodo: string): string => deslocar(horizonte, periodo, 1);

const ddmm = (iso: DataIso): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const primeiraMaiuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);
const nomeDoMes = (mes: number): string =>
  NOMES_MESES.filter((_, i) => i === mes - 1)
    .map(primeiraMaiuscula)
    .join('');

// Texto para mostrar: '4º trimestre de 2026', 'Dezembro de 2026', 'Semana 50 (07/12 a 13/12)'.
export function rotuloPeriodo(horizonte: Horizonte, periodo: string): string {
  const partes = PADROES[horizonte].exec(periodo);
  if (partes === null) return periodo;
  const ano = periodo.slice(0, 4);
  const n = Number(partes[2]);
  switch (horizonte) {
    case 'ano':
      return ano;
    case 'trimestre':
      return `${String(n)}º trimestre de ${ano}`;
    case 'mes':
      return `${nomeDoMes(n)} de ${ano}`;
    case 'semana': {
      const segunda = segundaDaSemana(Number(ano), n);
      return `Semana ${String(n)} (${ddmm(segunda)} a ${ddmm(somarDias(segunda, 6))})`;
    }
  }
}

export const metasDoPeriodo = (estado: EstadoWeb, horizonte: Horizonte, periodo: string): Meta[] =>
  estado.metas.filter((m) => m.horizonte === horizonte && m.periodo === periodo);

// Média arredondada do progresso das metas do período; 0 sem metas.
export function progressoMedio(estado: EstadoWeb, horizonte: Horizonte, periodo: string): number {
  const metas = metasDoPeriodo(estado, horizonte, periodo);
  if (metas.length === 0) return 0;
  return Math.round(metas.reduce((soma, m) => soma + m.progresso, 0) / metas.length);
}

export interface NovaMeta {
  id: string;
  titulo: string;
  horizonte: Horizonte;
  periodo: string;
  notas?: string;
}

// Título vazio não cria meta.
export function criarMeta(estado: EstadoWeb, nova: NovaMeta, agora: number): EstadoWeb {
  const titulo = nova.titulo.trim();
  if (titulo === '') return estado;
  const meta: Meta = {
    id: nova.id,
    titulo,
    horizonte: nova.horizonte,
    periodo: nova.periodo,
    progresso: 0,
    feita: false,
    notas: nova.notas ?? '',
    criadaEm: agora,
  };
  return { ...estado, metas: [...estado.metas, meta] };
}

const igualMeta = (a: Meta, b: Meta): boolean =>
  a.titulo === b.titulo && a.notas === b.notas && a.progresso === b.progresso && a.feita === b.feita;

// Troca a meta por id; sem meta com o id, ou sem mudança, devolve o mesmo estado.
function atualizar(estado: EstadoWeb, id: string, mudar: (meta: Meta) => Meta): EstadoWeb {
  const atual = estado.metas.find((m) => m.id === id);
  if (atual === undefined) return estado;
  const nova = mudar(atual);
  if (igualMeta(atual, nova)) return estado;
  return { ...estado, metas: estado.metas.map((m) => (m.id === id ? nova : m)) };
}

export interface MudancaMeta {
  titulo?: string;
  notas?: string;
}

// Título em branco é ignorado (a meta mantém o que tinha).
export function editarMeta(estado: EstadoWeb, id: string, mudanca: MudancaMeta): EstadoWeb {
  return atualizar(estado, id, (m) => {
    const titulo = mudanca.titulo?.trim() ?? '';
    return { ...m, titulo: titulo === '' ? m.titulo : titulo, notas: mudanca.notas ?? m.notas };
  });
}

export function excluirMeta(estado: EstadoWeb, id: string): EstadoWeb {
  if (!estado.metas.some((m) => m.id === id)) return estado;
  return { ...estado, metas: estado.metas.filter((m) => m.id !== id) };
}

// Progresso de 0 a 100 (arredondado). 100 conclui a meta; abaixo disso ela fica aberta.
export function definirProgresso(estado: EstadoWeb, id: string, valor: number): EstadoWeb {
  if (!Number.isFinite(valor)) return estado;
  const progresso = Math.min(100, Math.max(0, Math.round(valor)));
  return atualizar(estado, id, (m) => ({ ...m, progresso, feita: progresso === 100 }));
}

// Concluir leva o progresso a 100; reabrir tira a meta de 100 (vai para 99) e mantém o resto.
export function concluirMeta(estado: EstadoWeb, id: string, feita: boolean): EstadoWeb {
  return atualizar(estado, id, (m) => ({ ...m, feita, progresso: feita ? 100 : Math.min(m.progresso, 99) }));
}

export interface DadosRevisao {
  bem: string;
  melhorar: string;
  foco: string;
}

// Revisão da semana. Tudo vazio apaga a revisão; sem mudança devolve o mesmo estado.
export function salvarRevisao(estado: EstadoWeb, semana: string, dados: DadosRevisao, agora: number): EstadoWeb {
  const existente = estado.revisoes[semana];
  const vazia = dados.bem.trim() === '' && dados.melhorar.trim() === '' && dados.foco.trim() === '';
  if (vazia) {
    if (existente === undefined) return estado;
    return { ...estado, revisoes: Object.fromEntries(Object.entries(estado.revisoes).filter(([s]) => s !== semana)) };
  }
  if (existente?.bem === dados.bem && existente.melhorar === dados.melhorar && existente.foco === dados.foco)
    return estado;
  const revisao: Revisao = { semana, ...dados, editadaEm: agora };
  return { ...estado, revisoes: { ...estado.revisoes, [semana]: revisao } };
}
