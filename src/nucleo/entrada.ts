// Entrada de fora: o que o compartilhar do sistema e os atalhos do site instalado passam pelo
// endereço (`?titulo=...&texto=...&url=...&nova=...`). Aqui só se separa e se limpa esse texto;
// a tela decide onde ele cai (o campo da barra de captura) e nada é gravado sem a pessoa escolher
// Ideia, Tarefa ou Problema. Os mesmos nomes valem no app (ver "Entrada de fora" em docs/PONTE.md).

import { cortarEmFimDePalavra } from './fluxo.ts';
import { LIMITE_NOTAS } from './tarefas.ts';

export const CAMPOS_DE_ENTRADA = ['nova', 'titulo', 'texto', 'url'] as const;

export type CampoDeEntrada = (typeof CAMPOS_DE_ENTRADA)[number];
export type EntradaBruta = Partial<Record<CampoDeEntrada, string>>;

export interface Entrada {
  texto: string;
  cortado: boolean;
}

const DESTINOS_DE_NOVA: readonly unknown[] = ['tarefa', 'ideia', 'problema'];

type Par = readonly [chave: string, valor: string];

// Tira os campos conhecidos dos pares da busca do endereço (a borda os lê com URLSearchParams:
// o núcleo não tem os tipos do navegador). `bruto` guarda a primeira ocorrência de cada campo
// conhecido (ou é nulo, se nenhum veio); `resto` é a busca sem eles: vazia ou começando por `?`,
// com as outras chaves e valores.
export function separarEntrada(pares: readonly Par[]): { bruto: EntradaBruta | null; resto: string } {
  const achados: [CampoDeEntrada, string][] = [];
  for (const campo of CAMPOS_DE_ENTRADA) {
    const par = pares.find(([chave]) => chave === campo);
    if (par) achados.push([campo, par[1]]);
  }
  const resto = pares
    .filter(([chave]) => !(CAMPOS_DE_ENTRADA as readonly string[]).includes(chave))
    .map(([chave, valor]) => `${encodeURIComponent(chave)}=${encodeURIComponent(valor)}`)
    .join('&');
  return {
    bruto: achados.length === 0 ? null : Object.fromEntries(achados),
    resto: resto === '' ? '' : `?${resto}`,
  };
}

// \r\n e \r viram \n; saem os caracteres de controle (U+0000 a U+001F, menos \n e o tab, que
// viram espaço mais adiante) e o DEL; as pontas são aparadas.
function limpar(valor: string): string {
  return valor
    .replace(/\r\n?/g, '\n')
    .replace(/\p{Cc}/gu, (c) => (c === '\n' || c === '\t' || c.charCodeAt(0) >= 128 ? c : ''))
    .trim();
}

const textoDe = (campos: Map<string, unknown>, nome: CampoDeEntrada): string => {
  const valor = campos.get(nome);
  return typeof valor === 'string' ? limpar(valor) : '';
};

// Título, texto e endereço numa linha só, sem repetir o que já está dito: o título que abre o
// texto e o endereço que aparece nele ficam de fora.
function montar(titulo: string, texto: string, url: string): string {
  const partes = [
    titulo !== texto.split('\n', 1)[0] ? titulo : '',
    texto,
    !texto.includes(url) && url !== titulo ? url : '',
  ];
  return partes
    .filter((parte) => parte !== '')
    .join(' ')
    .replace(/\s*[\n\t]\s*/g, ' ');
}

const ehObjetoSimples = (valor: unknown): valor is object =>
  typeof valor === 'object' &&
  valor !== null &&
  [Object.prototype, null].includes(Object.getPrototypeOf(valor) as object | null);

// O texto da entrada, pronto para o campo de captura. Devolve nulo se não há o que receber (nada
// que seja texto, ou texto vazio sem `nova` válida). `nova` válida com texto vazio devolve texto
// vazio: a tela só leva o foco ao campo. Texto acima do limite das notas é cortado em fim de
// palavra, com `…` no fim, e `cortado` avisa.
export function lerEntrada(bruto: unknown): Entrada | null {
  if (!ehObjetoSimples(bruto)) return null;
  const campos = new Map<string, unknown>(Object.entries(bruto));
  const texto = montar(textoDe(campos, 'titulo'), textoDe(campos, 'texto'), textoDe(campos, 'url'));
  if (texto === '') {
    const nova = campos.get('nova');
    return DESTINOS_DE_NOVA.includes(nova) ? { texto: '', cortado: false } : null;
  }
  if (texto.length <= LIMITE_NOTAS) return { texto, cortado: false };
  return { texto: `${cortarEmFimDePalavra(texto, LIMITE_NOTAS - 1)}…`, cortado: true };
}
