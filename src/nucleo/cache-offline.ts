// Decisões do service worker sobre a cópia guardada para abrir sem internet. O sw.ts só
// executa: o que guardar, o que apagar e como responder é decidido aqui, em funções puras.

/** Endereços do próprio site que o HTML aponta (src e href em "./..."), sem repetição. */
export function arquivosDaPagina(html: string): string[] {
  const achados = Array.from(html.matchAll(/(?:src|href)="(\.\/[^"]*)"/g)).flatMap((achado) => achado.slice(1));
  return Array.from(new Set(achados));
}

/** O que está guardado e a página atual não usa mais (arquivos com hash de versões antigas). */
export function entradasObsoletas(entradas: readonly string[], mantidas: readonly string[]): string[] {
  return entradas.filter((entrada) => !mantidas.includes(entrada));
}

/**
 * Arquivos de assets/ levam hash no nome (o conteúdo nunca muda sob o mesmo endereço): a cópia
 * guardada vale primeiro. O resto (manifest, favicon, ícones) vai à rede primeiro, para quem
 * instalou receber a versão nova, e só cai na cópia sem internet. A base é o caminho do escopo.
 */
export function usaCopiaPrimeiro(caminho: string, base: string): boolean {
  return caminho.startsWith(`${base}assets/`);
}
