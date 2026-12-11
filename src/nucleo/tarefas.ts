// Tarefas e listas sobre o formato do app Foco v11. Funções puras: recebem o estado e
// devolvem um estado novo (o mesmo objeto quando nada muda). Hoje, agora e ids chegam por
// parâmetro. A semântica de repetição, subtarefas e prazos segue o app (repeticao.js,
// subtarefas.js, prazos.js).

import { diferencaDias, ehDataIso, ehHora, formatarCurto, paraIso, somarDias } from './datas.ts';
import type { DataIso, Hora } from './datas.ts';
import type { EstadoApp, Repeticao, Subtarefa, Tarefa } from './app-foco.ts';

export const VISAO_ESTRELA = 'estrela';
export const UNIDADES_REPETICAO = ['dia', 'semana', 'mes', 'ano'] as const;
export const MAXIMO_REPETICAO = 99;
export const LIMITE_SUBTAREFAS = 30;
export const LIMITE_TITULO = 200;
export const LIMITE_NOTAS = 2000;
export const LIMITE_NOME_LISTA = 40;

export type Ordem = 'data' | 'estrela' | 'titulo' | 'criacao';
export const ORDENS: readonly { valor: Ordem; rotulo: string }[] = [
  { valor: 'data', rotulo: 'Data' },
  { valor: 'estrela', rotulo: 'Estrela' },
  { valor: 'titulo', rotulo: 'Título' },
  { valor: 'criacao', rotulo: 'Criação' },
];

export interface GrupoTarefas {
  chave: 'atrasadas' | 'hoje' | 'amanha' | 'semana' | 'depois' | 'sem-data';
  rotulo: string;
  tarefas: Tarefa[];
}

export interface NovaTarefa {
  id: string;
  titulo: string;
  listaId?: string;
  prazo?: DataIso | null;
  hora?: Hora | null;
  notas?: string;
  estrela?: boolean;
}

export type MudancaTarefa = Partial<
  Pick<Tarefa, 'titulo' | 'notas' | 'prazo' | 'hora' | 'repeticao' | 'estrela' | 'listaId'>
>;

export interface OpcoesConclusao {
  agora: number;
  hoje: DataIso;
  proximoId: string;
  gerarId: () => string;
}

const aparar = (valor: string, limite: number): string => valor.trim().slice(0, limite).trim();

// ---------------------------------------------------------------- repetição

export function repeticaoValida(valor: Repeticao | null): valor is Repeticao {
  return (
    valor !== null &&
    (UNIDADES_REPETICAO as readonly string[]).includes(valor.unidade) &&
    Number.isInteger(valor.cada) &&
    valor.cada >= 1 &&
    valor.cada <= MAXIMO_REPETICAO
  );
}

// Soma meses mantendo o dia; em mês mais curto fica no último dia (31/01 + 1 mês = 28/02).
function somarMeses(iso: DataIso, meses: number): DataIso {
  const [a, m, d] = iso.split('-').map(Number) as [number, number, number];
  const total = a * 12 + (m - 1) + meses;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return paraIso(ano, mes, Math.min(d, ultimo));
}

function umPasso(iso: DataIso, { cada, unidade }: Repeticao): DataIso {
  if (unidade === 'dia') return somarDias(iso, cada);
  if (unidade === 'semana') return somarDias(iso, cada * 7);
  if (unidade === 'mes') return somarMeses(iso, cada);
  return somarMeses(iso, cada * 12);
}

// Próxima ocorrência: anda de intervalo em intervalo a partir do prazo e para na primeira
// data que não ficou para trás de "dia".
export function proximaData(prazo: DataIso, repeticao: Repeticao, dia: DataIso): DataIso {
  let proxima = umPasso(prazo, repeticao);
  while (proxima < dia) proxima = umPasso(proxima, repeticao);
  return proxima;
}

const NOMES_REPETICAO: Record<string, [string, string]> = {
  dia: ['todo dia', 'dias'],
  semana: ['toda semana', 'semanas'],
  mes: ['todo mês', 'meses'],
  ano: ['todo ano', 'anos'],
};

export function descreverRepeticao({ cada, unidade }: Repeticao): string {
  const [um, varios] = NOMES_REPETICAO[unidade] ?? ['', unidade];
  return cada === 1 ? um : `a cada ${String(cada)} ${varios}`;
}

// ---------------------------------------------------------------- consultas

export const tarefaPorId = (estado: EstadoApp, id: string): Tarefa | undefined =>
  estado.tarefas.find((t) => t.id === id);

export function textoProgresso(subtarefas: readonly Subtarefa[]): string {
  if (subtarefas.length === 0) return '';
  const feitas = subtarefas.filter((s) => s.feita).length;
  return `${String(feitas)} de ${String(subtarefas.length)} ${subtarefas.length === 1 ? 'subtarefa' : 'subtarefas'}`;
}

// "Hoje", "Amanhã", "Ontem" ou "qua, 10/12".
export function rotuloPrazo(prazo: DataIso, hoje: DataIso): string {
  const n = diferencaDias(hoje, prazo);
  if (n === 0) return 'Hoje';
  if (n === 1) return 'Amanhã';
  if (n === -1) return 'Ontem';
  return formatarCurto(prazo);
}

// Tarefas da visão escolhida: uma lista ou "estrela" (todas as pendentes com estrela).
export function tarefasDaVisao(estado: EstadoApp, visao: string): Tarefa[] {
  if (visao === VISAO_ESTRELA) return estado.tarefas.filter((t) => t.estrela);
  return estado.tarefas.filter((t) => t.listaId === visao);
}

export const pendentes = (tarefas: readonly Tarefa[]): Tarefa[] => tarefas.filter((t) => !t.feita);

// Concluídas, a mais recente primeiro.
export const concluidas = (tarefas: readonly Tarefa[]): Tarefa[] =>
  tarefas.filter((t) => t.feita).sort((a, b) => (b.feitaEm ?? 0) - (a.feitaEm ?? 0));

export interface Contagens {
  porLista: Record<string, number>;
  estrela: number;
}

// Pendentes por lista e pendentes com estrela.
export function contagens(estado: EstadoApp): Contagens {
  const porLista: Record<string, number> = {};
  for (const lista of estado.listas) porLista[lista.id] = 0;
  let estrela = 0;
  for (const t of estado.tarefas) {
    if (t.feita) continue;
    porLista[t.listaId] = (porLista[t.listaId] ?? 0) + 1;
    if (t.estrela) estrela += 1;
  }
  return { porLista, estrela };
}

const semAcento = (texto: string): string => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Busca por texto no título, nas notas e nas subtarefas, sem diferenciar acento nem caixa.
export function buscarTarefas(tarefas: readonly Tarefa[], consulta: string): Tarefa[] {
  const termo = semAcento(consulta.trim());
  if (termo === '') return [...tarefas];
  return tarefas.filter((t) =>
    [t.titulo, t.notas, ...t.subtarefas.map((s) => s.titulo)].some((campo) => semAcento(campo).includes(termo)),
  );
}

// ---------------------------------------------------------------- ordem e grupos

function porHora(a: Tarefa, b: Tarefa): number {
  if (a.hora !== null && b.hora !== null) return a.hora.localeCompare(b.hora);
  if (a.hora !== null) return -1;
  if (b.hora !== null) return 1;
  return 0;
}

// Com prazo primeiro (o mais próximo no topo, horário no mesmo dia), depois as sem data.
export function porPrazo(a: Tarefa, b: Tarefa): number {
  if (a.prazo !== null && b.prazo !== null) {
    return a.prazo.localeCompare(b.prazo) || porHora(a, b) || a.criadaEm - b.criadaEm;
  }
  if (a.prazo !== null) return -1;
  if (b.prazo !== null) return 1;
  return a.criadaEm - b.criadaEm;
}

const alfabetica = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

export function ordenarTarefas(tarefas: readonly Tarefa[], ordem: Ordem): Tarefa[] {
  const copia = [...tarefas];
  if (ordem === 'estrela') return copia.sort((a, b) => Number(b.estrela) - Number(a.estrela) || porPrazo(a, b));
  if (ordem === 'titulo') {
    return copia.sort((a, b) => alfabetica.compare(a.titulo, b.titulo) || a.criadaEm - b.criadaEm);
  }
  if (ordem === 'criacao') return copia.sort((a, b) => b.criadaEm - a.criadaEm);
  return copia.sort(porPrazo);
}

const ROTULOS_GRUPO: Record<GrupoTarefas['chave'], string> = {
  atrasadas: 'Atrasadas',
  hoje: 'Hoje',
  amanha: 'Amanhã',
  semana: 'Próximos 7 dias',
  depois: 'Depois',
  'sem-data': 'Sem data',
};

function chaveDoGrupo(prazo: DataIso | null, hoje: DataIso): GrupoTarefas['chave'] {
  if (prazo === null) return 'sem-data';
  const n = diferencaDias(hoje, prazo);
  if (n < 0) return 'atrasadas';
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanha';
  return n <= 7 ? 'semana' : 'depois';
}

// Grupos por prazo na ordem de exibição, sem os vazios. Dentro de cada grupo, por prazo.
export function agruparPorPrazo(tarefas: readonly Tarefa[], hoje: DataIso): GrupoTarefas[] {
  const grupos = new Map<GrupoTarefas['chave'], Tarefa[]>();
  for (const t of [...tarefas].sort(porPrazo)) {
    const chave = chaveDoGrupo(t.prazo, hoje);
    grupos.set(chave, [...(grupos.get(chave) ?? []), t]);
  }
  return (Object.keys(ROTULOS_GRUPO) as GrupoTarefas['chave'][]).flatMap((chave) => {
    const lista = grupos.get(chave);
    return lista ? [{ chave, rotulo: ROTULOS_GRUPO[chave], tarefas: lista }] : [];
  });
}

// ---------------------------------------------------------------- tarefas

const trocarTarefas = (estado: EstadoApp, tarefas: Tarefa[]): EstadoApp => ({ ...estado, tarefas });

function mudarTarefa(estado: EstadoApp, id: string, mudar: (t: Tarefa) => Tarefa): EstadoApp {
  if (!tarefaPorId(estado, id)) return estado;
  return trocarTarefas(
    estado,
    estado.tarefas.map((t) => (t.id === id ? mudar(t) : t)),
  );
}

const listaExiste = (estado: EstadoApp, id: string | undefined): id is string =>
  id !== undefined && estado.listas.some((l) => l.id === id);

// Prazo, hora, repetição e avisos só existem juntos: sem prazo, os outros somem.
function normalizarPrazo(t: Tarefa): Tarefa {
  if (t.prazo !== null) {
    return {
      ...t,
      hora: ehHora(t.hora) ? t.hora : null,
      repeticao: repeticaoValida(t.repeticao) ? { cada: t.repeticao.cada, unidade: t.repeticao.unidade } : null,
    };
  }
  return { ...t, hora: null, repeticao: null, avisos: [] };
}

export function criarTarefa(estado: EstadoApp, nova: NovaTarefa, agora: number): EstadoApp {
  const titulo = aparar(nova.titulo, LIMITE_TITULO);
  if (titulo === '' || tarefaPorId(estado, nova.id)) return estado;
  const prazo = nova.prazo !== undefined && ehDataIso(nova.prazo) ? nova.prazo : null;
  const listaPadrao = estado.listas.find((l) => l.id === estado.listaAtiva) ?? estado.listas[0];
  const tarefa = normalizarPrazo({
    id: nova.id,
    listaId: listaExiste(estado, nova.listaId) ? nova.listaId : (listaPadrao?.id ?? ''),
    titulo,
    notas: aparar(nova.notas ?? '', LIMITE_NOTAS),
    prazo,
    hora: nova.hora ?? null,
    repeticao: null,
    avisos: [],
    estrela: nova.estrela === true,
    feita: false,
    criadaEm: agora,
    feitaEm: null,
    subtarefas: [],
  });
  return trocarTarefas(estado, [...estado.tarefas, tarefa]);
}

export function editarTarefa(estado: EstadoApp, id: string, mudanca: MudancaTarefa): EstadoApp {
  return mudarTarefa(estado, id, (t) => {
    const titulo = mudanca.titulo === undefined ? '' : aparar(mudanca.titulo, LIMITE_TITULO);
    const prazo =
      mudanca.prazo === undefined || (mudanca.prazo !== null && !ehDataIso(mudanca.prazo)) ? t.prazo : mudanca.prazo;
    return normalizarPrazo({
      ...t,
      titulo: titulo === '' ? t.titulo : titulo,
      notas: mudanca.notas === undefined ? t.notas : aparar(mudanca.notas, LIMITE_NOTAS),
      prazo,
      hora: mudanca.hora === undefined ? t.hora : mudanca.hora,
      repeticao: mudanca.repeticao === undefined ? t.repeticao : mudanca.repeticao,
      estrela: mudanca.estrela ?? t.estrela,
      listaId: listaExiste(estado, mudanca.listaId) ? mudanca.listaId : t.listaId,
    });
  });
}

export const alternarEstrela = (estado: EstadoApp, id: string): EstadoApp =>
  mudarTarefa(estado, id, (t) => ({ ...t, estrela: !t.estrela }));

export const moverTarefa = (estado: EstadoApp, id: string, listaId: string): EstadoApp =>
  editarTarefa(estado, id, { listaId });

// Conclui. Tarefa que repete deixa a próxima ocorrência logo depois dela (mesmos dados,
// subtarefas por fazer com ids novos) e a concluída perde a repetição, como no app.
export function concluirTarefa(estado: EstadoApp, id: string, opcoes: OpcoesConclusao): EstadoApp {
  const indice = estado.tarefas.findIndex((t) => t.id === id);
  const original = estado.tarefas[indice];
  if (!original || original.feita) return estado;
  const concluida: Tarefa = { ...original, feita: true, feitaEm: opcoes.agora, repeticao: null };
  const proxima: Tarefa[] =
    original.repeticao && original.prazo
      ? [
          {
            ...original,
            id: opcoes.proximoId,
            prazo: proximaData(original.prazo, original.repeticao, opcoes.hoje),
            avisos: [...original.avisos],
            feita: false,
            feitaEm: null,
            criadaEm: opcoes.agora,
            subtarefas: original.subtarefas.map((s) => ({ id: opcoes.gerarId(), titulo: s.titulo, feita: false })),
          },
        ]
      : [];
  return trocarTarefas(estado, [
    ...estado.tarefas.slice(0, indice),
    concluida,
    ...proxima,
    ...estado.tarefas.slice(indice + 1),
  ]);
}

export const reabrirTarefa = (estado: EstadoApp, id: string): EstadoApp =>
  mudarTarefa(estado, id, (t) => ({ ...t, feita: false, feitaEm: null }));

// Desfaz concluirTarefa: reabre, devolve a repetição e tira a próxima ocorrência criada.
export function desfazerConclusao(
  estado: EstadoApp,
  desfazer: { id: string; repeticao: Repeticao | null; proximoId: string },
): EstadoApp {
  const reaberta = mudarTarefa(estado, desfazer.id, (t) => ({
    ...t,
    feita: false,
    feitaEm: null,
    repeticao: desfazer.repeticao,
  }));
  return trocarTarefas(
    reaberta,
    reaberta.tarefas.filter((t) => t.id !== desfazer.proximoId),
  );
}

export const excluirTarefa = (estado: EstadoApp, id: string): EstadoApp =>
  tarefaPorId(estado, id)
    ? trocarTarefas(
        estado,
        estado.tarefas.filter((t) => t.id !== id),
      )
    : estado;

// Devolve uma tarefa excluída ao lugar onde estava (Desfazer da exclusão).
export function restaurarTarefa(estado: EstadoApp, tarefa: Tarefa, indice: number): EstadoApp {
  if (tarefaPorId(estado, tarefa.id)) return estado;
  const lista = listaExiste(estado, tarefa.listaId) ? tarefa.listaId : (estado.listas[0]?.id ?? tarefa.listaId);
  const posicao = Math.max(0, Math.min(indice, estado.tarefas.length));
  return trocarTarefas(estado, [
    ...estado.tarefas.slice(0, posicao),
    { ...tarefa, listaId: lista },
    ...estado.tarefas.slice(posicao),
  ]);
}

// ---------------------------------------------------------------- subtarefas

function mudarSubtarefas(estado: EstadoApp, id: string, mudar: (s: Subtarefa[]) => Subtarefa[]): EstadoApp {
  return mudarTarefa(estado, id, (t) => ({ ...t, subtarefas: mudar(t.subtarefas) }));
}

export function adicionarSubtarefa(
  estado: EstadoApp,
  tarefaId: string,
  nova: { id: string; titulo: string },
): EstadoApp {
  const titulo = aparar(nova.titulo, LIMITE_TITULO);
  const tarefa = tarefaPorId(estado, tarefaId);
  if (titulo === '' || !tarefa || tarefa.subtarefas.length >= LIMITE_SUBTAREFAS) return estado;
  if (tarefa.subtarefas.some((s) => s.id === nova.id)) return estado;
  return mudarSubtarefas(estado, tarefaId, (lista) => [...lista, { id: nova.id, titulo, feita: false }]);
}

const mudarUmaSubtarefa = (
  estado: EstadoApp,
  ids: { tarefaId: string; subId: string },
  mudar: (s: Subtarefa) => Subtarefa,
): EstadoApp => mudarSubtarefas(estado, ids.tarefaId, (lista) => lista.map((s) => (s.id === ids.subId ? mudar(s) : s)));

export const alternarSubtarefa = (estado: EstadoApp, tarefaId: string, subId: string): EstadoApp =>
  mudarUmaSubtarefa(estado, { tarefaId, subId }, (s) => ({ ...s, feita: !s.feita }));

export function renomearSubtarefa(estado: EstadoApp, tarefaId: string, subId: string, titulo: string): EstadoApp {
  const novo = aparar(titulo, LIMITE_TITULO);
  if (novo === '') return estado;
  return mudarUmaSubtarefa(estado, { tarefaId, subId }, (s) => ({ ...s, titulo: novo }));
}

export const excluirSubtarefa = (estado: EstadoApp, tarefaId: string, subId: string): EstadoApp =>
  mudarSubtarefas(estado, tarefaId, (lista) => lista.filter((s) => s.id !== subId));

// ---------------------------------------------------------------- listas

export function criarLista(estado: EstadoApp, nova: { id: string; nome: string }): EstadoApp {
  const nome = aparar(nova.nome, LIMITE_NOME_LISTA);
  if (nome === '' || listaExiste(estado, nova.id)) return estado;
  return { ...estado, listas: [...estado.listas, { id: nova.id, nome }] };
}

export function renomearLista(estado: EstadoApp, id: string, nome: string): EstadoApp {
  const novo = aparar(nome, LIMITE_NOME_LISTA);
  if (novo === '' || !listaExiste(estado, id)) return estado;
  return { ...estado, listas: estado.listas.map((l) => (l.id === id ? { ...l, nome: novo } : l)) };
}

// Exclui a lista e as tarefas dela. A última lista não se exclui: o app nunca fica sem lista.
export function excluirLista(estado: EstadoApp, id: string): EstadoApp {
  if (!listaExiste(estado, id) || estado.listas.length <= 1) return estado;
  const listas = estado.listas.filter((l) => l.id !== id);
  return {
    ...estado,
    listas,
    tarefas: estado.tarefas.filter((t) => t.listaId !== id),
    // reduceRight termina na primeira lista restante (sempre existe: havia mais de uma)
    listaAtiva: estado.listaAtiva === id ? listas.reduceRight((_, l) => l.id, estado.listaAtiva) : estado.listaAtiva,
  };
}

// Visão aberta: uma lista existente ou "estrela". Valor inválido não muda nada.
export function escolherVisao(estado: EstadoApp, visao: string): EstadoApp {
  if (visao === estado.listaAtiva || (visao !== VISAO_ESTRELA && !listaExiste(estado, visao))) return estado;
  return { ...estado, listaAtiva: visao };
}
