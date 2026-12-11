// Service worker do Foco Web: o site abre sem internet.
// Páginas: rede primeiro, cópia guardada se a rede falhar. Arquivos do build (nomes com hash):
// a cópia guardada primeiro. Pedidos a outros sites (Google) passam direto.

const CACHE = 'foco-web-v1';
const BASICOS = ['./', './index.html', './manifest.webmanifest', './favicon.svg', './icone-192.png'];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(BASICOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

function guardar(pedido, resposta) {
  if (resposta.ok) {
    const copia = resposta.clone();
    void caches.open(CACHE).then((cache) => cache.put(pedido, copia));
  }
  return resposta;
}

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET' || new URL(pedido.url).origin !== self.location.origin) return;
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      fetch(pedido)
        .then((resposta) => guardar('./index.html', resposta))
        .catch(() => caches.match('./index.html')),
    );
    return;
  }
  evento.respondWith(
    caches.match(pedido).then((guardado) => guardado ?? fetch(pedido).then((r) => guardar(pedido, r))),
  );
});
