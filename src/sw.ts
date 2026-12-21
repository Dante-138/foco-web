// Service worker do Foco Web: o site abre sem internet. O build o publica como sw.js (ver
// vite.config.ts) e o main.ts o registra. As decisões (o que guardar, o que apagar, qual
// estratégia) são do núcleo; aqui só se executa.
//
// A regra da cópia: o index.html guardado só muda depois que tudo o que ele aponta está guardado,
// e só depois de gravá-lo sai da cópia o que ele não usa. Se um passo falhar, a cópia anterior
// continua inteira. Ninguém além da troca (trocar) grava o index.html.
//
// - Instalação: baixa o index.html atual e faz a troca.
// - Navegação: vai à rede revalidando; com resposta 200, responde com ela e faz a troca. Sem
//   internet, responde com o index.html guardado. O endereço vai à rede sem a busca (?texto=...):
//   o que a pessoa compartilhou não sai do aparelho, e a página lê a busca do endereço dela.
// - Ativação: apaga caches de outro nome e assume as páginas.
// - Arquivos com hash (assets/): cópia primeiro. O resto (manifest, favicon, ícones): rede
//   primeiro, cópia sem internet. Pedidos a outros sites (Firebase) passam direto.

import {
  arquivosDaPagina,
  ehPaginaDoApp,
  semBusca,
  trocarCopia,
  usaCopiaPrimeiro,
  type Copia,
} from './nucleo/cache-offline.ts';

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

// Uma troca por vez: duas navegações ao mesmo tempo não se atravessam. Troca que falha não trava
// as seguintes.
let fila: Promise<unknown> = Promise.resolve();
function naFila(trabalho: () => Promise<void>): Promise<void> {
  const vez = fila.then(trabalho);
  fila = vez.catch(() => undefined);
  return vez;
}

async function trocar(resposta: Response): Promise<void> {
  const arquivos = arquivosDaPagina(await resposta.clone().text());
  if (!ehPaginaDoApp(resposta.headers.get('content-type'), arquivos)) {
    throw new Error('a resposta não é a página do app');
  }
  const cache = await caches.open(CACHE);
  const copia: Copia = {
    entradas: async () => (await cache.keys()).map((pedido) => pedido.url),
    baixar: (enderecos) => cache.addAll(enderecos.map((alvo) => new Request(alvo, { cache: 'reload' }))),
    gravarPagina: () => cache.put(endereco(PAGINA), resposta),
    apagar: async (alvo) => {
      await cache.delete(alvo, SEM_VARY);
    },
  };
  await trocarCopia(copia, endereco(PAGINA), arquivos.map(endereco), ESCOPO.href);
}

async function instalar(): Promise<void> {
  const resposta = await fetch(new Request(endereco(PAGINA), { cache: 'reload' }));
  if (resposta.status !== 200) throw new Error(`index.html respondeu ${resposta.status}`);
  await naFila(() => trocar(resposta));
}

async function ativar(): Promise<void> {
  const nomes = await caches.keys();
  await Promise.all(nomes.filter((nome) => nome !== CACHE).map((nome) => caches.delete(nome)));
  await self.clients.claim();
}

async function navegar(evento: EventoDePedido, pedido: Request): Promise<Response> {
  try {
    // Revalida: o cache HTTP do navegador não pode devolver um index.html velho. Com busca no
    // endereço (texto compartilhado), o pedido à rede vai sem ela; redirect manual é o modo de um
    // pedido de navegação (resposta que seguiu redirecionamento não responde uma navegação).
    const alvo = semBusca(pedido.url);
    const resposta =
      alvo === pedido.url
        ? await fetch(pedido, { cache: 'no-cache' })
        : await fetch(alvo, { cache: 'no-cache', redirect: 'manual' });
    if (resposta.status === 200) {
      const paraTrocar = resposta.clone();
      evento.waitUntil(naFila(() => trocar(paraTrocar)).catch(() => undefined));
    }
    return resposta;
  } catch {
    return (await caches.match(endereco(PAGINA), SEM_VARY)) ?? Response.error();
  }
}

async function redePrimeiro(evento: EventoDePedido, pedido: Request): Promise<Response> {
  try {
    const resposta = await fetch(pedido);
    // O index.html só é gravado pela troca.
    if (resposta.status === 200 && pedido.url !== endereco(PAGINA)) {
      evento.waitUntil(guardar(pedido.url, resposta.clone()));
    }
    return resposta;
  } catch {
    return (await caches.match(pedido.url, SEM_VARY)) ?? Response.error();
  }
}

async function copiaPrimeiro(evento: EventoDePedido, pedido: Request): Promise<Response> {
  const guardado = await caches.match(pedido, SEM_VARY);
  if (guardado) return guardado;
  const resposta = await fetch(pedido);
  if (resposta.status === 200) evento.waitUntil(guardar(pedido, resposta.clone()));
  return resposta;
}

self.addEventListener('install', (evento) => {
  evento.waitUntil(instalar());
  void self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(ativar());
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  const url = new URL(pedido.url);
  if (pedido.method !== 'GET' || url.origin !== ESCOPO.origin) return;
  if (pedido.mode === 'navigate') {
    evento.respondWith(navegar(evento, pedido));
  } else if (usaCopiaPrimeiro(url.pathname, ESCOPO.pathname)) {
    evento.respondWith(copiaPrimeiro(evento, pedido));
  } else {
    evento.respondWith(redePrimeiro(evento, pedido));
  }
});
