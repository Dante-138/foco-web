// Sincronia entre aparelhos pelo Drive. É o algoritmo do app Foco (www/js/nucleo/mesclar.js,
// branch feat/sync-merge) em TypeScript, com os mesmos caminhos para os dados do app: os dois
// lados leem e gravam o mesmo arquivo.
//
// O estado vira "pedaços" independentes, cada um com um caminho (texto JSON de uma lista) e o
// conteúdo em texto JSON:
//   ["item", coleção, id]            um item inteiro de uma coleção (tarefa, hábito, nota...)
//   ["ordem", coleção]               a ordem dos ids da coleção
//   ["celula", mapa, dono, dia]      um dia de registros ou de notasHabito
//   ["entrada", dicionário, chave]   uma entrada de um dicionário do site (diário, revisões)
//   ["pref", chave]                  cada preferência que vale nos dois aparelhos
// Cada pedaço tem um carimbo (ms da última mudança). Pedaço apagado fica só com o carimbo (a
// lápide). Na junção, por caminho, vence o carimbo mais novo.

export interface Esquema {
  colecoes: readonly string[];
  mapas: readonly string[];
  dicionarios: readonly string[];
  locais: readonly string[]; // o que é só da tela deste aparelho e não viaja
}

export const ESQUEMA_APP: Esquema = {
  colecoes: ['rotinas', 'habitos', 'pausas', 'listas', 'tarefas'],
  mapas: ['registros', 'notasHabito'],
  dicionarios: [],
  locais: ['versao', 'aba', 'listaAtiva', 'rotinaAtiva', 'rotinaDoDiaEm'],
};

export const ESQUEMA_WEB: Esquema = {
  colecoes: ['notas', 'eventos', 'metas', 'alarmes', 'sessoesFoco'],
  mapas: [],
  dicionarios: ['diario', 'revisoes'],
  locais: ['versao'],
};

export type Pedacos = Map<string, string>;
export type Carimbos = Record<string, unknown>;
export interface Copia {
  pedacos: Pedacos;
  carimbos: Carimbos;
}

type Bruto = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Bruto => v !== null && typeof v === 'object' && !Array.isArray(v);
const caminho = (...partes: string[]): string => JSON.stringify(partes);

function colecaoEmPedacos(saida: Pedacos, chave: string, valor: unknown): void {
  const itens = Array.isArray(valor) ? valor.filter((i): i is Bruto => ehObjeto(i) && typeof i['id'] === 'string') : [];
  for (const item of itens) saida.set(caminho('item', chave, item['id'] as string), JSON.stringify(item));
  saida.set(caminho('ordem', chave), JSON.stringify(itens.map((i) => i['id'])));
}

function mapaEmPedacos(saida: Pedacos, chave: string, valor: unknown): void {
  if (!ehObjeto(valor)) return;
  for (const [dono, porDia] of Object.entries(valor)) {
    if (!ehObjeto(porDia)) continue;
    for (const [dia, celula] of Object.entries(porDia)) {
      saida.set(caminho('celula', chave, dono, dia), JSON.stringify(celula));
    }
  }
}

function dicionarioEmPedacos(saida: Pedacos, chave: string, valor: unknown): void {
  if (!ehObjeto(valor)) return;
  for (const [k, v] of Object.entries(valor)) saida.set(caminho('entrada', chave, k), JSON.stringify(v));
}

// O estado (já validado, no formato plano) em pedaços.
export function pedacos(estado: Bruto, esquema: Esquema): Pedacos {
  const saida: Pedacos = new Map();
  for (const [chave, valor] of Object.entries(estado)) {
    if (esquema.locais.includes(chave)) continue;
    if (esquema.colecoes.includes(chave)) colecaoEmPedacos(saida, chave, valor);
    else if (esquema.mapas.includes(chave)) mapaEmPedacos(saida, chave, valor);
    else if (esquema.dicionarios.includes(chave)) dicionarioEmPedacos(saida, chave, valor);
    else saida.set(caminho('pref', chave), JSON.stringify(valor));
  }
  return saida;
}

// Carimbo vindo de fora: só vale inteiro seguro e não negativo; o resto conta como 0.
export const carimboDe = (valor: unknown): number => (Number.isSafeInteger(valor) ? Math.max(Number(valor), 0) : 0);

// Carimbos depois de salvar: o pedaço que mudou, apareceu ou sumiu ganha "agora", e sempre fica
// acima do carimbo anterior (relógio que voltou no tempo não faz a mudança perder).
export function carimbar(carimbos: Carimbos, antes: Pedacos, depois: Pedacos, agora: number): Carimbos {
  const novos: Carimbos = { ...carimbos };
  const marcar = (c: string): void => {
    novos[c] = Math.max(carimboDe(agora), carimboDe(carimbos[c]) + 1);
  };
  for (const [c, texto] of depois) if (antes.get(c) !== texto) marcar(c);
  for (const c of antes.keys()) if (!depois.has(c)) marcar(c);
  return novos;
}

const NADA = Symbol('nada');
function lerJson(t: string): unknown {
  try {
    return JSON.parse(t) as unknown;
  } catch {
    return NADA;
  }
}

const tamanhos: Record<string, number> = { item: 3, ordem: 2, celula: 4, entrada: 3, pref: 2 };

function nomeValido(tipo: string, nome: string, esquema: Esquema): boolean {
  if (tipo === 'item' || tipo === 'ordem') return esquema.colecoes.includes(nome);
  if (tipo === 'celula') return esquema.mapas.includes(nome);
  if (tipo === 'entrada') return esquema.dicionarios.includes(nome);
  const reservados = [...esquema.locais, ...esquema.colecoes, ...esquema.mapas, ...esquema.dicionarios];
  return !reservados.includes(nome);
}

// As partes de um caminho, ou null se for desconhecido ou malformado.
export function lerCaminho(c: string, esquema: Esquema): string[] | null {
  const partes = lerJson(c);
  if (!Array.isArray(partes) || !partes.every((p) => typeof p === 'string' && p !== '')) return null;
  const [tipo, nome] = partes as [string, string];
  return tamanhos[tipo] === partes.length && nomeValido(tipo, nome, esquema) ? (partes as string[]) : null;
}

interface Lado {
  carimbo: number;
  texto: string | undefined;
}

const lado = (copia: Copia, c: string): Lado => {
  const conteudo = copia.pedacos.get(c);
  return { carimbo: carimboDe(copia.carimbos[c]), texto: typeof conteudo === 'string' ? conteudo : undefined };
};

// Carimbo maior vence. No empate, a lápide perde e, entre dois conteúdos, vence o maior em
// ordem de texto: os dois aparelhos chegam ao mesmo resultado sem combinar nada.
function vencedor(x: Lado, y: Lado): Lado {
  if (x.carimbo > y.carimbo) return x;
  if (y.carimbo > x.carimbo) return y;
  if (x.texto === undefined) return y;
  if (y.texto === undefined) return x;
  // Entre dois conteúdos fica o maior em ordem de texto: o sort sem comparador usa as unidades
  // UTF-16, a mesma ordem do "<", igual em todo aparelho.
  const maior = [x.texto, y.texto].sort()[1];
  return x.texto === maior ? x : y;
}

// Junta duas cópias. A ordem dos argumentos não muda o resultado, e juntar de novo com qualquer
// uma das duas não muda nada.
export function mesclar(a: Copia, b: Copia, esquema: Esquema): Copia {
  const caminhos = new Set([
    ...Object.keys(a.carimbos),
    ...Object.keys(b.carimbos),
    ...a.pedacos.keys(),
    ...b.pedacos.keys(),
  ]);
  const juntos: Copia = { pedacos: new Map(), carimbos: {} };
  for (const c of [...caminhos].sort()) {
    if (!lerCaminho(c, esquema)) continue;
    const v = vencedor(lado(a, c), lado(b, c));
    juntos.carimbos[c] = v.carimbo;
    if (v.texto !== undefined) juntos.pedacos.set(c, v.texto);
  }
  return juntos;
}

// Ids na ordem guardada; os que não estão nela vão para o fim, em ordem de id.
function emOrdem(porId: Map<string, unknown>, ordem: unknown): unknown[] {
  const ids = Array.isArray(ordem) ? [...new Set(ordem)].filter((id): id is string => porId.has(id as string)) : [];
  const naOrdem = new Set(ids);
  const fora = [...porId.keys()].filter((id) => !naOrdem.has(id)).sort();
  return [...ids, ...fora].map((id) => porId.get(id));
}

// Grava um campo com nome de fora como propriedade própria (até "__proto__"), sem tocar no protótipo.
function por(objeto: Bruto, chave: string, valor: unknown): void {
  Object.defineProperty(objeto, chave, { value: valor, enumerable: true, writable: true, configurable: true });
}

const comId = (valor: unknown, id: string): unknown => (ehObjeto(valor) ? { ...valor, id } : valor);

function subObjeto(estado: Bruto, nome: string): Bruto {
  const atual = Object.hasOwn(estado, nome) ? estado[nome] : undefined;
  if (ehObjeto(atual)) return atual;
  const novo: Bruto = {};
  por(estado, nome, novo);
  return novo;
}

function aplicarPedaco(
  estado: Bruto,
  partes: string[],
  valor: unknown,
  colecoes: Map<string, Map<string, unknown>>,
): void {
  const [tipo, nome, a, b] = partes as [string, string, string, string];
  if (tipo === 'item') {
    let mapa = colecoes.get(nome);
    if (!mapa) {
      mapa = new Map();
      colecoes.set(nome, mapa);
    }
    mapa.set(a, comId(valor, a));
  } else if (tipo === 'ordem') por(estado, `\u0000ordem:${nome}`, valor);
  else if (tipo === 'celula') por(subObjeto(subObjeto(estado, nome), a), b, valor);
  else if (tipo === 'entrada') por(subObjeto(estado, nome), a, valor);
  else por(estado, nome, valor);
}

// Remonta o estado a partir dos pedaços; as chaves só deste aparelho vêm de "local". O
// resultado é dado de fora: passa pela validação (sanear) antes de entrar na loja.
export function remontar(juntos: Pedacos, local: Bruto, esquema: Esquema): Bruto {
  const estado: Bruto = {};
  for (const chave of esquema.locais) if (Object.hasOwn(local, chave)) estado[chave] = local[chave];
  for (const nome of [...esquema.mapas, ...esquema.dicionarios]) estado[nome] = {};
  const colecoes = new Map<string, Map<string, unknown>>();
  for (const [c, t] of juntos) {
    const partes = lerCaminho(c, esquema);
    const valor = lerJson(t);
    if (partes && valor !== NADA) aplicarPedaco(estado, partes, valor, colecoes);
  }
  for (const nome of esquema.colecoes) {
    const chaveOrdem = `\u0000ordem:${nome}`;
    estado[nome] = emOrdem(colecoes.get(nome) ?? new Map<string, unknown>(), estado[chaveOrdem]);
    Reflect.deleteProperty(estado, chaveOrdem);
  }
  return estado;
}

// ------------------------------------------------------------- arquivo no Drive

export const FORMATO_SYNC = 'foco-sync';
export const VERSAO_SYNC = 1;

export const paraArquivo = (copia: Copia): string =>
  JSON.stringify({
    formato: FORMATO_SYNC,
    versao: VERSAO_SYNC,
    pedacos: Object.fromEntries(copia.pedacos),
    carimbos: copia.carimbos,
  });

// Cópia lida do arquivo, ou null se não for do formato (ou for de versão mais nova).
export function deArquivo(texto: string): Copia | null {
  const dados = lerJson(texto);
  if (!ehObjeto(dados) || dados['formato'] !== FORMATO_SYNC) return null;
  if (typeof dados['versao'] !== 'number' || dados['versao'] > VERSAO_SYNC) return null;
  const brutos = ehObjeto(dados['pedacos']) ? Object.entries(dados['pedacos']) : [];
  const pedacosLidos: Pedacos = new Map(brutos.filter((e): e is [string, string] => typeof e[1] === 'string'));
  return { pedacos: pedacosLidos, carimbos: ehObjeto(dados['carimbos']) ? dados['carimbos'] : {} };
}

export function iguais(a: Copia, b: Copia): boolean {
  if (a.pedacos.size !== b.pedacos.size) return false;
  for (const [c, t] of a.pedacos) if (b.pedacos.get(c) !== t) return false;
  const chaves = new Set([...Object.keys(a.carimbos), ...Object.keys(b.carimbos)]);
  for (const c of chaves) if (carimboDe(a.carimbos[c]) !== carimboDe(b.carimbos[c])) return false;
  return true;
}
