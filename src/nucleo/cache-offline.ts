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

/**
 * Só a página do app pode virar o index.html guardado: precisa ser HTML e apontar pelo menos um
 * arquivo de ./assets/. Um ícone, um JSON ou uma página de erro aberta numa aba não passam.
 */
export function ehPaginaDoApp(tipo: string | null, arquivos: readonly string[]): boolean {
  return tipo !== null && tipo.startsWith('text/html') && arquivos.some((arquivo) => arquivo.startsWith('./assets/'));
}

/**
 * O endereço sem a busca: do primeiro `?` até o `#` (ou o fim) sai. Um `?` depois do `#` é do
 * fragmento e fica. O service worker pede a página ao servidor com este endereço, para o que a
 * pessoa compartilhou (?texto=) não sair do aparelho. Só texto: o núcleo não tem URL.
 */
export function semBusca(endereco: string): string {
  const inicioDoFragmento = endereco.indexOf('#');
  const fim = inicioDoFragmento === -1 ? endereco.length : inicioDoFragmento;
  const inicioDaBusca = endereco.slice(0, fim).indexOf('?');
  if (inicioDaBusca === -1) return endereco;
  return endereco.slice(0, inicioDaBusca) + endereco.slice(fim);
}

/** A cópia guardada vista pela troca, para testar a ordem dos passos no PC, sem navegador. */
export interface Copia {
  /** Endereços guardados agora. */
  entradas: () => Promise<string[]>;
  /** Guarda todos os endereços ou rejeita sem guardar nenhum. */
  baixar: (enderecos: readonly string[]) => Promise<void>;
  /** Põe a página nova no lugar da guardada. */
  gravarPagina: () => Promise<void>;
  /** Tira um endereço da cópia. */
  apagar: (endereco: string) => Promise<void>;
}

/**
 * A única mudança na cópia da página. O index.html guardado só muda depois que tudo o que ele
 * aponta está guardado, e só depois de gravá-lo sai o que ele não usa mais. Se qualquer passo
 * falhar, a cópia anterior continua inteira. Obsoleto é só o arquivo com hash (em assets/) que
 * a página nova não aponta: manifest, favicon, ícones e fonte nunca saem. Endereços absolutos;
 * base é o endereço do escopo.
 */
export async function trocarCopia(
  copia: Copia,
  pagina: string,
  arquivos: readonly string[],
  base: string,
): Promise<void> {
  const guardadas = await copia.entradas();
  await copia.baixar(arquivos.filter((arquivo) => arquivo !== pagina && !guardadas.includes(arquivo)));
  await copia.gravarPagina();
  const noAssets = (await copia.entradas()).filter((entrada) => entrada.startsWith(`${base}assets/`));
  await Promise.all(entradasObsoletas(noAssets, arquivos).map((entrada) => copia.apagar(entrada)));
}
