// Visão: frase, direção e seções com itens. Operações puras de edição: recebem o estado e
// devolvem um novo (ou o mesmo, quando nada muda).

import type { EstadoWeb, SecaoVisao, Visao } from './web.ts';

function mudar(estado: EstadoWeb, f: (visao: Visao) => Visao): EstadoWeb {
  const nova = f(estado.visao);
  return nova === estado.visao ? estado : { ...estado, visao: nova };
}

// Muda a seção de id dado; sem a seção, ou sem mudança, devolve a mesma visão.
function naSecao(visao: Visao, id: string, f: (secao: SecaoVisao) => SecaoVisao): Visao {
  const indice = visao.secoes.findIndex((s) => s.id === id);
  const atual = visao.secoes[indice];
  if (atual === undefined) return visao;
  const nova = f(atual);
  if (nova === atual) return visao;
  return { ...visao, secoes: visao.secoes.map((s, i) => (i === indice ? nova : s)) };
}

const comItens = (secao: SecaoVisao, itens: string[]): SecaoVisao =>
  itens === secao.itens ? secao : { ...secao, itens };

// Move o item da posição "de" por "delta" casas; fora da lista não muda nada.
function mover<T>(lista: T[], de: number, delta: number): T[] {
  const para = de + delta;
  const item = lista[de];
  if (item === undefined || para < 0 || para >= lista.length || delta === 0) return lista;
  const resto = lista.filter((_, i) => i !== de);
  return [...resto.slice(0, para), item, ...resto.slice(para)];
}

export function visaoVazia(visao: Visao): boolean {
  return visao.frase.trim() === '' && visao.direcao.trim() === '' && visao.secoes.length === 0;
}

export function definirFrase(estado: EstadoWeb, frase: string): EstadoWeb {
  const limpa = frase.trim();
  return mudar(estado, (v) => (v.frase === limpa ? v : { ...v, frase: limpa }));
}

export function definirDirecao(estado: EstadoWeb, direcao: string): EstadoWeb {
  const limpa = direcao.trim();
  return mudar(estado, (v) => (v.direcao === limpa ? v : { ...v, direcao: limpa }));
}

// Título vazio não cria seção.
export function adicionarSecao(estado: EstadoWeb, id: string, titulo: string): EstadoWeb {
  const limpo = titulo.trim();
  if (limpo === '') return estado;
  return mudar(estado, (v) => ({ ...v, secoes: [...v.secoes, { id, titulo: limpo, itens: [] }] }));
}

// Título em branco é ignorado (a seção mantém o que tinha).
export function renomearSecao(estado: EstadoWeb, id: string, titulo: string): EstadoWeb {
  const limpo = titulo.trim();
  if (limpo === '') return estado;
  return mudar(estado, (v) => naSecao(v, id, (s) => (s.titulo === limpo ? s : { ...s, titulo: limpo })));
}

export function removerSecao(estado: EstadoWeb, id: string): EstadoWeb {
  return mudar(estado, (v) =>
    v.secoes.some((s) => s.id === id) ? { ...v, secoes: v.secoes.filter((s) => s.id !== id) } : v,
  );
}

export function moverSecao(estado: EstadoWeb, id: string, delta: number): EstadoWeb {
  return mudar(estado, (v) => {
    const secoes = mover(
      v.secoes,
      v.secoes.findIndex((s) => s.id === id),
      delta,
    );
    return secoes === v.secoes ? v : { ...v, secoes };
  });
}

// Texto vazio não cria item.
export function adicionarItem(estado: EstadoWeb, secaoId: string, texto: string): EstadoWeb {
  const limpo = texto.trim();
  if (limpo === '') return estado;
  return mudar(estado, (v) => naSecao(v, secaoId, (s) => comItens(s, [...s.itens, limpo])));
}

// Texto vazio remove o item (apagar o texto equivale a tirar da lista).
export function editarItem(estado: EstadoWeb, secaoId: string, indice: number, texto: string): EstadoWeb {
  const limpo = texto.trim();
  if (limpo === '') return removerItem(estado, secaoId, indice);
  return mudar(estado, (v) =>
    naSecao(v, secaoId, (s) =>
      s.itens[indice] === undefined || s.itens[indice] === limpo
        ? s
        : comItens(
            s,
            s.itens.map((item, i) => (i === indice ? limpo : item)),
          ),
    ),
  );
}

export function removerItem(estado: EstadoWeb, secaoId: string, indice: number): EstadoWeb {
  return mudar(estado, (v) =>
    naSecao(v, secaoId, (s) =>
      s.itens[indice] === undefined
        ? s
        : comItens(
            s,
            s.itens.filter((_, i) => i !== indice),
          ),
    ),
  );
}

export function moverItem(estado: EstadoWeb, secaoId: string, indice: number, delta: number): EstadoWeb {
  return mudar(estado, (v) => naSecao(v, secaoId, (s) => comItens(s, mover(s.itens, indice, delta))));
}
