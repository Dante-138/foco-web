import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

// Data fixa: o relógio do navegador é congelado para o teste não depender do dia.
const HOJE = new Date('2026-12-11T12:00:00-03:00');

const SECOES = [
  ['hoje', 'Hoje'],
  ['habitos', 'Hábitos'],
  ['rotinas', 'Rotinas'],
  ['tarefas', 'Tarefas'],
  ['agenda', 'Agenda'],
  ['notas', 'Notas'],
  ['foco', 'Foco e alarmes'],
  ['direcao', 'Direção'],
  ['ponte', 'Ponte com o app'],
] as const;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(HOJE);
  await page.goto('./');
});

test('abre na tela Hoje com a data do dia na lateral', async ({ page }) => {
  await expect(page.locator('.lateral-data')).toHaveText('sexta-feira, 11 de dezembro');
  await expect(page.locator('.nav-item[aria-current]')).toHaveAttribute('data-rota', 'hoje');
});

test('mostra a versão e o commit do build', async ({ page }) => {
  await expect(page.locator('.lateral-versao')).toHaveText(/^v\d+\.\d+\.\d+ · ([0-9a-f]{7}|local)$/);
});

for (const [rota, titulo] of SECOES) {
  test(`a seção ${titulo} abre pelo menu e não tem violação de acessibilidade`, async ({ page }) => {
    // A tela de teste tem 500 px: o menu lateral fica recolhido e abre pelo botão.
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await page.locator(`.nav-item[data-rota="${rota}"]`).click();
    await expect(page).toHaveURL(new RegExp(`#${rota}$`));
    await expect(page.locator('.tela h1').first()).toBeVisible();
    await expect(page).toHaveTitle(`${titulo} · Foco`);
    const resultado = await new AxeBuilder({ page })
      .include('.tela')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(resultado.violations).toEqual([]);
  });
}

test('a ponte traz o backup do app e mostra o resumo', async ({ page }) => {
  await page.goto('./#ponte');
  const backup = JSON.stringify({
    versao: 11,
    listas: [{ id: 'l1', nome: 'Casa' }],
    tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Pagar a conta', prazo: '2026-12-12' }],
    habitos: [],
    rotinas: [],
  });
  await page.getByLabel('Backup do app').fill(backup);
  await page.getByRole('button', { name: 'Trazer' }).click();
  await page.getByRole('button', { name: 'Trocar' }).click();
  await expect(page.locator('.cartao', { hasText: 'Trazer do app' }).locator('.ponte-resultado')).toHaveText(
    'Importado.',
  );
  await expect(page.locator('.ponte-resumo')).toContainText('1 tarefas');
});

test('os dados ficam guardados depois de recarregar', async ({ page }) => {
  await page.goto('./#ponte');
  const backup = JSON.stringify({
    versao: 11,
    listas: [{ id: 'l1', nome: 'Casa' }],
    tarefas: [],
    habitos: [{ id: 'h1', nome: 'Ler' }],
    rotinas: [],
  });
  await page.getByLabel('Backup do app').fill(backup);
  await page.getByRole('button', { name: 'Trazer' }).click();
  await page.getByRole('button', { name: 'Trocar' }).click();
  await expect(page.locator('.ponte-resumo')).toContainText('1 hábitos');
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.locator('.ponte-resumo')).toContainText('1 hábitos');
});

// Espera o service worker ficar ativo (sem espera fixa).
async function esperarWorkerAtivo(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const registro = await navigator.serviceWorker.getRegistration();
        return registro?.active?.state ?? 'sem worker';
      }),
    )
    .toBe('activated');
}

test('é instalável: manifest e service worker registrados sem violar a CSP', async ({ page }) => {
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', './manifest.webmanifest');
  await esperarWorkerAtivo(page);
});

test('abre sem internet depois da primeira visita', async ({ page, context }) => {
  await esperarWorkerAtivo(page);
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.locator('.lateral-data')).toHaveText('sexta-feira, 11 de dezembro');
    await expect(page.locator('.lateral-versao')).toHaveText(/^v\d+\.\d+\.\d+ · /);
  } finally {
    await context.setOffline(false);
  }
});

test('manifest e ícones vão à rede primeiro e caem na cópia sem internet', async ({ page, context }) => {
  await esperarWorkerAtivo(page);
  await page.reload();
  // Cópia velha no cache: se o worker a servisse primeiro, o manifest não seria o do build.
  await page.evaluate(async () => {
    const cache = await caches.open('foco-web-v1');
    await cache.put('./manifest.webmanifest', new Response('{"name":"velho"}'));
  });
  const nomeNoManifest = () =>
    page.evaluate(async () => ((await (await fetch('./manifest.webmanifest')).json()) as { name: string }).name);
  expect(await nomeNoManifest()).toBe('Foco');
  await context.setOffline(true);
  try {
    expect(await nomeNoManifest()).toBe('Foco');
  } finally {
    await context.setOffline(false);
  }
});

test('ao trocar a cópia, sai o arquivo com hash que a página não usa e o cache de outro nome', async ({ page }) => {
  await esperarWorkerAtivo(page);
  await page.evaluate(async () => {
    const cache = await caches.open('foco-web-v1');
    await cache.put('./assets/index-versaoantiga.js', new Response('antigo'));
    await caches.open('foco-web-v0');
  });
  // Tirar o registro e recarregar faz o navegador instalar e ativar o worker de novo.
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())?.unregister();
  });
  await page.reload();
  await esperarWorkerAtivo(page);
  const sobras = () =>
    page.evaluate(async () => {
      const cache = await caches.open('foco-web-v1');
      const entradas = (await cache.keys()).map((pedido) => new URL(pedido.url).pathname.split('/').pop());
      return { caches: await caches.keys(), entradas };
    });
  await expect.poll(async () => (await sobras()).caches).toEqual(['foco-web-v1']);
  const { entradas } = await sobras();
  expect(entradas).not.toContain('index-versaoantiga.js');
  expect(entradas).toContain('index.html');
  expect(entradas.some((nome) => nome?.startsWith('index-') && nome.endsWith('.js'))).toBe(true);
});

test('versão nova troca a cópia inteira: a página, os arquivos dela e a saída dos velhos', async ({
  page,
  context,
  request,
}) => {
  await esperarWorkerAtivo(page);
  await page.reload();
  const html = await (await request.get('./index.html')).text();
  const arquivos = Array.from(html.matchAll(/(?:src|href)="(\.\/[^"]*)"/g), (achado) => achado[1] ?? '');
  // Versão velha de mentira: página que aponta um arquivo antigo, guardado com Vary.
  await page.evaluate(async () => {
    const cache = await caches.open('foco-web-v1');
    const cabecalhos = { 'content-type': 'text/html', vary: 'Origin' };
    await cache.put(
      './index.html',
      new Response('<script type="module" src="./assets/velho-000.js"></script>', { headers: cabecalhos }),
    );
    await cache.put('./assets/velho-000.js', new Response('velho', { headers: { vary: 'Origin' } }));
  });
  await page.reload();
  const estado = () =>
    page.evaluate(
      async ({ servidor, esperados }) => {
        const cache = await caches.open('foco-web-v1');
        const pagina = await cache.match('./index.html');
        const guardados = await Promise.all(esperados.map(async (arquivo) => Boolean(await cache.match(arquivo))));
        const entradas = (await cache.keys()).map((pedido) => new URL(pedido.url).pathname);
        return {
          paginaDoServidor: (await pagina?.text()) === servidor,
          todosGuardados: guardados.every(Boolean),
          velhoSaiu: !entradas.includes('/assets/velho-000.js'),
        };
      },
      { servidor: html, esperados: arquivos },
    );
  await expect.poll(estado).toEqual({ paginaDoServidor: true, todosGuardados: true, velhoSaiu: true });
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.locator('.lateral-data')).toHaveText('sexta-feira, 11 de dezembro');
  } finally {
    await context.setOffline(false);
  }
});

test('abrir um arquivo que não é a página não estraga a cópia', async ({ page, context }) => {
  await esperarWorkerAtivo(page);
  await page.goto('./icone-192.png');
  await context.setOffline(true);
  try {
    await page.goto('./');
    await expect(page.locator('.lateral-data')).toHaveText('sexta-feira, 11 de dezembro');
  } finally {
    await context.setOffline(false);
  }
});

test('a navegação revalida a página na rede em vez de aceitar a cópia do cache HTTP', async ({ page, context }) => {
  await esperarWorkerAtivo(page);
  const pedidos: string[] = [];
  context.on('request', async (pedido) => {
    if (pedido.serviceWorker() && new URL(pedido.url()).pathname === '/index.html') {
      pedidos.push((await pedido.allHeaders())['cache-control'] ?? 'sem cache-control');
    }
  });
  // Navegação normal, não recarga: a recarga já manda cache-control por conta do navegador.
  await page.goto('./index.html');
  await expect.poll(() => pedidos.length).toBeGreaterThan(0);
  expect(new Set(pedidos)).toEqual(new Set(['max-age=0']));
});

test('Ctrl+K cria uma tarefa para hoje sem sair do teclado', async ({ page }) => {
  await page.keyboard.press('Control+k');
  await page.getByRole('textbox', { name: 'Buscar ou criar' }).fill('h Revisar o PR');
  await page.keyboard.press('Enter');
  await page.goto('./#tarefas');
  await expect(page.getByText('Revisar o PR')).toBeVisible();
});
