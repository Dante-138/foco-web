// Dados que existem só no site: notas, agenda, diário, metas, alarmes, sessões de foco e a
// visão. O app do celular nunca lê nem escreve estes dados.
//
// sanearWeb() recebe dado não confiável (armazenamento ou backup) e devolve um estado que
// obedece aos tipos abaixo: o resto do site usa os campos sem conferir tipo.

import type { DataIso, Hora } from './datas.ts';
import { ehDataIso, ehHora } from './datas.ts';

export const VERSAO_WEB = 1;

export const CORES_NOTA = [
  'padrao',
  'vermelho',
  'laranja',
  'amarelo',
  'verde',
  'ciano',
  'azul',
  'roxo',
  'rosa',
] as const;
export type CorNota = (typeof CORES_NOTA)[number];

export interface ItemChecklist {
  id: string;
  texto: string;
  feito: boolean;
}
export interface Nota {
  id: string;
  titulo: string;
  texto: string;
  checklist: ItemChecklist[] | null; // null = nota de texto
  cor: CorNota;
  fixada: boolean;
  arquivada: boolean;
  etiquetas: string[];
  criadaEm: number;
  editadaEm: number;
}

export const REPETICOES = ['nao', 'diaria', 'semanal', 'mensal', 'anual'] as const;
export type RepeticaoEvento = (typeof REPETICOES)[number];
export interface Evento {
  id: string;
  titulo: string;
  data: DataIso;
  inicio: Hora | null; // null = dia inteiro
  fim: Hora | null;
  local: string;
  notas: string;
  repete: RepeticaoEvento;
  alarmeMin: number | null; // minutos antes do início; null = sem alarme
  cor: CorNota;
}

export interface EntradaDiario {
  dia: DataIso;
  entregue: string;
  otimizado: string;
  texto: string;
  humor: number | null; // 1 a 5
  editadaEm: number;
}

export const HORIZONTES = ['ano', 'trimestre', 'mes', 'semana'] as const;
export type Horizonte = (typeof HORIZONTES)[number];
export interface Meta {
  id: string;
  titulo: string;
  horizonte: Horizonte;
  periodo: string; // '2026', '2026-T4', '2026-12', '2026-W50'
  progresso: number; // 0 a 100
  feita: boolean;
  notas: string;
  criadaEm: number;
}

export interface Revisao {
  semana: string; // '2026-W50'
  bem: string;
  melhorar: string;
  foco: string;
  editadaEm: number;
}

export interface Alarme {
  id: string;
  rotulo: string;
  hora: Hora;
  dias: number[]; // 0 a 6; vazio = toca só na data
  data: DataIso | null;
  ligado: boolean;
}

export interface SessaoFoco {
  id: string;
  inicio: number;
  minutos: number;
  rotulo: string;
}

export interface SecaoVisao {
  id: string;
  titulo: string;
  itens: string[];
}
export interface Visao {
  frase: string;
  direcao: string;
  secoes: SecaoVisao[];
}

export interface EstadoWeb {
  versao: number;
  notas: Nota[];
  eventos: Evento[];
  diario: Record<DataIso, EntradaDiario>;
  metas: Meta[];
  revisoes: Record<string, Revisao>;
  alarmes: Alarme[];
  sessoesFoco: SessaoFoco[];
  visao: Visao;
}

type Bruto = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Bruto => v !== null && typeof v === 'object' && !Array.isArray(v);
const texto = (v: unknown): string => (typeof v === 'string' ? v : '');
// Number.isFinite e Number.isInteger não convertem o valor: texto, objeto e null dão false.
const ehFinito = (v: unknown): v is number => Number.isFinite(v);
const ehInteiro = (v: unknown): v is number => Number.isInteger(v);
const numero = (v: unknown, padrao: number): number => (ehFinito(v) ? v : padrao);
const entre = (v: unknown, min: number, max: number, padrao: number): number =>
  Math.min(max, Math.max(min, numero(v, padrao)));
const umDe = <T extends string>(lista: readonly T[], v: unknown, padrao: T): T => {
  const opcoes: readonly unknown[] = lista;
  return opcoes.includes(v) ? (v as T) : padrao;
};
const dias = (v: unknown): number[] =>
  Array.isArray(v) ? [...new Set(v.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function comId(valor: unknown): Bruto[] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  return valor.filter((item): item is Bruto => {
    const ok = ehObjeto(item) && typeof item['id'] === 'string' && item['id'] !== '' && !vistos.has(item['id']);
    if (ok) vistos.add(item['id'] as string);
    return ok;
  });
}

const comoItem = (i: Bruto): ItemChecklist => ({
  id: i['id'] as string,
  texto: texto(i['texto']),
  feito: i['feito'] === true,
});

const comoNota = (n: Bruto): Nota => ({
  id: n['id'] as string,
  titulo: texto(n['titulo']),
  texto: texto(n['texto']),
  checklist: Array.isArray(n['checklist']) ? comId(n['checklist']).map(comoItem) : null,
  cor: umDe(CORES_NOTA, n['cor'], 'padrao'),
  fixada: n['fixada'] === true,
  arquivada: n['arquivada'] === true,
  etiquetas: textos(n['etiquetas']),
  criadaEm: numero(n['criadaEm'], 0),
  editadaEm: numero(n['editadaEm'], 0),
});

function comoEvento(e: Bruto): Evento | null {
  if (!ehDataIso(e['data'])) return null;
  const inicio = ehHora(e['inicio']) ? e['inicio'] : null;
  return {
    id: e['id'] as string,
    titulo: texto(e['titulo']) || 'Evento',
    data: e['data'],
    inicio,
    fim: inicio && ehHora(e['fim']) ? e['fim'] : null,
    local: texto(e['local']),
    notas: texto(e['notas']),
    repete: umDe(REPETICOES, e['repete'], 'nao'),
    alarmeMin: typeof e['alarmeMin'] === 'number' && e['alarmeMin'] >= 0 ? e['alarmeMin'] : null,
    cor: umDe(CORES_NOTA, e['cor'], 'azul'),
  };
}

function diarioDe(valor: unknown): Record<DataIso, EntradaDiario> {
  const saida: Record<DataIso, EntradaDiario> = {};
  if (!ehObjeto(valor)) return saida;
  for (const [dia, e] of Object.entries(valor)) {
    if (!ehDataIso(dia) || !ehObjeto(e)) continue;
    const humor = e['humor'];
    saida[dia] = {
      dia,
      entregue: texto(e['entregue']),
      otimizado: texto(e['otimizado']),
      texto: texto(e['texto']),
      humor: ehInteiro(humor) && humor >= 1 && humor <= 5 ? humor : null,
      editadaEm: numero(e['editadaEm'], 0),
    };
  }
  return saida;
}

const comoMeta = (m: Bruto): Meta => ({
  id: m['id'] as string,
  titulo: texto(m['titulo']) || 'Meta',
  horizonte: umDe(HORIZONTES, m['horizonte'], 'mes'),
  periodo: texto(m['periodo']),
  progresso: Math.round(entre(m['progresso'], 0, 100, 0)),
  feita: m['feita'] === true,
  notas: texto(m['notas']),
  criadaEm: numero(m['criadaEm'], 0),
});

function revisoesDe(valor: unknown): Record<string, Revisao> {
  const saida: Record<string, Revisao> = {};
  if (!ehObjeto(valor)) return saida;
  for (const [semana, r] of Object.entries(valor)) {
    if (!/^\d{4}-W\d{2}$/.test(semana) || !ehObjeto(r)) continue;
    saida[semana] = {
      semana,
      bem: texto(r['bem']),
      melhorar: texto(r['melhorar']),
      foco: texto(r['foco']),
      editadaEm: numero(r['editadaEm'], 0),
    };
  }
  return saida;
}

const comoAlarme = (a: Bruto): Alarme | null =>
  ehHora(a['hora'])
    ? {
        id: a['id'] as string,
        rotulo: texto(a['rotulo']) || 'Alarme',
        hora: a['hora'],
        dias: dias(a['dias']),
        data: ehDataIso(a['data']) ? a['data'] : null,
        ligado: a['ligado'] !== false,
      }
    : null;

const comoSessao = (s: Bruto): SessaoFoco => ({
  id: s['id'] as string,
  inicio: numero(s['inicio'], 0),
  minutos: entre(s['minutos'], 0, 1440, 0),
  rotulo: texto(s['rotulo']),
});

function visaoDe(valor: unknown): Visao {
  const v: Bruto = ehObjeto(valor) ? valor : {};
  return {
    frase: texto(v['frase']),
    direcao: texto(v['direcao']),
    secoes: comId(v['secoes']).map((s) => ({
      id: s['id'] as string,
      titulo: texto(s['titulo']) || 'Seção',
      itens: textos(s['itens']),
    })),
  };
}

export function sanearWeb(bruto: unknown): EstadoWeb {
  const b: Bruto = ehObjeto(bruto) ? bruto : {};
  return {
    versao: VERSAO_WEB,
    notas: comId(b['notas']).map(comoNota),
    eventos: comId(b['eventos']).flatMap((e) => comoEvento(e) ?? []),
    diario: diarioDe(b['diario']),
    metas: comId(b['metas']).map(comoMeta),
    revisoes: revisoesDe(b['revisoes']),
    alarmes: comId(b['alarmes']).flatMap((a) => comoAlarme(a) ?? []),
    sessoesFoco: comId(b['sessoesFoco']).map(comoSessao),
    visao: visaoDe(b['visao']),
  };
}

export const estadoWebVazio = (): EstadoWeb => sanearWeb({});
