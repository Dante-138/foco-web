// Ponte com o app Foco (celular): o formato dos dados do app, a leitura do backup dele e a
// geração de um backup que o app aceita de volta.
//
// O formato é o do app-foco, versão 12 (www/js/nucleo/esquema.js). O app passa todo backup
// que recebe pela validação dele (sanear), então aqui a guarda é estrutural: o site não
// quebra com dado estranho e devolve ao app tudo o que recebeu. Campos que o site não usa
// (aba, ordemTarefas, lembretes, avisosDoDia...) ficam em "extras" e voltam intactos.

import type { DataIso, Hora } from './datas.ts';
import { ehDataIso, ehHora } from './datas.ts';
import { por } from './objeto.ts';

export const VERSAO_APP = 12;
export const NOME_LISTA_PADRAO = 'Minhas tarefas';
export const CORES_APP = [
  'amarelo',
  'laranja',
  'vermelho',
  'rosa',
  'lilas',
  'azul',
  'ciano',
  'verde',
  'neutro',
] as const;
export const COR_HABITO_PADRAO = 'azul';

export interface ItemRotina {
  id: string;
  tipo: 'secao' | 'item';
  texto: string;
  hora: Hora | null;
  habitoId: string | null;
}
export interface Rotina {
  id: string;
  nome: string;
  diasDaSemana: number[];
  itens: ItemRotina[];
}
export interface Habito {
  id: string;
  nome: string;
  cor: string;
  tipo: 'simnao' | 'numero';
  unidade: string | null;
  meta: number | null;
  arquivado: boolean;
  diasDaSemana: number[];
  lembrete: Hora | null;
}
export type Registro = 'feito' | 'pulado' | number;
export interface Lista {
  id: string;
  nome: string;
}
export interface Subtarefa {
  id: string;
  titulo: string;
  feita: boolean;
}
export interface Repeticao {
  cada: number;
  unidade: string;
}
export interface Tarefa {
  id: string;
  listaId: string;
  titulo: string;
  notas: string;
  prazo: DataIso | null;
  hora: Hora | null;
  repeticao: Repeticao | null;
  avisos: number[];
  estrela: boolean;
  feita: boolean;
  criadaEm: number;
  feitaEm: number | null;
  subtarefas: Subtarefa[];
}
export interface Pausa {
  id: string;
  nome: string;
  de: DataIso;
  ate: DataIso;
}
// Alarmes do app (não confundir com o Alarme de web.ts, que é só do site). O site guarda,
// junta e devolve; ainda não mostra nem edita. Toca em `hora` nos `dias` (0 é domingo); com
// `dias` vazio é "uma vez", em `data`. Só toca com o alarme e o grupo dele (se tiver) ligados.
export interface GrupoDeAlarme {
  id: string;
  nome: string;
  ligado: boolean;
}
export interface AlarmeDoApp {
  id: string;
  grupoId: string | null;
  rotulo: string;
  hora: Hora;
  dias: number[];
  data: DataIso | null;
  ligado: boolean;
}
export interface EstadoApp {
  versao: number;
  rotinas: Rotina[];
  rotinaAtiva: string | null;
  rotinaDoDiaEm: DataIso | null;
  marcasRotina: { data: DataIso | null; porRotina: Record<string, string[]> };
  habitos: Habito[];
  registros: Record<string, Record<DataIso, Registro>>;
  notasHabito: Record<string, Record<DataIso, string>>;
  pausas: Pausa[];
  listas: Lista[];
  listaAtiva: string;
  tarefas: Tarefa[];
  gruposDeAlarme: GrupoDeAlarme[];
  alarmes: AlarmeDoApp[];
  extras: Record<string, unknown>;
}

type Bruto = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Bruto => v !== null && typeof v === 'object' && !Array.isArray(v);
const texto = (v: unknown): string => (typeof v === 'string' ? v : '');
const textoOuNulo = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const horaOuNula = (v: unknown): Hora | null => (ehHora(v) ? v : null);
const dataOuNula = (v: unknown): DataIso | null => (ehDataIso(v) ? v : null);
// Number.isFinite não converte: só número finito passa, então não precisa checar o tipo antes.
const numeroOu = (v: unknown, padrao: number): number => (Number.isFinite(v) ? Number(v) : padrao);
// O item de `validos` igual a `v`, ou null. Comparar com === já descarta valor de outro tipo.
const dentre = (v: unknown, validos: Iterable<string>): string | null => [...validos].find((x) => x === v) ?? null;
const dias = (v: unknown): number[] =>
  Array.isArray(v) ? [...new Set(v.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];

// Itens de uma coleção que são objetos com id de texto, sem repetir id.
function comId(valor: unknown, nome: string, avisos: string[]): Bruto[] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  return valor.filter((item): item is Bruto => {
    const ok = ehObjeto(item) && typeof item['id'] === 'string' && item['id'] !== '' && !vistos.has(item['id']);
    if (ok) vistos.add(item['id'] as string);
    else avisos.push(`${nome}: item sem id válido ou repetido, ignorado`);
    return ok;
  });
}

// Ligação com hábito que não existe mais vira null, como no app.
const comoItemRotina = (i: Bruto, idsHabitos: ReadonlySet<string>): ItemRotina => ({
  id: i['id'] as string,
  tipo: i['tipo'] === 'secao' ? 'secao' : 'item',
  texto: texto(i['texto']),
  hora: horaOuNula(i['hora']),
  habitoId: dentre(i['habitoId'], idsHabitos),
});

const comoRotina = (r: Bruto, idsHabitos: ReadonlySet<string>, avisos: string[]): Rotina => ({
  id: r['id'] as string,
  nome: texto(r['nome']) || 'Rotina',
  diasDaSemana: dias(r['diasDaSemana']),
  itens: comId(r['itens'], 'itens de rotina', avisos).map((i) => comoItemRotina(i, idsHabitos)),
});

const comoHabito = (h: Bruto): Habito => {
  const numerico = h['tipo'] === 'numero';
  const diasHabito = dias(h['diasDaSemana']);
  return {
    id: h['id'] as string,
    nome: texto(h['nome']) || 'Hábito',
    cor: dentre(h['cor'], CORES_APP) ?? COR_HABITO_PADRAO,
    tipo: numerico ? 'numero' : 'simnao',
    unidade: numerico ? textoOuNulo(h['unidade']) : null,
    meta: numerico ? numeroOu(h['meta'], 1) : null,
    arquivado: h['arquivado'] === true,
    diasDaSemana: diasHabito.length ? diasHabito : [0, 1, 2, 3, 4, 5, 6],
    lembrete: horaOuNula(h['lembrete']),
  };
};

const comoSubtarefa = (s: Bruto): Subtarefa => ({
  id: s['id'] as string,
  titulo: texto(s['titulo']),
  feita: s['feita'] === true,
});

// As mesmas regras do app (repeticao.js e lembretes.js).
export const UNIDADES_REPETICAO = ['dia', 'semana', 'mes', 'ano'] as const;
export const MAXIMO_DE_INTERVALOS = 99;
export const MAXIMO_DE_ANTECEDENCIA = 30;

const comoRepeticao = (v: unknown): Repeticao | null => {
  if (!ehObjeto(v)) return null;
  const unidade = dentre(v['unidade'], UNIDADES_REPETICAO);
  const cada = Number(v['cada']);
  // Number.isInteger não converte: texto como '3' não passa.
  const cadaValido = Number.isInteger(v['cada']) && cada >= 1 && cada <= MAXIMO_DE_INTERVALOS;
  return unidade !== null && cadaValido ? { cada, unidade } : null;
};

// Dias inteiros de 1 a 30, sem repetir, em ordem.
const avisosDaTarefa = (v: unknown): number[] =>
  Array.isArray(v)
    ? [...new Set(v.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= MAXIMO_DE_ANTECEDENCIA))].sort(
        (a, b) => a - b,
      )
    : [];

function comoTarefa(t: Bruto, listaPadrao: string, idsListas: Set<string>, avisos: string[]): Tarefa {
  const listaId = dentre(t['listaId'], idsListas) ?? listaPadrao;
  const prazo = dataOuNula(t['prazo']);
  return {
    id: t['id'] as string,
    listaId,
    titulo: texto(t['titulo']) || 'Tarefa',
    notas: texto(t['notas']),
    prazo,
    hora: prazo ? horaOuNula(t['hora']) : null,
    repeticao: prazo ? comoRepeticao(t['repeticao']) : null,
    avisos: prazo ? avisosDaTarefa(t['avisos']) : [],
    estrela: t['estrela'] === true,
    feita: t['feita'] === true,
    criadaEm: numeroOu(t['criadaEm'], 0),
    feitaEm: typeof t['feitaEm'] === 'number' ? t['feitaEm'] : null,
    subtarefas: comId(t['subtarefas'], 'subtarefas', avisos).map(comoSubtarefa),
  };
}

const comoPausa = (p: Bruto): Pausa | null => {
  const de = dataOuNula(p['de']);
  const ate = dataOuNula(p['ate']);
  if (!de || !ate) return null;
  // Datas invertidas viram o intervalo certo, como o emOrdem do app.
  // sort() sem função compara como texto, e datas ISO ordenam como texto.
  const [inicio = de, fim = ate] = [de, ate].sort();
  return { id: p['id'] as string, nome: texto(p['nome']) || 'Pausa', de: inicio, ate: fim };
};

// Mapa habitoId -> dia -> valor, mantendo só dias válidos e valores aceitos.
function mapaPorDia<T>(valor: unknown, aceitar: (v: unknown) => v is T): Record<string, Record<DataIso, T>> {
  const saida: Record<string, Record<DataIso, T>> = {};
  if (!ehObjeto(valor)) return saida;
  for (const [habitoId, porDia] of Object.entries(valor)) {
    if (!ehObjeto(porDia)) continue;
    const limpo: Record<DataIso, T> = {};
    for (const [dia, v] of Object.entries(porDia)) if (ehDataIso(dia) && aceitar(v)) limpo[dia] = v;
    por(saida, habitoId, limpo);
  }
  return saida;
}

const ehRegistro = (v: unknown): v is Registro =>
  v === 'feito' || v === 'pulado' || (Number.isFinite(v) && Number(v) >= 0);
const ehTextoCheio = (v: unknown): v is string => typeof v === 'string' && v !== '';

function marcas(valor: unknown): EstadoApp['marcasRotina'] {
  const porRotina: Record<string, string[]> = {};
  if (!ehObjeto(valor)) return { data: null, porRotina };
  const bruto = valor['porRotina'];
  if (ehObjeto(bruto)) {
    for (const [id, ids] of Object.entries(bruto)) {
      if (!Array.isArray(ids)) continue;
      por(
        porRotina,
        id,
        ids.filter((x): x is string => typeof x === 'string'),
      );
    }
  }
  return { data: dataOuNula(valor['data']), porRotina };
}

const comoGrupoDeAlarme = (g: Bruto): GrupoDeAlarme => ({
  id: g['id'] as string,
  nome: texto(g['nome']) || 'Grupo',
  ligado: g['ligado'] !== false,
});

// Hora inválida descarta o alarme. O grupo que não ficou depois do saneamento vira null.
function alarmesDe(bruto: Bruto, idsGrupos: ReadonlySet<string>, avisos: string[]): AlarmeDoApp[] {
  return comId(bruto['alarmes'], 'alarmes', avisos).flatMap((a) => {
    const hora = horaOuNula(a['hora']);
    if (hora === null) {
      avisos.push('alarmes: hora inválida, alarme ignorado');
      return [];
    }
    const diasDoAlarme = dias(a['dias']);
    return {
      id: a['id'] as string,
      grupoId: dentre(a['grupoId'], idsGrupos),
      rotulo: texto(a['rotulo']),
      hora,
      dias: diasDoAlarme,
      data: diasDoAlarme.length === 0 ? dataOuNula(a['data']) : null,
      ligado: a['ligado'] !== false,
    };
  });
}

const CAMPOS = [
  'versao',
  'rotinas',
  'rotinaAtiva',
  'rotinaDoDiaEm',
  'marcasRotina',
  'habitos',
  'registros',
  'notasHabito',
  'pausas',
  'listas',
  'listaAtiva',
  'tarefas',
  'gruposDeAlarme',
  'alarmes',
];

// Sempre pelo menos uma lista: sem nenhuma, nasce a padrão.
function listasDe(bruto: Bruto, gerarId: () => string, avisos: string[]): [Lista, ...Lista[]] {
  const [primeira, ...resto] = comId(bruto['listas'], 'listas', avisos).map((l) => ({
    id: l['id'] as string,
    nome: texto(l['nome']) || 'Lista',
  }));
  return primeira ? [primeira, ...resto] : [{ id: gerarId(), nome: NOME_LISTA_PADRAO }];
}

// Estado do app a partir de dado não confiável. Devolve o estado e os avisos do que foi
// corrigido ou ignorado.
export function sanearApp(bruto: unknown, gerarId: () => string): { estado: EstadoApp; avisos: string[] } {
  const avisos: string[] = [];
  const b: Bruto = ehObjeto(bruto) ? bruto : {};
  const listas = listasDe(b, gerarId, avisos);
  const idsListas = new Set(listas.map((l) => l.id));
  const primeira = listas[0].id;
  const listaAtiva = b['listaAtiva'] === 'estrela' ? 'estrela' : (dentre(b['listaAtiva'], idsListas) ?? primeira);
  const extras: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(b)) if (!CAMPOS.includes(chave)) por(extras, chave, valor);
  const habitos = comId(b['habitos'], 'hábitos', avisos).map(comoHabito);
  const idsHabitos = new Set(habitos.map((h) => h.id));
  const rotinas = comId(b['rotinas'], 'rotinas', avisos).map((r) => comoRotina(r, idsHabitos, avisos));
  const rotinaAtiva = textoOuNulo(b['rotinaAtiva']);
  const gruposDeAlarme = comId(b['gruposDeAlarme'], 'grupos de alarme', avisos).map(comoGrupoDeAlarme);
  const alarmes = alarmesDe(b, new Set(gruposDeAlarme.map((g) => g.id)), avisos);
  const estado: EstadoApp = {
    versao: VERSAO_APP,
    rotinas,
    rotinaAtiva: rotinas.some((r) => r.id === rotinaAtiva) ? rotinaAtiva : null,
    rotinaDoDiaEm: dataOuNula(b['rotinaDoDiaEm']),
    marcasRotina: marcas(b['marcasRotina']),
    habitos,
    registros: mapaPorDia(b['registros'], ehRegistro),
    notasHabito: mapaPorDia(b['notasHabito'], ehTextoCheio),
    pausas: comId(b['pausas'], 'pausas', avisos).flatMap((p) => comoPausa(p) ?? []),
    listas,
    listaAtiva,
    tarefas: comId(b['tarefas'], 'tarefas', avisos).map((t) => comoTarefa(t, primeira, idsListas, avisos)),
    gruposDeAlarme,
    alarmes,
    extras,
  };
  return { estado, avisos };
}

export const estadoAppVazio = (gerarId: () => string): EstadoApp => sanearApp({}, gerarId).estado;

export type MotivoBackup = 'vazio' | 'ilegivel' | 'nao-e-backup' | 'versao-mais-nova';
export type ResultadoBackup = { ok: true; estado: EstadoApp; avisos: string[] } | { ok: false; motivo: MotivoBackup };

const COLECOES = ['rotinas', 'habitos', 'listas', 'tarefas'];

// Lê o texto do backup do app (o JSON que o app copia em Ajustes > Backup).
export function lerBackupApp(entrada: string, gerarId: () => string): ResultadoBackup {
  const bruto = entrada.trim();
  if (!bruto) return { ok: false, motivo: 'vazio' };
  let dados: unknown;
  try {
    dados = JSON.parse(bruto);
  } catch {
    // Texto que não é JSON: dados fica indefinido e cai em 'ilegivel' logo abaixo.
  }
  if (!ehObjeto(dados)) return { ok: false, motivo: 'ilegivel' };
  if (!COLECOES.some((c) => Array.isArray(dados[c]))) return { ok: false, motivo: 'nao-e-backup' };
  if (typeof dados['versao'] === 'number' && dados['versao'] > VERSAO_APP)
    return { ok: false, motivo: 'versao-mais-nova' };
  const { estado, avisos } = sanearApp(dados, gerarId);
  return { ok: true, estado, avisos };
}

// Texto que o app aceita em Ajustes > Restaurar: o estado com os extras de volta no lugar.
// O estado no formato plano do app: os extras de volta no lugar.
export function planoApp(estado: EstadoApp): Record<string, unknown> {
  const { extras, ...resto } = estado;
  return { ...extras, ...resto };
}

export const gerarBackupApp = (estado: EstadoApp): string => JSON.stringify(planoApp(estado));

// As quantidades da ponte. `alarmes` (os do app) só aparece quando há algum.
export function resumoApp(
  estado: EstadoApp,
): Record<'rotinas' | 'habitos' | 'registros' | 'listas' | 'tarefas', number> & { alarmes?: number } {
  return {
    rotinas: estado.rotinas.length,
    habitos: estado.habitos.length,
    registros: Object.values(estado.registros).reduce((n, porDia) => n + Object.keys(porDia).length, 0),
    listas: estado.listas.length,
    tarefas: estado.tarefas.length,
    ...(estado.alarmes.length > 0 ? { alarmes: estado.alarmes.length } : {}),
  };
}
