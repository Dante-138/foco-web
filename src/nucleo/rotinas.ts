// Rotinas do app Foco: criar, editar e executar checklists do dia. Funções puras: recebem o
// estado do app e devolvem um estado novo (ou o mesmo objeto, quando nada muda). O dia de hoje
// e a hora chegam por parâmetro. A semântica é a do app (rotina-do-dia, rotina-edicao,
// rotina-horario, rotina-ordem e ligacao, em www/js/nucleo).

import type { EstadoApp, Habito, ItemRotina, Registro, Rotina } from './app-foco.ts';
import { diaDaSemana, ehHora, minutosDoDia, type DataIso, type Hora } from './datas.ts';

export const LIMITES_ROTINA = { nome: 60, texto: 300, itens: 500 } as const;
export const NOME_ROTINA_PADRAO = 'Rotina';

const cortar = (texto: string, limite: number): string => texto.trim().slice(0, limite).trim();

const semChave = <T>(mapa: Record<string, T>, chave: string): Record<string, T> =>
  Object.fromEntries(Object.entries(mapa).filter(([k]) => k !== chave));

const diasValidos = (dias: readonly number[]): number[] =>
  [...new Set(dias.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);

// ------------------------------------------------------------------ rotinas

function mudarRotina(estado: EstadoApp, id: string, mudar: (rotina: Rotina) => Rotina): EstadoApp {
  const atual = estado.rotinas.find((r) => r.id === id);
  if (!atual) return estado;
  const nova = mudar(atual);
  if (nova === atual) return estado;
  return { ...estado, rotinas: estado.rotinas.map((r) => (r === atual ? nova : r)) };
}

const mudarItens = (estado: EstadoApp, id: string, mudar: (itens: ItemRotina[]) => ItemRotina[]): EstadoApp =>
  mudarRotina(estado, id, (r) => {
    const itens = mudar(r.itens);
    return itens === r.itens ? r : { ...r, itens };
  });

export const buscarRotina = (estado: EstadoApp, id: string | null): Rotina | null =>
  estado.rotinas.find((r) => r.id === id) ?? null;

// Rotina nova no fim da lista, já aberta. Nome em branco vira "Rotina".
export function criarRotina(estado: EstadoApp, nova: { id: string; nome: string }): EstadoApp {
  if (estado.rotinas.some((r) => r.id === nova.id)) return estado;
  const rotina: Rotina = {
    id: nova.id,
    nome: cortar(nova.nome, LIMITES_ROTINA.nome) || NOME_ROTINA_PADRAO,
    diasDaSemana: [],
    itens: [],
  };
  return { ...estado, rotinas: [...estado.rotinas, rotina], rotinaAtiva: rotina.id };
}

// Nome em branco não vale: a rotina fica como estava.
export function renomearRotina(estado: EstadoApp, id: string, nome: string): EstadoApp {
  const limpo = cortar(nome, LIMITES_ROTINA.nome);
  return limpo === '' ? estado : mudarRotina(estado, id, (r) => (r.nome === limpo ? r : { ...r, nome: limpo }));
}

// Tira a rotina e as marcas dela. Se era a aberta, abre a primeira que sobrar.
export function excluirRotina(estado: EstadoApp, id: string): EstadoApp {
  if (!estado.rotinas.some((r) => r.id === id)) return estado;
  const rotinas = estado.rotinas.filter((r) => r.id !== id);
  const porRotina = semChave(estado.marcasRotina.porRotina, id);
  return {
    ...estado,
    rotinas,
    rotinaAtiva: estado.rotinaAtiva === id ? (rotinas[0]?.id ?? null) : estado.rotinaAtiva,
    marcasRotina: { ...estado.marcasRotina, porRotina },
  };
}

export function selecionarRotina(estado: EstadoApp, id: string): EstadoApp {
  if (estado.rotinaAtiva === id || !estado.rotinas.some((r) => r.id === id)) return estado;
  return { ...estado, rotinaAtiva: id };
}

// Cada dia da semana fica com uma rotina só: os dias escolhidos saem das outras.
export function definirDiasRotina(estado: EstadoApp, id: string, dias: readonly number[]): EstadoApp {
  if (!estado.rotinas.some((r) => r.id === id)) return estado;
  const escolhidos = diasValidos(dias);
  return {
    ...estado,
    rotinas: estado.rotinas.map((r) => ({
      ...r,
      diasDaSemana: r.id === id ? escolhidos : r.diasDaSemana.filter((d) => !escolhidos.includes(d)),
    })),
  };
}

export function alternarDiaRotina(estado: EstadoApp, id: string, dia: number): EstadoApp {
  const rotina = buscarRotina(estado, id);
  if (!rotina) return estado;
  const dias = rotina.diasDaSemana.includes(dia)
    ? rotina.diasDaSemana.filter((d) => d !== dia)
    : [...rotina.diasDaSemana, dia];
  return definirDiasRotina(estado, id, dias);
}

const NOMES_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

// "todo dia", "seg a sex", "sáb e dom", "seg, qua e sex"; vazio sem dias.
export function descreverDias(dias: readonly number[]): string {
  if (dias.length === 7) return 'todo dia';
  if (dias.join() === '1,2,3,4,5') return 'seg a sex';
  if (dias.join() === '0,6') return 'sáb e dom';
  const nomes = dias.map((d) => NOMES_CURTOS[d] ?? '');
  const ultimo = nomes.pop();
  if (ultimo === undefined) return '';
  return nomes.length === 0 ? ultimo : `${nomes.join(', ')} e ${ultimo}`;
}

// A rotina do dia: a primeira que tem o dia da semana de "hoje".
export function rotinaDoDia(estado: EstadoApp, hoje: DataIso): Rotina | null {
  const semana = diaDaSemana(hoje);
  return estado.rotinas.find((r) => r.diasDaSemana.includes(semana)) ?? null;
}

// Abre a rotina do dia, uma vez por dia: depois disso, trocar à mão vale até o dia virar.
export function abrirRotinaDoDia(estado: EstadoApp, hoje: DataIso): EstadoApp {
  if (estado.rotinaDoDiaEm === hoje) return estado;
  const rotina = rotinaDoDia(estado, hoje);
  return { ...estado, rotinaDoDiaEm: hoje, rotinaAtiva: rotina ? rotina.id : estado.rotinaAtiva };
}

// -------------------------------------------------------------------- itens

export interface NovoItem {
  rotinaId: string;
  id: string;
  tipo: 'secao' | 'item';
  texto: string;
  hora?: Hora | null;
}

// No fim da rotina. Texto em branco, id repetido ou rotina cheia: nada muda.
export function adicionarItem(estado: EstadoApp, novo: NovoItem): EstadoApp {
  const texto = cortar(novo.texto, LIMITES_ROTINA.texto);
  if (texto === '') return estado;
  const ehItem = novo.tipo === 'item';
  const item: ItemRotina = {
    id: novo.id,
    tipo: novo.tipo,
    texto,
    hora: ehItem && ehHora(novo.hora) ? novo.hora : null,
    habitoId: null,
  };
  return mudarItens(estado, novo.rotinaId, (itens) =>
    itens.length >= LIMITES_ROTINA.itens || itens.some((i) => i.id === novo.id) ? itens : [...itens, item],
  );
}

export interface MudancaItem {
  texto?: string;
  hora?: Hora | null;
}

// Texto em branco e hora inválida são ignorados; seção não tem hora.
export function editarItem(
  estado: EstadoApp,
  ref: { rotinaId: string; itemId: string },
  mudanca: MudancaItem,
): EstadoApp {
  const texto = mudanca.texto === undefined ? '' : cortar(mudanca.texto, LIMITES_ROTINA.texto);
  return mudarItens(estado, ref.rotinaId, (itens) => {
    const alvo = itens.find((i) => i.id === ref.itemId);
    if (!alvo) return itens;
    const horaValida = mudanca.hora === null || ehHora(mudanca.hora);
    const novo: ItemRotina = {
      ...alvo,
      texto: texto === '' ? alvo.texto : texto,
      hora: alvo.tipo === 'item' && mudanca.hora !== undefined && horaValida ? mudanca.hora : alvo.hora,
    };
    if (novo.texto === alvo.texto && novo.hora === alvo.hora) return itens;
    return itens.map((i) => (i === alvo ? novo : i));
  });
}

export interface Bloco {
  secao: ItemRotina | null;
  itens: ItemRotina[];
}

// Cada seção com os itens que vêm depois dela; os itens antes da primeira seção ficam num
// bloco sem seção.
export function emBlocos(itens: readonly ItemRotina[]): Bloco[] {
  const blocos: Bloco[] = [];
  let atual: Bloco | null = null;
  for (const item of itens) {
    if (item.tipo === 'secao') {
      atual = { secao: item, itens: [] };
      blocos.push(atual);
    } else {
      if (!atual) {
        atual = { secao: null, itens: [] };
        blocos.push(atual);
      }
      atual.itens.push(item);
    }
  }
  return blocos;
}

function moverSecao(itens: ItemRotina[], id: string, direcao: -1 | 1): ItemRotina[] {
  const blocos = emBlocos(itens);
  const soltos = blocos[0]?.secao === null ? blocos.splice(0, 1).flatMap((b) => b.itens) : [];
  const de = blocos.findIndex((b) => b.secao?.id === id);
  const para = de + direcao;
  const movido = blocos[de];
  if (!movido || para < 0 || para >= blocos.length) return itens;
  blocos.splice(de, 1);
  blocos.splice(para, 0, movido);
  return [...soltos, ...blocos.flatMap((b) => [b.secao, ...b.itens]).filter((i) => i !== null)];
}

// Item: troca de lugar com o vizinho (cruza o título da seção). Seção: leva o bloco inteiro
// para antes ou depois da seção vizinha.
export function moverItem(estado: EstadoApp, ref: { rotinaId: string; itemId: string }, direcao: -1 | 1): EstadoApp {
  return mudarItens(estado, ref.rotinaId, (itens) => {
    const posicao = itens.findIndex((i) => i.id === ref.itemId);
    const alvo = itens[posicao];
    if (!alvo) return itens;
    if (alvo.tipo === 'secao') return moverSecao(itens, alvo.id, direcao);
    const vizinho = itens[posicao + direcao];
    if (!vizinho) return itens;
    const novos = [...itens];
    novos[posicao] = vizinho;
    novos[posicao + direcao] = alvo;
    return novos;
  });
}

// Tira o item e a marca dele no dia. Excluir uma seção não leva os itens dela: eles passam
// para a seção de cima.
export function excluirItem(estado: EstadoApp, ref: { rotinaId: string; itemId: string }): EstadoApp {
  const rotina = buscarRotina(estado, ref.rotinaId);
  if (!rotina?.itens.some((i) => i.id === ref.itemId)) return estado;
  const sem = mudarItens(estado, ref.rotinaId, (itens) => itens.filter((i) => i.id !== ref.itemId));
  const marcas = sem.marcasRotina.porRotina[ref.rotinaId];
  if (!marcas?.includes(ref.itemId)) return sem;
  const porRotina = { ...sem.marcasRotina.porRotina, [ref.rotinaId]: marcas.filter((m) => m !== ref.itemId) };
  return { ...sem, marcasRotina: { ...sem.marcasRotina, porRotina } };
}

// Liga o item a um hábito (marcar o item marca o hábito) ou desliga com null. Só item vale, e
// o hábito tem que existir.
export function ligarItem(
  estado: EstadoApp,
  ref: { rotinaId: string; itemId: string },
  habitoId: string | null,
): EstadoApp {
  if (habitoId !== null && !estado.habitos.some((x) => x.id === habitoId)) return estado;
  return mudarItens(estado, ref.rotinaId, (itens) => {
    const alvo = itens.find((i) => i.id === ref.itemId);
    if (alvo?.tipo !== 'item' || alvo.habitoId === habitoId) return itens;
    return itens.map((i) => (i === alvo ? { ...alvo, habitoId } : i));
  });
}

// ------------------------------------------------------------ marcas do dia

// Ids marcados hoje na rotina, na ordem em que foram marcados. As marcas de outro dia não valem.
export const marcasDoDia = (estado: EstadoApp, rotinaId: string, hoje: DataIso): string[] =>
  estado.marcasRotina.data === hoje ? (estado.marcasRotina.porRotina[rotinaId] ?? []) : [];

// Novo valor do registro do dia do hábito quando um item ligado a ele é marcado ou desmarcado
// (ligacao.js). null deixa o dia sem registro. Dia pulado só é desfeito por uma marca nova.
export function registroAposItem(
  habito: Pick<Habito, 'tipo'>,
  atual: Registro | undefined,
  marcou: boolean,
  outrosMarcados: number,
): Registro | null {
  const semMudar = atual ?? null;
  if (habito.tipo === 'numero') {
    if (!marcou && typeof atual !== 'number') return semMudar;
    const novo = (typeof atual === 'number' ? atual : 0) + (marcou ? 1 : -1);
    return novo > 0 ? novo : null;
  }
  if (marcou) return 'feito';
  if (outrosMarcados > 0 || atual !== 'feito') return semMudar;
  return null;
}

// Quantos outros itens ligados ao mesmo hábito estão marcados hoje, em qualquer rotina.
function outrosMarcadosDoHabito(estado: EstadoApp, item: ItemRotina): number {
  let quantos = 0;
  for (const rotina of estado.rotinas) {
    const marcadas = estado.marcasRotina.porRotina[rotina.id] ?? [];
    for (const outro of rotina.itens) {
      if (outro.id !== item.id && outro.habitoId === item.habitoId && marcadas.includes(outro.id)) quantos += 1;
    }
  }
  return quantos;
}

function acertarHabito(estado: EstadoApp, item: ItemRotina, marcou: boolean, hoje: DataIso): EstadoApp {
  const habito = estado.habitos.find((x) => x.id === item.habitoId);
  if (!habito) return estado;
  const doHabito = estado.registros[habito.id] ?? {};
  const atual = doHabito[hoje];
  const outrosDias = semChave(doHabito, hoje);
  const novo = registroAposItem(habito, atual, marcou, outrosMarcadosDoHabito(estado, item));
  const dias = novo === null ? outrosDias : { ...outrosDias, [hoje]: novo };
  const outros = semChave(estado.registros, habito.id);
  const registros = Object.keys(dias).length === 0 ? outros : { ...outros, [habito.id]: dias };
  return { ...estado, registros };
}

export interface Marcacao {
  rotinaId: string;
  itemId: string;
  marcado: boolean;
  hoje: DataIso;
}

// Marca ou desmarca um item no dia. As marcas de outro dia zeram; item ligado a hábito acerta
// o registro de hoje do hábito. Seção não se marca.
export function marcarItem(estado: EstadoApp, marcacao: Marcacao): EstadoApp {
  const item = buscarRotina(estado, marcacao.rotinaId)?.itens.find((i) => i.id === marcacao.itemId);
  if (item?.tipo !== 'item') return estado;
  const atuais = marcasDoDia(estado, marcacao.rotinaId, marcacao.hoje);
  if (atuais.includes(item.id) === marcacao.marcado) return estado;
  const novas = marcacao.marcado ? [...atuais, item.id] : atuais.filter((m) => m !== item.id);
  const base = estado.marcasRotina.data === marcacao.hoje ? estado.marcasRotina.porRotina : {};
  const marcado: EstadoApp = {
    ...estado,
    marcasRotina: { data: marcacao.hoje, porRotina: { ...base, [marcacao.rotinaId]: novas } },
  };
  return acertarHabito(marcado, item, marcacao.marcado, marcacao.hoje);
}

export interface Progresso {
  total: number;
  feitos: number;
  percentual: number;
}

// Itens (sem as seções) marcados hoje sobre o total da rotina.
export function progressoDoDia(estado: EstadoApp, rotinaId: string, hoje: DataIso): Progresso {
  const itens = buscarRotina(estado, rotinaId)?.itens.filter((i) => i.tipo === 'item') ?? [];
  const marcadas = marcasDoDia(estado, rotinaId, hoje);
  const feitos = itens.filter((i) => marcadas.includes(i.id)).length;
  return {
    total: itens.length,
    feitos,
    percentual: itens.length === 0 ? 0 : Math.round((feitos / itens.length) * 100),
  };
}

// --------------------------------------------------------- ordem e horário

// Verdadeiro (padrão): o item marcado vai para o fim da seção, na área de marcados.
export const marcadosNoFim = (estado: EstadoApp): boolean => estado.extras['marcadosNoFim'] !== false;

export interface Areas {
  pendentes: Bloco[];
  marcados: Bloco[];
}

// Como a execução mostra a rotina: blocos com o que falta e blocos com o que já foi marcado
// (o nome da seção se repete). Com a opção desligada, tudo fica em "pendentes".
export function emAreas(itens: readonly ItemRotina[], marcadas: readonly string[], noFim: boolean): Areas {
  const blocos = emBlocos(itens);
  if (!noFim) return { pendentes: blocos, marcados: [] };
  const pendentes: Bloco[] = [];
  const marcados: Bloco[] = [];
  for (const { secao, itens: doBloco } of blocos) {
    const faltam = doBloco.filter((i) => !marcadas.includes(i.id));
    const feitos = doBloco.filter((i) => marcadas.includes(i.id));
    if (faltam.length > 0 || feitos.length === 0) pendentes.push({ secao, itens: faltam });
    if (feitos.length > 0) marcados.push({ secao, itens: feitos });
  }
  return { pendentes, marcados };
}

export interface Horario {
  atual: ItemRotina | null;
  atualFeito: boolean;
  proximo: ItemRotina | null;
  faltam: number | null;
  atrasados: number;
}

// Onde o relógio está na rotina: o item cujo horário já chegou (o mais tarde deles) e o
// próximo que ainda não chegou. Só itens com hora entram. "atrasados" conta os itens de hora
// anterior à do atual que seguem sem marca.
interface ComHora {
  item: ItemRotina;
  hora: Hora;
}

function localizar(comHora: readonly ComHora[], hora: Hora): { atual: ComHora | null; proximo: ComHora | null } {
  let atual: ComHora | null = null;
  let proximo: ComHora | null = null;
  for (const candidato of comHora) {
    if (candidato.hora <= hora) {
      if (!atual || candidato.hora >= atual.hora) atual = candidato;
    } else if (!proximo || candidato.hora < proximo.hora) proximo = candidato;
  }
  return { atual, proximo };
}

export function horarioDaRotina(itens: readonly ItemRotina[], marcadas: readonly string[], hora: Hora): Horario {
  const comHora = itens.flatMap((item): ComHora[] =>
    item.tipo === 'item' && item.hora !== null ? [{ item, hora: item.hora }] : [],
  );
  const { atual, proximo } = localizar(comHora, hora);
  const limite = atual?.hora ?? '';
  return {
    atual: atual?.item ?? null,
    atualFeito: atual !== null && marcadas.includes(atual.item.id),
    proximo: proximo?.item ?? null,
    faltam: proximo ? minutosDoDia(proximo.hora) - minutosDoDia(hora) : null,
    atrasados: atual ? comHora.filter((c) => c.hora < limite && !marcadas.includes(c.item.id)).length : 0,
  };
}

// "em 40 min", "em 1 h", "em 2 h 05".
export function emQuanto(minutos: number): string {
  if (minutos < 60) return `em ${minutos} min`;
  const resto = minutos % 60;
  return `em ${Math.floor(minutos / 60)} h${resto === 0 ? '' : ` ${String(resto).padStart(2, '0')}`}`;
}
