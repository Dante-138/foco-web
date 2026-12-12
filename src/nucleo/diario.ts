// Diário: uma entrada por dia (o que entregou, o que otimizou, texto livre e humor de 1 a 5).
// Lógica pura: o dia de hoje e a hora chegam por parâmetro.

import type { DataIso } from './datas.ts';
import { somarDias } from './datas.ts';
import type { EntradaDiario, EstadoWeb } from './web.ts';

export interface DadosEntrada {
  entregue: string;
  otimizado: string;
  texto: string;
  humor: number | null;
}

// Number.isInteger não converte: null não passa, então não precisa de checagem à parte.
const humorValido = (humor: number | null): number | null =>
  Number.isInteger(humor) && Number(humor) >= 1 && Number(humor) <= 5 ? humor : null;

const semConteudo = (dados: DadosEntrada): boolean =>
  dados.entregue.trim() === '' && dados.otimizado.trim() === '' && dados.texto.trim() === '' && dados.humor === null;

const igual = (entrada: EntradaDiario, dados: DadosEntrada): boolean =>
  entrada.entregue === dados.entregue &&
  entrada.otimizado === dados.otimizado &&
  entrada.texto === dados.texto &&
  entrada.humor === dados.humor;

export function temConteudo(entrada: EntradaDiario): boolean {
  return !semConteudo(entrada);
}

// Dia com algo entregue E algo otimizado.
export function diaCompleto(entrada: EntradaDiario): boolean {
  return entrada.entregue.trim() !== '' && entrada.otimizado.trim() !== '';
}

// Grava a entrada do dia. Entrada toda vazia apaga a que existia; sem mudança devolve o
// mesmo estado (a loja não avisa ninguém).
export function salvarEntrada(estado: EstadoWeb, dia: DataIso, dados: DadosEntrada, agora: number): EstadoWeb {
  const limpos: DadosEntrada = { ...dados, humor: humorValido(dados.humor) };
  const existente = estado.diario[dia];
  if (semConteudo(limpos)) {
    if (existente === undefined) return estado;
    const resto = Object.fromEntries(Object.entries(estado.diario).filter(([d]) => d !== dia));
    return { ...estado, diario: resto };
  }
  if (existente !== undefined && igual(existente, limpos)) return estado;
  return { ...estado, diario: { ...estado.diario, [dia]: { dia, ...limpos, editadaEm: agora } } };
}

// Datas ISO ordenam como texto; o dia é a chave do mapa, então duas entradas nunca empatam.
const maisRecenteAntes = (a: EntradaDiario, b: EntradaDiario): number => b.dia.localeCompare(a.dia);

// As entradas com conteúdo, da mais recente para a mais antiga.
export function entradasRecentes(estado: EstadoWeb, limite: number): EntradaDiario[] {
  return Object.values(estado.diario).filter(temConteudo).sort(maisRecenteAntes).slice(0, limite);
}

// Minúscula e sem acento: "Otimização" casa com "otimizacao".
export const normalizar = (texto: string): string => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Todas as palavras da consulta precisam aparecer em algum campo da entrada. Consulta vazia
// devolve tudo.
export function buscarEntradas(estado: EstadoWeb, consulta: string, limite: number): EntradaDiario[] {
  // Termo vazio (espaço sobrando) está em qualquer texto e não restringe nada.
  const termos = normalizar(consulta).split(/\s/);
  return Object.values(estado.diario)
    .filter(temConteudo)
    .filter((e) => {
      const alvo = normalizar(`${e.entregue}\n${e.otimizado}\n${e.texto}`);
      return termos.every((t) => alvo.includes(t));
    })
    .sort(maisRecenteAntes)
    .slice(0, limite);
}

// Dias seguidos com entrada, terminando hoje. Se hoje ainda está vazio, a sequência de ontem
// continua valendo (o dia ainda não acabou).
export function sequencia(estado: EstadoWeb, hoje: DataIso): number {
  const tem = (dia: DataIso): boolean => {
    const e = estado.diario[dia];
    return e !== undefined && temConteudo(e);
  };
  let dia = tem(hoje) ? hoje : somarDias(hoje, -1);
  let total = 0;
  while (tem(dia)) {
    total += 1;
    dia = somarDias(dia, -1);
  }
  return total;
}
