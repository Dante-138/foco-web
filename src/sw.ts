// Service worker do Foco Web: o site abre sem internet. O build o publica como sw.js (ver
// vite.config.ts) e o main.ts o registra. As decisões (o que guardar, o que apagar, qual
// estratégia) são do núcleo; aqui só se executa.
//
// - Instalação: baixa o index.html atual e guarda ele e tudo o que ele aponta (scripts, estilos,
//   favicon, manifest), então o site já abre offline logo após a primeira visita.
// - Ativação: apaga da cópia o que o index.html atual não usa (arquivos com hash de versões
//   antigas) e qualquer cache de outro nome.
// - Páginas e arquivos sem hash (manifest, favicon, ícones): rede primeiro, cópia sem internet.
// - Arquivos com hash (assets/): cópia primeiro. Pedidos a outros sites (Google) passam direto.

import { arquivosDaPagina, entradasObsoletas, usaCopiaPrimeiro } from './nucleo/cache-offline.ts';

interface EventoEstendido extends Event {
  waitUntil: (trabalho: Promise<unknown>) => void;
}
interface EventoDePedido extends EventoEstendido {
  request: Request;
  respondWith: (resposta: Promise<Response>) => void;
}
interface EscopoDoWorker {
  registration: { scope: string };
  skipWaiting: () => Promise<void>;
  clients: { claim: () => Promise<void> };
  addEventListener: ((tipo: 'install' | 'activate', ouvinte: (evento: EventoEstendido) => void) => void) &
    ((tipo: 'fetch', ouvinte: (evento: EventoDePedido) => void) => void);
}
// Só o que este arquivo usa do escopo do worker: o lib "DOM" do projeto não tem os tipos dele.
declare const self: EscopoDoWorker;

const CACHE = 'foco-web-v1';
const PAGINA = './index.html';
const ESCOPO = new URL(self.registration.scope);
// O servidor responde com Vary: Origin e o navegador manda Origin nos módulos e estilos com
// crossorigin: sem isto, a cópia guardada não casa com o pedido da página e o offline falha.
const SEM_VARY = { ignoreVary: true };

function endereco(relativo: string): string {
  return new URL(relativo, ESCOPO).href;
}

async function guardar(chave: string | Request, resposta: Response): Promise<void> {
  const cache = await caches.open(CACHE);
  await cache.put(chave, resposta);
}

async function instalar(): Promise<void> {
  const resposta = await fetch(new Request(endereco(PAGINA), { cache: 'reload' }));
  if (!resposta.ok) throw new Error(`index.html respondeu ${resposta.status}`);
  const arquivos = arquivosDaPagina(await resposta.clone().text());
  const cache = await caches.open(CACHE);
  await cache.put(endereco(PAGINA), resposta);
  await cache.addAll(arquivos.map((arquivo) => new Request(endereco(arquivo), { cache: 'reload' })));
}

async function limpar(): Promise<void> {
  const cache = await caches.open(CACHE);
  const pagina = await cache.match(endereco(PAGINA));
  if (pagina) {
    const mantidas = [PAGINA, ...arquivosDaPagina(await pagina.text())].map(endereco);
    const entradas = (await cache.keys()).map((pedido) => pedido.url);
    await Promise.all(entradasObsoletas(entradas, mantidas).map((url) => cache.delete(url)));
  }
  const nomes = await caches.keys();
  await Promise.all(nomes.filter((nome) => nome !== CACHE).map((nome) => caches.delete(nome)));
  await self.clients.claim();
}

async function redePrimeiro(evento: EventoDePedido, pedido: Request, chave: string): Promise<Response> {
  try {
    const resposta = await fetch(pedido);
    if (resposta.ok) evento.waitUntil(guardar(chave, resposta.clone()));
    return resposta;
  } catch {
    return (await caches.match(chave, SEM_VARY)) ?? Response.error();
  }
}

async function copiaPrimeiro(evento: EventoDePedido, pedido: Request): Promise<Response> {
  const guardado = await caches.match(pedido, SEM_VARY);
  if (guardado) return guardado;
  const resposta = await fetch(pedido);
  if (resposta.ok) evento.waitUntil(guardar(pedido, resposta.clone()));
  return resposta;
}

self.addEventListener('install', (evento) => {
  evento.waitUntil(instalar());
  void self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(limpar());
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  const url = new URL(pedido.url);
  if (pedido.method !== 'GET' || url.origin !== ESCOPO.origin) return;
  if (pedido.mode === 'navigate') {
    evento.respondWith(redePrimeiro(evento, pedido, endereco(PAGINA)));
  } else if (usaCopiaPrimeiro(url.pathname, ESCOPO.pathname)) {
    evento.respondWith(copiaPrimeiro(evento, pedido));
  } else {
    evento.respondWith(redePrimeiro(evento, pedido, pedido.url));
  }
});
