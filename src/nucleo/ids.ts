// Ids curtos e únicos na prática: instante em base 36 mais 8 caracteres aleatórios.
// O aleatório e o instante chegam por parâmetro para o teste ser determinístico.

const ALFABETO = '0123456789abcdefghijklmnopqrstuvwxyz';

export function novoId(aleatorio: () => number, agora: number): string {
  let sufixo = '';
  for (let i = 0; i < 8; i++) {
    const indice = Math.min(ALFABETO.length - 1, Math.floor(aleatorio() * ALFABETO.length));
    sufixo += ALFABETO.charAt(indice);
  }
  return `${Math.max(0, Math.trunc(agora)).toString(36)}${sufixo}`;
}
