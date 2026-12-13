// Volta do login do Google: lê o que o endereço trouxe e decide, sem tocar no navegador.
// O serviço (src/servicos/google.ts) separa os valores do endereço, entrega para cá e aplica o
// resultado. O `state` é sorteado a cada tentativa e só vale uma vez: sem ele conferido, qualquer
// link preparado faria o site guardar o token de outra conta.

export const DURACAO_MAXIMA_S = 3600;

export interface VoltaBruta {
  state: string | null;
  token: string | null;
  erro: string | null;
  duracao: string | null;
}

export type Volta =
  | { tipo: 'nenhuma' }
  | { tipo: 'estranha' }
  | { tipo: 'recusada' }
  | { tipo: 'conectada'; valor: string; expira: number };

// Os bytes sorteados em hexadecimal minúsculo, dois dígitos por byte.
export function estadoDeLogin(bytes: ArrayLike<number>): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// Só vale número maior que zero, com teto; o resto vale o teto.
function segundosDe(duracao: string | null): number {
  const s = Number(duracao);
  return s > 0 ? Math.min(s, DURACAO_MAXIMA_S) : DURACAO_MAXIMA_S;
}

export function lerVolta(bruta: VoltaBruta, esperado: string | null, agora: number): Volta {
  if (bruta.token === null && bruta.erro === null) return { tipo: 'nenhuma' };
  if (esperado === null || esperado === '' || bruta.state !== esperado) return { tipo: 'estranha' };
  if (bruta.token === null || bruta.token === '') return { tipo: 'recusada' };
  return { tipo: 'conectada', valor: bruta.token, expira: agora + segundosDe(bruta.duracao) * 1000 };
}
