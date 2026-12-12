// Importação do Google Keep: converte as notas do Google Takeout (pasta Takeout/Keep, um .json
// por nota) em notas do site e junta com as atuais.
//
// Os arquivos vêm de fora e não são confiáveis: nada aqui lança exceção por arquivo ruim, ele
// só entra na contagem de erros. O id da nota importada vem do nome do arquivo e da criação,
// então importar o mesmo Takeout de novo atualiza as notas em vez de duplicar. A nota que foi
// editada no site depois da importação fica como está: a edição local não se perde.

import { normalizar } from './notas.ts';
import type { CorNota, ItemChecklist, Nota } from './web.ts';

export interface ArquivoKeep {
  nome: string;
  conteudo: string;
}

export interface ResumoImportacaoKeep {
  novas: number;
  atualizadas: number;
  mantidas: number; // já importadas e editadas no site depois: ficam como estão
  ignoradas: number; // lixeira, nota vazia ou repetida no mesmo lote
  erros: number; // arquivo inválido, ilegível ou acima do teto
}

export interface ResultadoImportacaoKeep {
  notas: Nota[];
  resumo: ResumoImportacaoKeep;
}

export type ConversaoKeep = { tipo: 'nota'; nota: Nota } | { tipo: 'ignorada' } | { tipo: 'erro' };

type Bruto = Record<string, unknown>;

// Teto por arquivo: uma nota do Keep tem poucos KB. Acima disso o arquivo não é lido (o
// JSON.parse rodaria na thread principal) e conta como erro.
export const LIMITE_BYTES_KEEP = 1_048_576;

const CORES_KEEP: ReadonlyMap<string, CorNota> = new Map<string, CorNota>([
  ['RED', 'vermelho'],
  ['ORANGE', 'laranja'],
  ['YELLOW', 'amarelo'],
  ['GREEN', 'verde'],
  ['TEAL', 'ciano'],
  ['BLUE', 'azul'],
  ['CERULEAN', 'azul'],
  ['PURPLE', 'roxo'],
  ['PINK', 'rosa'],
]);

const ehObjeto = (v: unknown): v is Bruto => v !== null && typeof v === 'object' && !Array.isArray(v);
const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

// Microssegundos do Takeout viram milissegundos; valor inválido vira null.
function milissegundos(v: unknown): number | null {
  return Number.isFinite(v) && Number(v) >= 0 ? Math.floor(Number(v) / 1000) : null;
}

function itensDaLista(valor: unknown, idNota: string): ItemChecklist[] {
  if (!Array.isArray(valor)) return [];
  const itens: ItemChecklist[] = [];
  for (const bruto of valor) {
    const texto_ = ehObjeto(bruto) ? texto(bruto['text']).trim() : '';
    if (texto_ === '') continue;
    const feito = ehObjeto(bruto) && bruto['isChecked'] === true;
    itens.push({ id: `${idNota}:${String(itens.length)}`, texto: texto_, feito });
  }
  return itens;
}

function etiquetasDoKeep(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  const vistas = new Set<string>();
  const saida: string[] = [];
  for (const bruto of valor) {
    const nome = (ehObjeto(bruto) ? texto(bruto['name']) : '').replace(/\s+/g, ' ').trim();
    const chave = normalizar(nome);
    if (chave === '' || vistas.has(chave)) continue;
    vistas.add(chave);
    saida.push(nome);
  }
  return saida;
}

// Id estável: nome do arquivo + criação (em microssegundos, como veio).
export function idDaNotaKeep(nomeArquivo: string, criacaoUsec: unknown): string {
  const criacao = Number.isFinite(criacaoUsec) ? String(criacaoUsec) : 'sem-data';
  return `keep:${nomeArquivo}:${criacao}`;
}

// Converte uma nota do Takeout. `agora` só entra quando o arquivo não traz data de criação.
export function converterNotaKeep(nomeArquivo: string, bruto: unknown, agora: number): ConversaoKeep {
  if (!ehObjeto(bruto)) return { tipo: 'erro' };
  if (bruto['isTrashed'] === true) return { tipo: 'ignorada' };
  const id = idDaNotaKeep(nomeArquivo, bruto['createdTimestampUsec']);
  const itens = itensDaLista(bruto['listContent'], id);
  const titulo = texto(bruto['title']).trim();
  const corpo = itens.length > 0 ? '' : texto(bruto['textContent']).trim();
  if (titulo === '' && corpo === '' && itens.length === 0) return { tipo: 'ignorada' };
  const criadaEm = milissegundos(bruto['createdTimestampUsec']) ?? agora;
  const editadaEm = milissegundos(bruto['userEditedTimestampUsec']) ?? criadaEm;
  const cor = CORES_KEEP.get(texto(bruto['color'])) ?? 'padrao';
  const nota: Nota = {
    id,
    titulo,
    texto: corpo,
    checklist: itens.length > 0 ? itens : null,
    cor,
    fixada: bruto['isPinned'] === true,
    arquivada: bruto['isArchived'] === true,
    etiquetas: etiquetasDoKeep(bruto['labels']),
    criadaEm,
    editadaEm,
  };
  return { tipo: 'nota', nota };
}

// Lê um arquivo escolhido na tela. Arquivo acima do teto ou que falha na leitura vira conteúdo
// vazio, que não é JSON e entra na contagem de erros: nunca lança nem deixa promessa solta.
export async function lerArquivoKeep(nome: string, tamanho: number, ler: () => Promise<string>): Promise<ArquivoKeep> {
  if (tamanho > LIMITE_BYTES_KEEP) return { nome, conteudo: '' };
  try {
    return { nome, conteudo: await ler() };
  } catch {
    return { nome, conteudo: '' };
  }
}

function lerArquivo(arquivo: ArquivoKeep, agora: number): ConversaoKeep {
  try {
    return converterNotaKeep(arquivo.nome, JSON.parse(arquivo.conteudo) as unknown, agora);
  } catch {
    return { tipo: 'erro' };
  }
}

// Junta as notas dos arquivos às atuais. Nota já importada (mesmo id) é atualizada no lugar,
// a menos que tenha sido editada no site depois (editadaEm maior que o da importação): essa
// fica como está e conta como mantida. As novas entram no fim. Não muta a lista recebida.
export function juntarNotasKeep(
  atuais: readonly Nota[],
  arquivos: readonly ArquivoKeep[],
  agora: number,
): ResultadoImportacaoKeep {
  const resumo: ResumoImportacaoKeep = { novas: 0, atualizadas: 0, mantidas: 0, ignoradas: 0, erros: 0 };
  const importadas = new Map<string, Nota>();
  for (const arquivo of arquivos) {
    const lido = lerArquivo(arquivo, agora);
    if (lido.tipo === 'erro') resumo.erros += 1;
    else if (lido.tipo === 'ignorada' || importadas.has(lido.nota.id)) resumo.ignoradas += 1;
    else importadas.set(lido.nota.id, lido.nota);
  }
  const porId = new Map(atuais.map((n) => [n.id, n]));
  const trocas = new Map<string, Nota>();
  for (const [id, importada] of importadas) {
    const atual = porId.get(id);
    if (atual === undefined) resumo.novas += 1;
    else if (atual.editadaEm > importada.editadaEm) resumo.mantidas += 1;
    else {
      resumo.atualizadas += 1;
      trocas.set(id, importada);
    }
  }
  const novas = [...importadas.values()].filter((n) => !porId.has(n.id));
  return { notas: [...atuais.map((n) => trocas.get(n.id) ?? n), ...novas], resumo };
}

export function textoResumoKeep(r: ResumoImportacaoKeep): string {
  const partes = [`${String(r.novas)} novas`, `${String(r.atualizadas)} atualizadas`];
  if (r.mantidas > 0) partes.push(`${String(r.mantidas)} mantidas`);
  partes.push(`${String(r.ignoradas)} ignoradas`);
  if (r.erros > 0) partes.push(`${String(r.erros)} com erro`);
  return partes.join(', ');
}
