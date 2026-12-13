import type { Page, Request } from '@playwright/test';
import { expect, test } from './fixtures.ts';

// Entrada de fora: o que a folha de compartilhar e os atalhos do ícone do site instalado abrem é
// um endereço (?titulo, ?texto, ?url, ?nova). Aqui só se confere o endereço: a folha de
// compartilhar e o menu do ícone são do sistema. Nada é gravado sem a pessoa escolher.

const URL_A = 'https://exemplo.test/a';
const hash = (page: Page): string => new URL(page.url()).hash;
const campo = (page: Page) => page.getByRole('textbox', { name: 'Capturar' });
const caixa = (page: Page, titulo: string) =>
  page.locator('.cartao', { has: page.getByRole('heading', { name: titulo, exact: true }) });
const rotaAberta = (page: Page) => page.locator('.nav-item[aria-current]');

test('o texto compartilhado cai no campo da captura da Hoje, uma linha, com o foco, e só grava se a pessoa escolher', async ({
  page,
}) => {
  const busca = new URLSearchParams({
    titulo: 'Artigo <b>forte</b>',
    texto: 'resumo\nem duas linhas',
    url: URL_A,
  });
  await page.goto(`./?${busca.toString()}`);
  await expect(rotaAberta(page)).toHaveAttribute('data-rota', 'hoje');
  const esperado = `Artigo <b>forte</b> resumo em duas linhas ${URL_A}`;
  await expect(campo(page)).toHaveValue(esperado);
  await expect(campo(page)).toBeFocused();
  expect(page.url()).not.toMatch(/titulo=|texto=|url=/);
  expect(hash(page)).toBe('#hoje');
  await expect(caixa(page, 'Ideias')).toContainText('Nenhuma ideia');

  await page.getByRole('button', { name: 'Ideia', exact: true }).click();
  await expect(caixa(page, 'Ideias').getByText(esperado)).toBeVisible();
  await expect(caixa(page, 'Ideias').locator('b')).toHaveCount(0);
  await expect(campo(page)).toHaveValue('');

  await page.reload();
  await expect(rotaAberta(page)).toHaveAttribute('data-rota', 'hoje');
  await expect(campo(page)).toHaveValue('');
});

test('a barra de captura recebe o texto de fora uma vez só: ao voltar para a Hoje o campo está vazio', async ({
  page,
}) => {
  await page.goto('./?texto=Revisar%20o%20plano');
  await expect(campo(page)).toHaveValue('Revisar o plano');
  await page.locator('.abas a[data-rota="tarefas"]').click();
  await expect(rotaAberta(page)).toHaveAttribute('data-rota', 'tarefas');
  await page.locator('.abas a[data-rota="hoje"]').click();
  await expect(rotaAberta(page)).toHaveAttribute('data-rota', 'hoje');
  await expect(campo(page)).toHaveValue('');
});

test('nova=tarefa só leva o foco ao campo vazio e sai do endereço', async ({ page }) => {
  await page.goto('./?nova=tarefa');
  await expect(rotaAberta(page)).toHaveAttribute('data-rota', 'hoje');
  await expect(campo(page)).toBeFocused();
  await expect(campo(page)).toHaveValue('');
  expect(page.url()).not.toContain('nova=');
});

test('entrada que não vale deixa o campo vazio e não mexe nas outras chaves do endereço', async ({ page }) => {
  await page.goto('./?nova=xyz&texto=&chave=1');
  await expect(rotaAberta(page)).toHaveAttribute('data-rota', 'hoje');
  await expect(campo(page)).toHaveValue('');
  expect(page.url()).toContain('chave=1');
});

test('entrada que não vale também sai do endereço e não muda a tela do hash', async ({ page }) => {
  await page.goto('./?nova=xyz&texto=&chave=1#tarefas');
  await expect(rotaAberta(page)).toHaveAttribute('data-rota', 'tarefas');
  expect(page.url()).not.toMatch(/nova=|texto=/);
  expect(page.url()).toContain('chave=1');
  expect(hash(page)).toBe('#tarefas');
});

test('texto de 3000 caracteres entra cortado, com … no fim, dentro do limite, e o aviso aparece', async ({ page }) => {
  await page.goto(`./?texto=${encodeURIComponent('palavra '.repeat(375))}`);
  await expect(campo(page)).toHaveValue(/palavra…$/);
  const valor = await campo(page).inputValue();
  expect(valor.length).toBeLessThanOrEqual(2000);
  await expect(page.locator('.aviso')).toHaveText('Texto longo: ficou só o começo');
});

test('cada atalho do manifesto abre a tela certa', async ({ page }) => {
  await page.goto('./');
  const atalhos = await page.evaluate(
    async () => ((await (await fetch('./manifest.webmanifest')).json()) as { shortcuts?: { url: string }[] }).shortcuts,
  );
  expect(atalhos).toHaveLength(4);
  for (const { url } of atalhos ?? []) {
    await page.goto(url);
    if (url.includes('?')) {
      await expect(rotaAberta(page)).toHaveAttribute('data-rota', 'hoje');
      await expect(campo(page)).toBeFocused();
    } else {
      await expect(rotaAberta(page)).toHaveAttribute('data-rota', url.slice(url.indexOf('#') + 1));
    }
  }
});

test('sem internet depois da primeira visita, o texto compartilhado ainda abre a Hoje com o campo preenchido', async ({
  page,
  context,
}) => {
  await page.goto('./');
  await expect
    .poll(() =>
      page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state ?? 'sem worker'),
    )
    .toBe('activated');
  await context.setOffline(true);
  try {
    await page.goto('./?texto=Revisar%20o%20plano');
    await expect(rotaAberta(page)).toHaveAttribute('data-rota', 'hoje');
    await expect(campo(page)).toHaveValue('Revisar o plano');
  } finally {
    await context.setOffline(false);
  }
});

test('com o service worker ativo, o texto compartilhado não vai ao servidor nem no endereço nem no referer', async ({
  page,
  context,
}) => {
  await page.goto('./');
  await expect
    .poll(() =>
      page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state ?? 'sem worker'),
    )
    .toBe('activated');

  // Todo pedido que vai à rede: os do service worker e os da página que ele não respondeu.
  const daRede = new Set<Request>();
  const doWorker = new Set<Request>();
  context.on('request', (pedido) => {
    if (pedido.serviceWorker() === null) return;
    doWorker.add(pedido);
    daRede.add(pedido);
  });
  context.on('response', (resposta) => {
    if (!resposta.fromServiceWorker()) daRede.add(resposta.request());
  });

  const busca = new URLSearchParams({ titulo: 'Artigo', texto: 'ler segredo-de-teste hoje', url: URL_A });
  await page.goto(`./?${busca.toString()}`);
  await expect(campo(page)).toHaveValue(`Artigo ler segredo-de-teste hoje ${URL_A}`);

  const pagina = new URL('./', page.url()).href;
  // O pedido da página ao servidor feito pelo worker foi visto (senão o teste passaria de mãos vazias).
  const daPagina = (pedido: Request): boolean => {
    const alvo = new URL(pedido.url());
    return `${alvo.origin}${alvo.pathname}` === pagina;
  };
  await expect.poll(() => [...doWorker].some(daPagina)).toBe(true);
  expect(daRede.size).toBeGreaterThan(0);
  for (const pedido of daRede) {
    const referer = (await pedido.allHeaders())['referer'] ?? '';
    expect(pedido.url(), 'endereço do pedido').not.toMatch(/segredo-de-teste|texto=/);
    expect(referer, `referer do pedido a ${pedido.url()}`).not.toContain('segredo-de-teste');
  }
});
