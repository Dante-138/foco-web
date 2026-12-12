// Regras das notas (o substituto do Google Keep): criar, editar, converter entre texto e
// checklist, itens, cor, fixar, arquivar, excluir, etiquetas, busca e ordenação.
//
// Tudo é função pura sobre a lista de notas: recebe a lista, devolve uma lista nova (a mesma
// referência quando nada muda, por exemplo id que não existe). O agora e os ids novos chegam
// por parâmetro. Uso na tela: loja.mudarWeb((e) => ({ ...e, notas: fixar(e.notas, id, true, agora) })).

import type { CorNota, ItemChecklist, Nota } from './web.ts';

export interface DadosNovaNota {
  id: string;
  checklist: boolean;
  titulo: string;
  texto: string;
  itens: readonly string[]; // usados só quando checklist = true
  cor: CorNota;
  etiquetas: readonly string[];
  agora: number;
}

// Um item dentro de uma nota.
export interface AlvoItem {
  id: string; // da nota
  itemId: string;
}

export interface EtiquetaContada {
  etiqueta: string;
  contagem: number;
}

export interface Secoes {
  fixadas: Nota[];
  outras: Nota[];
}

// ------------------------------------------------------------------ apoio

// Minúsculas e sem acento: "Média" e "media" são a mesma coisa na busca e nas etiquetas.
export const normalizar = (valor: string): string =>
  valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

const limparEtiqueta = (valor: string): string => valor.replace(/\s+/g, ' ').trim();

// Aplica a mudança na nota do id e carimba editadaEm. Id inexistente devolve a mesma lista.
function mudar(notas: Nota[], id: string, agora: number, mudanca: (nota: Nota) => Nota): Nota[] {
  if (!notas.some((n) => n.id === id)) return notas;
  return notas.map((n) => (n.id === id ? { ...mudanca(n), editadaEm: agora } : n));
}

// Itens marcados vão para o fim, cada grupo mantém a ordem em que estava.
export const marcadosAoFim = (itens: readonly ItemChecklist[]): ItemChecklist[] => [
  ...itens.filter((i) => !i.feito),
  ...itens.filter((i) => i.feito),
];

const comItens = (nota: Nota, mudanca: (itens: ItemChecklist[]) => ItemChecklist[]): Nota =>
  nota.checklist === null ? nota : { ...nota, checklist: marcadosAoFim(mudanca(nota.checklist)) };

const linhasDoTexto = (texto: string): string[] =>
  texto
    .split(/\r?\n/)
    .map((linha) => linha.trim())
    .filter((linha) => linha !== '');

const semRepetidas = (etiquetas: readonly string[]): string[] => {
  const vistas = new Set<string>();
  const saida: string[] = [];
  for (const bruta of etiquetas) {
    const etiqueta = limparEtiqueta(bruta);
    const chave = normalizar(etiqueta);
    if (chave === '' || vistas.has(chave)) continue;
    vistas.add(chave);
    saida.push(etiqueta);
  }
  return saida;
};

// -------------------------------------------------------------- criar e excluir

export function criarNota(notas: Nota[], dados: DadosNovaNota): Nota[] {
  const itens = dados.itens.map((texto, i) => ({ id: `${dados.id}-${String(i + 1)}`, texto, feito: false }));
  const nota: Nota = {
    id: dados.id,
    titulo: dados.titulo.trim(),
    texto: dados.checklist ? '' : dados.texto,
    checklist: dados.checklist ? itens.filter((i) => i.texto.trim() !== '') : null,
    cor: dados.cor,
    fixada: false,
    arquivada: false,
    etiquetas: semRepetidas(dados.etiquetas),
    criadaEm: dados.agora,
    editadaEm: dados.agora,
  };
  return [nota, ...notas];
}

// Nota sem título, sem texto e sem itens com texto: o compositor não a salva.
export const notaVazia = (nota: Nota): boolean =>
  nota.titulo.trim() === '' &&
  nota.texto.trim() === '' &&
  (nota.checklist ?? []).every((item) => item.texto.trim() === '');

export const excluirNota = (notas: Nota[], id: string): Nota[] =>
  notas.some((n) => n.id === id) ? notas.filter((n) => n.id !== id) : notas;

// Desfazer: devolve a nota exatamente como estava (no lugar, se o id existe; no início, se não).
export const restaurarNota = (notas: Nota[], nota: Nota): Nota[] =>
  notas.some((n) => n.id === nota.id) ? notas.map((n) => (n.id === nota.id ? nota : n)) : [nota, ...notas];

// -------------------------------------------------------------------- edição

export function editarNota(
  notas: Nota[],
  id: string,
  campos: { titulo?: string; texto?: string },
  agora: number,
): Nota[] {
  return mudar(notas, id, agora, (n) => ({
    ...n,
    titulo: campos.titulo ?? n.titulo,
    texto: campos.texto ?? n.texto,
  }));
}

// Texto vira checklist (cada linha, um item) e checklist vira texto (cada item, uma linha).
export function alternarChecklist(notas: Nota[], id: string, gerarId: () => string, agora: number): Nota[] {
  return mudar(notas, id, agora, (n) => {
    if (n.checklist === null) {
      const itens = linhasDoTexto(n.texto).map((texto) => ({ id: gerarId(), texto, feito: false }));
      return { ...n, texto: '', checklist: itens };
    }
    return { ...n, texto: n.checklist.map((i) => i.texto).join('\n'), checklist: null };
  });
}

export const definirCor = (notas: Nota[], id: string, cor: CorNota, agora: number): Nota[] =>
  mudar(notas, id, agora, (n) => ({ ...n, cor }));

// Fixar tira a nota do arquivo (como no Keep): nota fixada nunca está arquivada.
export const fixar = (notas: Nota[], id: string, fixada: boolean, agora: number): Nota[] =>
  mudar(notas, id, agora, (n) => ({ ...n, fixada, arquivada: fixada ? false : n.arquivada }));

// Arquivar solta a nota fixada; desarquivar é arquivar(..., false).
export const arquivar = (notas: Nota[], id: string, arquivada: boolean, agora: number): Nota[] =>
  mudar(notas, id, agora, (n) => ({ ...n, arquivada, fixada: arquivada ? false : n.fixada }));

// ------------------------------------------------------------ itens do checklist

export const adicionarItem = (notas: Nota[], id: string, item: { id: string; texto: string }, agora: number): Nota[] =>
  mudar(notas, id, agora, (n) => comItens(n, (itens) => [...itens, { id: item.id, texto: item.texto, feito: false }]));

export const marcarItem = (notas: Nota[], alvo: AlvoItem, feito: boolean, agora: number): Nota[] =>
  mudar(notas, alvo.id, agora, (n) =>
    comItens(n, (itens) => itens.map((i) => (i.id === alvo.itemId ? { ...i, feito } : i))),
  );

export const editarItem = (notas: Nota[], alvo: AlvoItem, texto: string, agora: number): Nota[] =>
  mudar(notas, alvo.id, agora, (n) =>
    comItens(n, (itens) => itens.map((i) => (i.id === alvo.itemId ? { ...i, texto } : i))),
  );

export const excluirItem = (notas: Nota[], alvo: AlvoItem, agora: number): Nota[] =>
  mudar(notas, alvo.id, agora, (n) => comItens(n, (itens) => itens.filter((i) => i.id !== alvo.itemId)));

// ----------------------------------------------------------------- etiquetas

export function adicionarEtiqueta(notas: Nota[], id: string, etiqueta: string, agora: number): Nota[] {
  const nova = limparEtiqueta(etiqueta);
  const nota = notas.find((n) => n.id === id);
  if (nova === '' || nota === undefined) return notas;
  if (nota.etiquetas.some((e) => normalizar(e) === normalizar(nova))) return notas;
  return mudar(notas, id, agora, (n) => ({ ...n, etiquetas: [...n.etiquetas, nova] }));
}

export function removerEtiqueta(notas: Nota[], id: string, etiqueta: string, agora: number): Nota[] {
  const chave = normalizar(etiqueta);
  const nota = notas.find((n) => n.id === id);
  if (!nota?.etiquetas.some((e) => normalizar(e) === chave)) return notas;
  return mudar(notas, id, agora, (n) => ({ ...n, etiquetas: n.etiquetas.filter((e) => normalizar(e) !== chave) }));
}

// Etiquetas existentes com quantas notas usam cada uma, em ordem alfabética.
export function listarEtiquetas(notas: readonly Nota[]): EtiquetaContada[] {
  const mapa = new Map<string, EtiquetaContada>();
  for (const nota of notas) {
    for (const etiqueta of semRepetidas(nota.etiquetas)) {
      const chave = normalizar(etiqueta);
      const atual = mapa.get(chave);
      mapa.set(chave, { etiqueta: atual?.etiqueta ?? etiqueta, contagem: (atual?.contagem ?? 0) + 1 });
    }
  }
  return [...mapa.values()].sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'pt-BR'));
}

export const temEtiqueta = (nota: Nota, etiqueta: string): boolean =>
  nota.etiquetas.some((e) => normalizar(e) === normalizar(etiqueta));

// --------------------------------------------------------------------- busca

// Todas as palavras da consulta precisam aparecer no título, no texto, nos itens ou nas etiquetas.
export function buscarNotas(notas: Nota[], consulta: string): Nota[] {
  const palavras = normalizar(consulta)
    .split(' ')
    .filter((p) => p !== '');
  if (palavras.length === 0) return notas;
  return notas.filter((n) => {
    // Sem checklist o item vira undefined, que o join lê como vazio; normalizar junta os espaços.
    const itens = n.checklist?.map((i) => i.texto).join('\n');
    const alvo = normalizar([n.titulo, n.texto, itens, ...n.etiquetas].join('\n'));
    return palavras.every((p) => alvo.includes(p));
  });
}

// ------------------------------------------------------------------ ordenação

// Fixadas primeiro, depois a mais recentemente editada.
export const ordenarNotas = (notas: readonly Nota[]): Nota[] =>
  [...notas].sort((a, b) => Number(b.fixada) - Number(a.fixada) || b.editadaEm - a.editadaEm);

// O que a tela mostra: ativas ou arquivadas, filtradas por etiqueta e busca, já em seções.
export function montarSecoes(
  notas: Nota[],
  filtro: { arquivadas: boolean; etiqueta: string | null; consulta: string },
): Secoes {
  const etiqueta = filtro.etiqueta;
  const base = notas.filter((n) => n.arquivada === filtro.arquivadas);
  const porEtiqueta = etiqueta === null ? base : base.filter((n) => temEtiqueta(n, etiqueta));
  const ordenadas = ordenarNotas(buscarNotas(porEtiqueta, filtro.consulta));
  return { fixadas: ordenadas.filter((n) => n.fixada), outras: ordenadas.filter((n) => !n.fixada) };
}
