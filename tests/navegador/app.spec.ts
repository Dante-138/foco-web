import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { novoId } from '../../src/nucleo/ids.ts';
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

test('na tela Hoje vazia, um ponto médio separa o texto do atalho', async ({ page }) => {
  const tela = page.locator('.tela');
  await expect(tela).toContainText('Nada na agenda · Abrir agenda');
  await expect(tela).toContainText('Sem metas · Definir metas');
});

test('mostra a versão e o commit do build', async ({ page }) => {
  await expect(page.locator('.lateral-versao')).toHaveText(/^v\d+\.\d+\.\d+ · ([0-9a-f]{7}|local)$/);
});

for (const [rota, titulo] of SECOES) {
  test(`a seção ${titulo} abre pelo menu e não tem violação de acessibilidade`, async ({ page }) => {
    // A tela de teste tem 500 px: o menu lateral fica recolhido e abre pelo botão.
    await page.getByRole('button', { name: 'Mais', exact: true }).click();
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

const ABAS = [
  ['hoje', 'Hoje'],
  ['habitos', 'Hábitos'],
  ['rotinas', 'Rotinas'],
  ['tarefas', 'Tarefas'],
] as const;

test('a barra de abas do celular tem as quatro abas do app e o Mais, e marca a aba atual', async ({ page }) => {
  const abas = page.getByRole('navigation', { name: 'Abas' });
  await expect(abas).toBeVisible();
  for (const [rota, titulo] of ABAS) {
    await expect(abas.getByRole('link', { name: titulo, exact: true })).toHaveAttribute('href', `#${rota}`);
  }
  await expect(abas.getByRole('button', { name: 'Mais', exact: true })).toBeVisible();
  await expect(abas.locator('[aria-current]')).toHaveCount(1);
  await expect(abas.getByRole('link', { name: 'Hoje', exact: true })).toHaveAttribute('aria-current', '');
  await abas.getByRole('link', { name: 'Hábitos', exact: true }).click();
  await expect(page).toHaveURL(/#habitos$/);
  await expect(abas.locator('[aria-current]')).toHaveCount(1);
  await expect(abas.getByRole('link', { name: 'Hábitos', exact: true })).toHaveAttribute('aria-current', '');
});

test('a barra de abas não tem violação de acessibilidade, nem com a lateral aberta', async ({ page }) => {
  const analisar = async () =>
    (await new AxeBuilder({ page }).include('.abas').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze())
      .violations;
  expect(await analisar()).toEqual([]);
  await page.getByRole('button', { name: 'Mais', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mais', exact: true })).toHaveAttribute('aria-expanded', 'true');
  expect(await analisar()).toEqual([]);
});

test('a barra de abas só existe no celular: some na janela larga e volta na estreita', async ({ page }) => {
  await expect(page.locator('.abas')).toBeVisible();
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect(page.locator('.abas')).toBeHidden();
  await expect(page.locator('.lateral')).toBeVisible();
  await expect(page.locator('.lateral .nav-item[data-rota="hoje"]')).toBeVisible();
  await page.setViewportSize({ width: 500, height: 800 });
  await expect(page.locator('.abas')).toBeVisible();
});

test('no celular a lateral fechada não recebe foco e o Mais a abre e fecha', async ({ page }) => {
  const itens = page.locator('.lateral .nav-item');
  await expect(itens.first()).toBeHidden();
  // Nenhum controle da lateral fechada aceita foco: todos são tentados, um por um.
  const controles = page.locator('.lateral a, .lateral button');
  expect(await controles.count()).toBeGreaterThan(0);
  const aceitaramFoco = await controles.evaluateAll(
    (lista) =>
      lista.filter((controle) => {
        (controle as HTMLElement).focus();
        return document.activeElement === controle;
      }).length,
  );
  expect(aceitaramFoco).toBe(0);
  await page.getByRole('button', { name: 'Mais', exact: true }).click();
  await expect(itens.first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Mais', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(itens.first()).toBeHidden();
});

test('no celular o Mais leva o foco para dentro do menu e fechar o devolve ao Mais', async ({ page }) => {
  const mais = page.getByRole('button', { name: 'Mais', exact: true });
  const focoNaLateral = page.locator('.lateral :focus');
  await mais.focus();
  await page.keyboard.press('Enter');
  await expect(mais).toHaveAttribute('aria-expanded', 'true');
  await expect(focoNaLateral).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(mais).toHaveAttribute('aria-expanded', 'false');
  await expect(mais).toBeFocused();
  // Escolher uma seção no menu também o fecha, e o foco não fica num link escondido.
  await page.keyboard.press('Enter');
  await expect(focoNaLateral).toHaveCount(1);
  await page.locator('.lateral .nav-item[data-rota="tarefas"]').click();
  await expect(page).toHaveURL(/#tarefas$/);
  await expect(mais).toHaveAttribute('aria-expanded', 'false');
  await expect(mais).toBeFocused();
});

test('no celular o Escape fecha uma camada por vez: a paleta aberta do menu e depois o menu', async ({ page }) => {
  const mais = page.getByRole('button', { name: 'Mais', exact: true });
  const botaoDaPaleta = page.locator('.lateral .botao-paleta');
  const paleta = page.getByRole('dialog', { name: 'Buscar ou criar' });
  const campo = paleta.getByRole('textbox', { name: 'Buscar ou criar' });
  await mais.focus();
  await page.keyboard.press('Enter');
  await expect(botaoDaPaleta).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(campo).toBeFocused();
  // O primeiro Escape é da paleta: o menu continua aberto e o foco volta ao botão que a abriu.
  await page.keyboard.press('Escape');
  await expect(paleta).toHaveCount(0);
  await expect(mais).toHaveAttribute('aria-expanded', 'true');
  await expect(botaoDaPaleta).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(mais).toHaveAttribute('aria-expanded', 'false');
  await expect(mais).toBeFocused();
  // Escolher uma seção na paleta aberta do menu fecha os dois, e o foco não fica no menu escondido.
  await page.keyboard.press('Enter');
  await expect(botaoDaPaleta).toBeFocused();
  await page.keyboard.press('Enter');
  await campo.fill('Tarefas');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#tarefas$/);
  await expect(paleta).toHaveCount(0);
  await expect(mais).toHaveAttribute('aria-expanded', 'false');
  await expect(mais).toBeFocused();
});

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

// Arquivos de demonstração criados aqui: nenhum dado real do Keep.
const arquivoKeep = (nome: string, conteudo: string | Buffer): { name: string; mimeType: string; buffer: Buffer } => ({
  name: nome,
  mimeType: 'application/json',
  buffer: Buffer.from(conteudo),
});

test('a ponte importa notas do Keep, conta erros, desfaz e reimporta sem duplicar', async ({ page }) => {
  await page.goto('./#ponte');
  const arquivos = [
    arquivoKeep(
      'Compras.json',
      JSON.stringify({
        title: 'Compras de demonstração',
        listContent: [{ text: 'pão', isChecked: false }],
        createdTimestampUsec: 1_700_000_000_000_000,
        userEditedTimestampUsec: 1_700_000_100_000_000,
      }),
    ),
    arquivoKeep(
      'Ideia.json',
      JSON.stringify({
        title: 'Ideia de demonstração',
        textContent: 'texto',
        createdTimestampUsec: 1_700_000_200_000_000,
      }),
    ),
    arquivoKeep('Quebrado.json', '{isto nao e json'),
    // JSON válido, mas acima de 1 MiB: sem o teto entraria como nota.
    arquivoKeep('Enorme.json', JSON.stringify({ title: 'Enorme de demonstração', textContent: 'x'.repeat(1_048_576) })),
  ];
  const campo = page.getByLabel('Arquivos do Google Keep');
  const resultado = page.locator('.cartao', { hasText: 'Importar do Google Keep' }).locator('.ponte-resultado');
  const cartoes = page.locator('.nota-cartao');
  const notas = async (): Promise<void> => {
    await page.goto('./#notas');
    await expect(page.locator('.tela h1').first()).toBeVisible();
  };

  // Importar: o arquivo quebrado e o acima do teto entram como erro.
  await campo.setInputFiles(arquivos);
  await expect(
    page.getByText('Importar do Keep: 2 novas, 0 atualizadas, 0 ignoradas, 2 com erro. Aplicar?'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(resultado).toHaveText('Importado: 2 novas, 0 atualizadas, 0 ignoradas, 2 com erro.');
  await notas();
  await expect(cartoes).toHaveCount(2);
  await expect(page.getByLabel('Compras de demonstração')).toBeVisible();

  // Desfazer repõe só as notas: a marcação do diário feita nos segundos do aviso fica.
  await page.goto('./#diario');
  await page.getByRole('button', { name: /^Humor 3/ }).click();
  await expect(page.locator('.diario-status')).toContainText('Salvo às');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await notas();
  await expect(cartoes).toHaveCount(0);
  await page.goto('./#diario');
  await expect(page.locator('.diario-status')).toContainText('Salvo às');

  // Importar de novo depois do desfazer põe as duas de volta; mais uma vez, só atualiza.
  await page.goto('./#ponte');
  await campo.setInputFiles(arquivos);
  await page.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(resultado).toHaveText('Importado: 2 novas, 0 atualizadas, 0 ignoradas, 2 com erro.');
  await campo.setInputFiles(arquivos);
  await expect(
    page.getByText('Importar do Keep: 0 novas, 2 atualizadas, 0 ignoradas, 2 com erro. Aplicar?'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(resultado).toHaveText('Importado: 0 novas, 2 atualizadas, 0 ignoradas, 2 com erro.');
  await notas();
  await expect(cartoes).toHaveCount(2);
});

function cartaoBackup(page: Page) {
  return page.locator('.cartao', { hasText: 'Backup completo do site' });
}

test('importar backup recusa arquivo acima do teto sem abrir folha e limpa o campo', async ({ page }) => {
  await page.goto('./#ponte');
  const campo = page.getByLabel('Arquivo de backup');
  await campo.setInputFiles({
    name: 'grande.json',
    mimeType: 'application/json',
    buffer: Buffer.alloc(20 * 1024 * 1024 + 1, ' '),
  });
  await expect(cartaoBackup(page).locator('.ponte-resultado')).toHaveText(
    'Arquivo grande demais para um backup do Foco.',
  );
  await expect(folhasAbertas(page)).toHaveCount(0);
  await expect(campo).toHaveValue('');
});

test('importar backup com arquivo vazio diz que o arquivo está vazio', async ({ page }) => {
  await page.goto('./#ponte');
  const campo = page.getByLabel('Arquivo de backup');
  await campo.setInputFiles(arquivoKeep('vazio.json', ''));
  await expect(cartaoBackup(page).locator('.ponte-resultado')).toHaveText('O arquivo está vazio.');
  await expect(folhasAbertas(page)).toHaveCount(0);
  await expect(campo).toHaveValue('');
});

test('importar backup pequeno e válido pergunta, e o mesmo arquivo pergunta de novo depois de cancelar', async ({
  page,
}) => {
  await page.goto('./#ponte');
  const campo = page.getByLabel('Arquivo de backup');
  const backup = arquivoKeep(
    'backup.json',
    JSON.stringify({
      formato: 'foco-web-backup',
      versao: 1,
      exportadoEm: 1_700_000_000_000,
      app: { versao: 11, listas: [{ id: 'l1', nome: 'Casa' }], tarefas: [], habitos: [], rotinas: [] },
    }),
  );
  for (const vez of [1, 2]) {
    await campo.setInputFiles(backup);
    await expect(folhasAbertas(page).getByText('Trocar os dados do app por este backup?')).toBeVisible();
    await folhasAbertas(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(folhasAbertas(page), `vez ${String(vez)}`).toHaveCount(0);
  }
});

test('a lista de sugestões de etiqueta tem id válido numa nota importada do Keep', async ({ page }) => {
  await page.goto('./#ponte');
  await page.getByLabel('Arquivos do Google Keep').setInputFiles(
    arquivoKeep(
      'Minha nota.json',
      JSON.stringify({
        title: 'Nota de demonstração',
        textContent: 'texto',
        createdTimestampUsec: 1_700_000_000_000_000,
      }),
    ),
  );
  await page.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(page.locator('.cartao', { hasText: 'Importar do Google Keep' }).locator('.ponte-resultado')).toHaveText(
    'Importado: 1 novas, 0 atualizadas, 0 ignoradas.',
  );
  await page.goto('./#notas');
  await page.getByLabel('Nota de demonstração').click();
  const campo = folhasAbertas(page).getByLabel('Nova etiqueta');
  await expect(campo).toBeVisible();
  const lista = await campo.getAttribute('list');
  expect(lista).toMatch(/^[A-Za-z0-9_-]+$/);
  await expect(folhasAbertas(page).locator(`datalist[id="${lista ?? ''}"]`)).toHaveCount(1);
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

// Espera o worker assentar o que estava gravando (sem espera fixa): pede um arquivo que ele guarda
// depois de responder e espera a cópia aparecer. Não é garantia formal de ordem (cada gravação do
// worker corre por conta própria), mas a gravação de antes foi pedida uma ida à rede mais cedo.
async function esperarGravacoes(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const cache = await caches.open('foco-web-v1');
    await cache.delete('./icone-512.png', { ignoreVary: true });
    // O corpo é lido até o fim: pedido pela metade seria abortado na navegação seguinte.
    await (await fetch('./icone-512.png')).arrayBuffer();
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const cache = await caches.open('foco-web-v1');
        return Boolean(await cache.match('./icone-512.png', { ignoreVary: true }));
      }),
    )
    .toBe(true);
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

test('a fonte entra na cópia na primeira visita e a tela abre com ela sem internet', async ({ page, context }) => {
  await esperarWorkerAtivo(page);
  // Nada foi pedido pela página com o worker no controle: a fonte só está na cópia se a
  // instalação a baixou (o index.html a aponta pelo preload).
  const guardada = () =>
    page.evaluate(async () => {
      const cache = await caches.open('foco-web-v1');
      return Boolean(await cache.match('./fonts/inter-latin.woff2', { ignoreVary: true }));
    });
  expect(await guardada()).toBe(true);
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.locator('.lateral-data')).toHaveText('sexta-feira, 11 de dezembro');
    const estado = () =>
      page.evaluate(async () => {
        const resposta = await fetch('./fonts/inter-latin.woff2');
        await document.fonts.ready;
        return { status: resposta.status, carregada: document.fonts.check('16px Inter') };
      });
    await expect.poll(estado).toEqual({ status: 200, carregada: true });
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
  // Versão velha de mentira: página que aponta um arquivo antigo. O arquivo fica guardado como o
  // navegador guarda um módulo: o pedido leva o cabeçalho que o Vary da resposta cita, e apagar
  // pelo endereço só casa com ele ignorando o Vary.
  await page.evaluate(async () => {
    const cache = await caches.open('foco-web-v1');
    const cabecalhos = { 'content-type': 'text/html', vary: 'Origin' };
    await cache.put(
      './index.html',
      new Response('<script type="module" src="./assets/velho-000.js"></script>', { headers: cabecalhos }),
    );
    await cache.put(
      new Request('./assets/velho-000.js', { headers: { 'x-versao': 'velha' } }),
      new Response('velho', { headers: { vary: 'x-versao' } }),
    );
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
  // O worker decide o que guardar depois de entregar a resposta: espera ele assentar.
  await esperarGravacoes(page);
  await context.setOffline(true);
  try {
    await page.goto('./');
    await expect(page.locator('.lateral-data')).toHaveText('sexta-feira, 11 de dezembro');
  } finally {
    await context.setOffline(false);
  }
});

test('buscar o index.html por fetch não mexe na página guardada: só a troca a grava', async ({ page }) => {
  await esperarWorkerAtivo(page);
  // Página guardada de mentira: se o worker gravasse a resposta de um fetch comum, ela sumiria.
  await page.evaluate(async () => {
    const cache = await caches.open('foco-web-v1');
    await cache.put('./index.html', new Response('marcador', { headers: { 'content-type': 'text/html' } }));
    await (await fetch('./index.html')).text();
  });
  await esperarGravacoes(page);
  const guardada = await page.evaluate(async () => {
    const cache = await caches.open('foco-web-v1');
    return (await cache.match('./index.html', { ignoreVary: true }))?.text();
  });
  expect(guardada).toBe('marcador');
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

function caixa(page: Page, titulo: string) {
  return page.locator('.cartao', { has: page.getByRole('heading', { name: titulo, exact: true }) });
}

test('a captura anota ideia e problema em listas do app, que aparecem na tela Tarefas', async ({ page }) => {
  const campo = page.getByRole('textbox', { name: 'Capturar' });
  await expect(campo).toHaveAttribute('maxlength', '2000');
  await expect(caixa(page, 'Ideias')).toContainText('Nenhuma ideia');

  await campo.fill('Painel de ideias');
  await campo.press('Enter');
  await expect(caixa(page, 'Ideias').getByText('Painel de ideias')).toBeVisible();
  await expect(campo).toHaveValue('');

  await campo.fill('Alarme não toca');
  await page.getByRole('button', { name: 'Problema', exact: true }).click();
  await expect(caixa(page, 'Problemas').getByText('Alarme não toca')).toBeVisible();

  await campo.press('Enter');
  await expect(campo).toBeFocused();
  await expect(caixa(page, 'Ideias').locator('li')).toHaveCount(1);

  await page.goto('./#tarefas');
  await expect(page.locator('.lista-nome', { hasText: /^Ideias$/ })).toHaveCount(1);
  await expect(page.locator('.lista-nome', { hasText: /^Problemas$/ })).toHaveCount(1);
});

const DA_CAIXA = [
  { lista: 'ideias', nome: 'Ideias', caixa: 'Ideias', link: 'Ver todas as ideias', texto: 'Ideia' },
  { lista: 'problemas', nome: 'Problemas', caixa: 'Problemas', link: 'Ver todos os problemas', texto: 'Problema' },
];

const tarefasReservadas = (lista: string, texto: string, quantas: number) =>
  Array.from({ length: quantas }, (_, n) => ({
    id: `${lista}-${String(n + 1)}`,
    listaId: lista,
    titulo: `${texto} ${String(n + 1)}`,
    criadaEm: 1_700_000_000_000 + n,
  }));

for (const dados of DA_CAIXA) {
  test(`com 8 em ${dados.nome}, a caixa mostra 6, diz "e mais 2" e o link abre a lista inteira`, async ({ page }) => {
    await trazerDoApp(
      page,
      {
        listas: [...LISTAS, { id: dados.lista, nome: dados.nome }],
        tarefas: tarefasReservadas(dados.lista, dados.texto, 8),
        habitos: [],
        rotinas: [],
      },
      './#hoje',
    );
    const cartaoCaixa = caixa(page, dados.caixa);
    await expect(cartaoCaixa.locator('li')).toHaveCount(6);
    await expect(cartaoCaixa.getByText('e mais 2', { exact: true })).toBeVisible();
    await cartaoCaixa.getByRole('link', { name: dados.link }).click();
    await expect(page).toHaveURL(/#tarefas$/);
    await expect(page.locator('.lista-item.ativa .lista-nome')).toHaveText(dados.nome);
    await expect(page.locator('.tela li.tarefa')).toHaveCount(8);
  });
}

test('com 6 ideias, a caixa não diz "e mais" nem mostra o link', async ({ page }) => {
  await trazerDoApp(
    page,
    {
      listas: [...LISTAS, { id: 'ideias', nome: 'Ideias' }],
      tarefas: tarefasReservadas('ideias', 'Ideia', 6),
      habitos: [],
      rotinas: [],
    },
    './#hoje',
  );
  const cartaoCaixa = caixa(page, 'Ideias');
  await expect(cartaoCaixa.locator('li')).toHaveCount(6);
  await expect(cartaoCaixa.getByText(/e mais/)).toHaveCount(0);
  await expect(cartaoCaixa.getByRole('link')).toHaveCount(0);
});

test('o rodapé da folha da tarefa a 360 px: Concluir ocupa a linha de baixo, inteira', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await trazerDoApp(
    page,
    { listas: LISTAS, tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Pagar a conta' }], habitos: [], rotinas: [] },
    './#tarefas',
  );
  await page.getByRole('button', { name: /Pagar a conta/ }).click();
  const folha = folhasAbertas(page);
  await expect(folha).toHaveCount(1);
  const caixas = async () => {
    const medir = async (alvo: Locator) => {
      const retangulo = await alvo.boundingBox();
      if (!retangulo) throw new Error('sem caixa para medir');
      return retangulo;
    };
    return {
      folha: await medir(folha),
      rodape: await medir(folha.locator('.tarefas-rodape')),
      excluir: await medir(folha.getByRole('button', { name: 'Excluir', exact: true })),
      estrela: await medir(folha.getByRole('button', { name: 'Marcar com estrela' })),
      concluir: await medir(folha.getByRole('button', { name: 'Concluir', exact: true })),
    };
  };
  const m = await caixas();
  // (a) Excluir e a estrela na mesma linha.
  expect(Math.abs(m.excluir.y - m.estrela.y)).toBeLessThanOrEqual(1);
  // (b) Concluir abaixo dos dois.
  expect(m.concluir.y).toBeGreaterThanOrEqual(Math.max(m.excluir.y, m.estrela.y) + m.excluir.height - 1);
  // (c) Concluir com a largura do rodapé.
  expect(Math.abs(m.concluir.width - m.rodape.width)).toBeLessThanOrEqual(1);
  // (d) Nenhum dos três passa da borda da folha.
  const borda = m.folha.x + m.folha.width;
  for (const b of [m.excluir, m.estrela, m.concluir]) {
    expect(b.x).toBeGreaterThanOrEqual(m.folha.x);
    expect(b.x + b.width).toBeLessThanOrEqual(borda + 1);
  }
});

test('o rodapé da folha da tarefa na largura padrão continua com os três botões em uma linha', async ({ page }) => {
  await trazerDoApp(
    page,
    { listas: LISTAS, tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Pagar a conta' }], habitos: [], rotinas: [] },
    './#tarefas',
  );
  await page.getByRole('button', { name: /Pagar a conta/ }).click();
  const folha = folhasAbertas(page);
  await expect(folha).toHaveCount(1);
  const ys = await Promise.all(
    ['Excluir', 'Marcar com estrela', 'Concluir'].map(async (nome) => {
      const retangulo = await folha.getByRole('button', { name: nome, exact: true }).boundingBox();
      if (!retangulo) throw new Error('sem caixa para medir');
      return retangulo.y;
    }),
  );
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(1);
});

test('o botão Tarefa não perde texto longo: o título cabe e o texto inteiro vai para as notas', async ({ page }) => {
  const campo = page.getByRole('textbox', { name: 'Capturar' });
  const palavras = 'abcde '.repeat(60).trim();
  await campo.fill(palavras);
  await page.getByRole('button', { name: 'Tarefa', exact: true }).click();
  await expect(campo).toHaveValue('');

  await page.goto('./#tarefas');
  const titulo = 'abcde '.repeat(33).trim();
  await expect(page.getByText(titulo, { exact: true })).toBeVisible();
  await page.getByText(titulo, { exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Notas' })).toHaveValue(palavras);
});

test('Virar tarefa tira a ideia da caixa e põe a tarefa na lista comum', async ({ page }) => {
  const campo = page.getByRole('textbox', { name: 'Capturar' });
  await campo.fill('Revisar o plano da semana');
  await campo.press('Enter');
  const linha = caixa(page, 'Ideias').locator('li', { hasText: 'Revisar o plano da semana' });
  await linha.getByRole('button', { name: 'Virar tarefa' }).click();
  await expect(caixa(page, 'Ideias')).toContainText('Nenhuma ideia');

  await page.goto('./#tarefas');
  await expect(page.locator('.lista-item.ativa .lista-nome')).not.toHaveText('Ideias');
  await expect(page.getByText('Revisar o plano da semana')).toBeVisible();
});

test('Arquivar e Resolvido fecham a linha e o Desfazer devolve', async ({ page }) => {
  const campo = page.getByRole('textbox', { name: 'Capturar' });
  await campo.fill('Ideia para arquivar');
  await campo.press('Enter');
  await caixa(page, 'Ideias').getByRole('button', { name: 'Arquivar' }).click();
  await expect(caixa(page, 'Ideias')).toContainText('Nenhuma ideia');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(caixa(page, 'Ideias').getByText('Ideia para arquivar')).toBeVisible();

  await campo.fill('Problema para resolver');
  await page.getByRole('button', { name: 'Problema', exact: true }).click();
  await caixa(page, 'Problemas').getByRole('button', { name: 'Resolvido' }).click();
  await expect(caixa(page, 'Problemas')).toContainText('Nenhum problema');
});

async function abrirListaIdeias(page: Page): Promise<void> {
  const campo = page.getByRole('textbox', { name: 'Capturar' });
  await campo.fill('Ideia que fica na caixa');
  await campo.press('Enter');
  await expect(caixa(page, 'Ideias').getByText('Ideia que fica na caixa')).toBeVisible();
  await page.goto('./#tarefas');
  await page
    .locator('.lista-item')
    .filter({ has: page.locator('.lista-nome', { hasText: /^Ideias$/ }) })
    .click();
  await expect(page.locator('.lista-item.ativa .lista-nome')).toHaveText('Ideias');
  await page.goto('./#hoje');
}

test('com a lista Ideias aberta, a tarefa para hoje da tela Hoje nasce na lista comum', async ({ page }) => {
  await abrirListaIdeias(page);
  await page.getByRole('textbox', { name: 'Nova tarefa para hoje' }).fill('Tarefa de hoje avulsa');
  await page.getByRole('textbox', { name: 'Nova tarefa para hoje' }).press('Enter');
  await expect(caixa(page, 'Tarefas de hoje').getByText('Tarefa de hoje avulsa')).toBeVisible();
  await expect(caixa(page, 'Ideias').getByText('Tarefa de hoje avulsa')).toHaveCount(0);
  await expect(caixa(page, 'Ideias').locator('li')).toHaveCount(1);
});

test('com a lista Ideias aberta, a tarefa para hoje criada pelo Ctrl+K nasce na lista comum', async ({ page }) => {
  await abrirListaIdeias(page);
  await page.keyboard.press('Control+k');
  await page.getByRole('textbox', { name: 'Buscar ou criar' }).fill('h Tarefa de hoje da paleta');
  await page.keyboard.press('Enter');
  await expect(caixa(page, 'Tarefas de hoje').getByText('Tarefa de hoje da paleta')).toBeVisible();
  await expect(caixa(page, 'Ideias').getByText('Tarefa de hoje da paleta')).toHaveCount(0);
  await expect(caixa(page, 'Ideias').locator('li')).toHaveCount(1);
});

test('o Desfazer do Virar tarefa devolve a ideia para a caixa Ideias', async ({ page }) => {
  const campo = page.getByRole('textbox', { name: 'Capturar' });
  await campo.fill('Ideia que vira tarefa e volta');
  await campo.press('Enter');
  await caixa(page, 'Ideias').getByRole('button', { name: 'Virar tarefa' }).click();
  await expect(caixa(page, 'Ideias')).toContainText('Nenhuma ideia');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(caixa(page, 'Ideias').getByText('Ideia que vira tarefa e volta')).toBeVisible();
});

test('o Desfazer do Resolvido devolve o problema para a caixa Problemas', async ({ page }) => {
  const campo = page.getByRole('textbox', { name: 'Capturar' });
  await campo.fill('Problema que volta');
  await page.getByRole('button', { name: 'Problema', exact: true }).click();
  await caixa(page, 'Problemas').getByRole('button', { name: 'Resolvido' }).click();
  await expect(caixa(page, 'Problemas')).toContainText('Nenhum problema');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(caixa(page, 'Problemas').getByText('Problema que volta')).toBeVisible();
});

test('sem lista comum, a tela avisa a causa, mantém o texto e não cria tarefa em lista reservada', async ({ page }) => {
  const captura = page.getByRole('textbox', { name: 'Capturar' });
  const rapido = page.getByRole('textbox', { name: 'Nova tarefa para hoje' });
  const avisoNaTela = page.locator('.aviso');
  const faltaLista = 'Falta uma lista de tarefas';
  await captura.fill('Ideia que sobra');
  await captura.press('Enter');
  await expect(caixa(page, 'Ideias').locator('li')).toHaveCount(1);

  // Apaga a única lista comum: sobra só a reservada Ideias, que passa a ser a aberta.
  await page.goto('./#tarefas');
  await page.locator('.listas-acoes').getByRole('button', { name: 'Excluir', exact: true }).click();
  await page.getByRole('button', { name: 'Excluir lista', exact: true }).click();
  await expect(page.locator('.lista-item.ativa .lista-nome')).toHaveText('Ideias');
  await page.goto('./#hoje');

  // Botão Tarefa da captura: diz a causa e mantém o texto.
  await captura.fill('Tarefa sem lista');
  await page.getByRole('button', { name: 'Tarefa', exact: true }).click();
  await expect(avisoNaTela).toHaveText(faltaLista);
  await expect(captura).toHaveValue('Tarefa sem lista');

  // A captura de ideia continua valendo e troca o aviso.
  await captura.press('Enter');
  await expect(avisoNaTela).toHaveText('Ideia anotada');

  // Adicionar rápido com o campo vazio: a causa não é a lista, então esse aviso não aparece.
  await rapido.press('Enter');
  await expect(page.locator('.aviso', { hasText: faltaLista })).toHaveCount(0);

  // Adicionar rápido com texto: diz a causa e mantém o texto.
  await rapido.fill('Tarefa de hoje sem lista');
  await rapido.press('Enter');
  await expect(avisoNaTela).toHaveText(faltaLista);
  await expect(rapido).toHaveValue('Tarefa de hoje sem lista');

  // Paleta: diz a causa dentro dela, fica aberta e mantém o texto.
  await captura.fill('Problema que troca o aviso');
  await page.getByRole('button', { name: 'Problema', exact: true }).click();
  await expect(avisoNaTela).toHaveText('Problema anotado');
  await page.keyboard.press('Control+k');
  const paleta = page.getByRole('textbox', { name: 'Buscar ou criar' });
  await paleta.fill('h Tarefa da paleta sem lista');
  await page.keyboard.press('Enter');
  await expect(folhasAbertas(page).getByRole('heading', { name: 'Buscar ou criar' })).toBeVisible();
  await expect(paleta).toHaveValue('h Tarefa da paleta sem lista');
  await expect(paleta).toBeFocused();
  await expect(folhasAbertas(page).getByRole('status')).toHaveText(faltaLista);
  await expect(page.locator('.aviso', { hasText: faltaLista })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(folhasAbertas(page)).toHaveCount(0);

  // Nada caiu nas listas reservadas nem nas tarefas de hoje.
  await expect(caixa(page, 'Ideias').locator('li')).toHaveCount(2);
  await expect(caixa(page, 'Problemas').locator('li')).toHaveCount(1);
  await expect(caixa(page, 'Tarefas de hoje').locator('li')).toHaveCount(0);
});

// ------------------------------------------------- fluxo: virar tarefa, virar hábito, pôr na rotina

// O que os testes do fluxo leem do que o site guardou (só os campos conferidos).
interface Salvo {
  tarefas: {
    id: string;
    listaId: string;
    titulo: string;
    notas: string;
    prazo: string | null;
    estrela: boolean;
    feita: boolean;
    repeticao: { cada: number; unidade: string } | null;
  }[];
  habitos: { id: string; nome: string }[];
  registros: Record<string, Record<string, unknown>>;
  rotinas: { id: string; itens: { id: string; texto: string; habitoId: string | null }[] }[];
  gruposDeAlarme: { id: string; nome: string; ligado: boolean }[];
  alarmes: { id: string; grupoId: string | null; rotulo: string; hora: string; dias: number[] }[];
}

// Troca os dados do app pelo backup dado, pela tela da ponte, e volta para a tela pedida.
async function trazerDoApp(page: Page, backup: object, depois: string): Promise<void> {
  await page.goto('./#ponte');
  await page.getByLabel('Backup do app').fill(JSON.stringify({ versao: 11, ...backup }));
  await page.getByRole('button', { name: 'Trazer' }).click();
  await page.getByRole('button', { name: 'Trocar' }).click();
  await expect(page.locator('.cartao', { hasText: 'Trazer do app' }).locator('.ponte-resultado')).toHaveText(
    'Importado.',
  );
  await page.goto(depois);
}

// O estado do app como o site guardou no navegador (a gravação sai uns 300 ms depois da mudança).
const lerSalvo = (page: Page): Promise<Salvo | undefined> =>
  page.evaluate(
    () =>
      new Promise<Salvo | undefined>((resolver, rejeitar) => {
        const abrir = indexedDB.open('foco-web');
        abrir.onerror = () => {
          rejeitar(new Error('sem banco'));
        };
        abrir.onsuccess = () => {
          const ler = abrir.result.transaction('chaves').objectStore('chaves').get('app');
          ler.onsuccess = () => {
            abrir.result.close();
            resolver(ler.result as Salvo | undefined);
          };
        };
      }),
  );

async function esperarSalvo(page: Page, confere: (e: Salvo) => boolean): Promise<void> {
  await expect
    .poll(async () => {
      const guardado = await lerSalvo(page);
      return guardado !== undefined && confere(guardado);
    })
    .toBe(true);
}

// Só depois de esperarSalvo: a primeira gravação ainda pode não ter saído.
async function salvo(page: Page): Promise<Salvo> {
  const guardado = await lerSalvo(page);
  if (!guardado) throw new Error('o site ainda não guardou nada');
  return guardado;
}

test('a ponte traz uma cópia v12 do app com um grupo e um alarme, e mostra o resumo', async ({ page }) => {
  await page.goto('./#ponte');
  const backup = JSON.stringify({
    versao: 12,
    listas: [{ id: 'l1', nome: 'Casa' }],
    gruposDeAlarme: [{ id: 'g1', nome: 'Facul', ligado: true }],
    alarmes: [{ id: 'a1', grupoId: 'g1', rotulo: 'Aula', hora: '06:30', dias: [1, 3], data: null, ligado: true }],
  });
  await page.getByLabel('Backup do app').fill(backup);
  await page.getByRole('button', { name: 'Trazer' }).click();
  await page.getByRole('button', { name: 'Trocar' }).click();
  await expect(page.locator('.cartao', { hasText: 'Trazer do app' }).locator('.ponte-resultado')).toHaveText(
    'Importado.',
  );
  await expect(page.locator('.ponte-resumo')).toContainText('1 alarmes do celular');
  await esperarSalvo(page, (e) => e.alarmes.length === 1);
  const guardado = await salvo(page);
  expect(guardado.gruposDeAlarme).toEqual([{ id: 'g1', nome: 'Facul', ligado: true }]);
  expect(guardado.alarmes).toMatchObject([{ id: 'a1', grupoId: 'g1', rotulo: 'Aula', hora: '06:30', dias: [1, 3] }]);
});

// O aviso fica no corpo da página, atrás de qualquer folha aberta: "visível" não olha o que está
// por cima, então confere o que se vê no centro dele.
async function avisoPorCima(page: Page, texto: string): Promise<void> {
  const alvo = page.locator('.aviso', { hasText: texto });
  await expect(alvo).toBeVisible();
  await expect
    .poll(async () =>
      (
        await alvo.evaluateAll((els) =>
          els.map((el) => {
            const retangulo = el.getBoundingClientRect();
            const topo = document.elementFromPoint(
              retangulo.x + retangulo.width / 2,
              retangulo.y + retangulo.height / 2,
            );
            return topo === el || el.contains(topo);
          }),
        )
      ).includes(true),
    )
    .toBe(true);
}

// O aviso dura 6 s: tira o que sobrou do anterior para o próximo ser o novo.
const semAviso = (page: Page): Promise<void> =>
  page.evaluate(() => {
    document.querySelectorAll('.aviso').forEach((el) => {
      el.remove();
    });
  });

const folhasAbertas = (page: Page) => page.locator('dialog[open]');

const LISTAS = [{ id: 'l1', nome: 'Casa' }];

test('Virar hábito na folha da tarefa cria o hábito, encerra a repetição e o Desfazer devolve', async ({ page }) => {
  const repeticao = { cada: 1, unidade: 'dia' };
  await trazerDoApp(
    page,
    {
      listas: LISTAS,
      tarefas: [
        { id: 't1', listaId: 'l1', titulo: 'Beber água', prazo: '2026-12-11', repeticao },
        { id: 't2', listaId: 'l1', titulo: 'Outra tarefa' },
      ],
    },
    './#tarefas',
  );
  await page.getByText('Beber água', { exact: true }).click();
  await expect(folhasAbertas(page).getByRole('button', { name: 'Virar tarefa' })).toHaveCount(0);
  await folhasAbertas(page).getByRole('button', { name: 'Virar hábito' }).click();
  await expect(folhasAbertas(page)).toHaveCount(0);
  await avisoPorCima(page, 'Virou hábito');
  await esperarSalvo(page, (e) => e.habitos.length === 1);
  const feito = await salvo(page);
  expect(feito.habitos[0]?.nome).toBe('Beber água');
  expect(feito.tarefas.map((t) => [t.id, t.feita, t.repeticao])).toEqual([
    ['t1', true, null],
    ['t2', false, null],
  ]);

  await page.locator('.aviso').getByRole('button', { name: 'Desfazer' }).click();
  await esperarSalvo(page, (e) => e.habitos.length === 0);
  const desfeito = await salvo(page);
  expect(desfeito.tarefas.map((t) => [t.id, t.feita, t.repeticao])).toEqual([
    ['t1', false, repeticao],
    ['t2', false, null],
  ]);
});

test('Virar hábito recusado pelo núcleo não avisa nem oferece Desfazer e o hábito de antes fica', async ({ page }) => {
  // O id do hábito novo sai de Math.random e Date.now: fixos, o teste sabe qual id vai sair e
  // semeia um hábito que já o usa, o que faz o núcleo recusar.
  const instante = HOJE.getTime();
  const idRepetido = novoId(() => 0, instante);
  const repeticao = { cada: 1, unidade: 'dia' };
  const registros = { '2026-12-09': 'feito', '2026-12-10': 'feito' };
  await trazerDoApp(
    page,
    {
      listas: LISTAS,
      habitos: [{ id: idRepetido, nome: 'Hábito antigo' }],
      registros: { [idRepetido]: registros },
      tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Beber água', prazo: '2026-12-11', repeticao }],
    },
    './#tarefas',
  );
  await page.getByText('Beber água', { exact: true }).click();
  await semAviso(page);
  await page.evaluate((agora) => {
    Math.random = () => 0;
    Date.now = () => agora;
  }, instante);
  await folhasAbertas(page).getByRole('button', { name: 'Virar hábito' }).click();
  await expect(folhasAbertas(page)).toHaveCount(0);
  await expect(page.locator('.aviso')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
  await expect(page.getByText('Beber água', { exact: true })).toBeVisible();
  await esperarSalvo(page, (e) => e.habitos.length === 1);
  const depois = await salvo(page);
  expect(depois.habitos.map((x) => [x.id, x.nome])).toEqual([[idRepetido, 'Hábito antigo']]);
  expect(depois.registros[idRepetido]).toEqual(registros);
  expect(depois.tarefas.map((t) => [t.id, t.feita, t.repeticao])).toEqual([['t1', false, repeticao]]);
});

test('Virar tarefa só aparece na folha de uma tarefa de lista reservada e o Desfazer devolve a ideia', async ({
  page,
}) => {
  await trazerDoApp(
    page,
    {
      listas: [...LISTAS, { id: 'ideias', nome: 'Ideias' }],
      tarefas: [
        { id: 't1', listaId: 'ideias', titulo: 'Revisar o plano' },
        { id: 't2', listaId: 'l1', titulo: 'Tarefa comum' },
      ],
    },
    './#tarefas',
  );
  // Tarefa comum: o Virar hábito está lá, o Virar tarefa não.
  await page.getByText('Tarefa comum', { exact: true }).click();
  await expect(folhasAbertas(page).getByRole('button', { name: 'Virar hábito' })).toBeVisible();
  await expect(folhasAbertas(page).getByRole('button', { name: 'Virar tarefa' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(folhasAbertas(page)).toHaveCount(0);

  await page.locator('.lista-item', { has: page.locator('.lista-nome', { hasText: /^Ideias$/ }) }).click();
  await page.getByText('Revisar o plano', { exact: true }).click();
  await folhasAbertas(page).getByRole('button', { name: 'Virar tarefa' }).click();
  await expect(folhasAbertas(page)).toHaveCount(0);
  await avisoPorCima(page, 'Virou tarefa');
  await esperarSalvo(page, (e) => e.tarefas.find((t) => t.id === 't1')?.listaId === 'l1');

  await page.locator('.aviso').getByRole('button', { name: 'Desfazer' }).click();
  await esperarSalvo(page, (e) => e.tarefas.find((t) => t.id === 't1')?.listaId === 'ideias');
});

test('Virar tarefa sem lista comum avisa por cima da folha, sem Desfazer, e a ideia fica onde está', async ({
  page,
}) => {
  await trazerDoApp(
    page,
    {
      listas: [{ id: 'ideias', nome: 'Ideias' }],
      tarefas: [{ id: 't1', listaId: 'ideias', titulo: 'Ideia solta' }],
    },
    './#tarefas',
  );
  await page.getByText('Ideia solta', { exact: true }).click();
  await folhasAbertas(page).getByRole('button', { name: 'Virar tarefa' }).click();
  await expect(folhasAbertas(page)).toHaveCount(0);
  await avisoPorCima(page, 'Falta uma lista de tarefas');
  await expect(page.locator('.aviso').getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
  await esperarSalvo(page, (e) => e.tarefas.length === 1);
  expect((await salvo(page)).tarefas.map((t) => [t.id, t.listaId])).toEqual([['t1', 'ideias']]);
  await expect(page.getByText('Ideia solta', { exact: true })).toBeVisible();
});

// ------------------------------------------------- tarefa criada de texto digitado

const TEXTO_LONGO = 'abcde '.repeat(60).trim();
const TITULO_DO_TEXTO_LONGO = 'abcde '.repeat(33).trim();

// A única tarefa guardada, depois de o site gravar.
async function tarefaGuardada(page: Page): Promise<Salvo['tarefas'][number] | undefined> {
  await esperarSalvo(page, (e) => e.tarefas.length === 1);
  return (await salvo(page)).tarefas[0];
}

test('a tela Hoje não perde texto longo: o título cabe e o texto inteiro vai para as notas', async ({ page }) => {
  const campo = page.getByRole('textbox', { name: 'Nova tarefa para hoje' });
  await expect(campo).toHaveAttribute('maxlength', '2000');
  await campo.fill(TEXTO_LONGO);
  await campo.press('Enter');
  await expect(campo).toHaveValue('');
  expect(await tarefaGuardada(page)).toMatchObject({
    titulo: TITULO_DO_TEXTO_LONGO,
    notas: TEXTO_LONGO,
    prazo: '2026-12-11',
  });
});

test('a paleta não perde texto longo: o título cabe e o texto inteiro vai para as notas', async ({ page }) => {
  await page.keyboard.press('Control+k');
  const campo = page.getByRole('textbox', { name: 'Buscar ou criar' });
  await campo.fill(`h ${TEXTO_LONGO}`);
  await expect(campo).toHaveAttribute('maxlength', '2000');
  await page.keyboard.press('Enter');
  await expect(folhasAbertas(page)).toHaveCount(0);
  expect(await tarefaGuardada(page)).toMatchObject({
    titulo: TITULO_DO_TEXTO_LONGO,
    notas: TEXTO_LONGO,
    prazo: '2026-12-11',
  });
});

test('a tela Tarefas não perde texto longo: o título cabe e o texto inteiro vai para as notas', async ({ page }) => {
  await page.goto('./#tarefas');
  const campo = page.getByRole('textbox', { name: 'Título da nova tarefa' });
  await expect(campo).toHaveAttribute('maxlength', '2000');
  await campo.fill(TEXTO_LONGO);
  await campo.press('Enter');
  await expect(campo).toHaveValue('');
  expect(await tarefaGuardada(page)).toMatchObject({
    titulo: TITULO_DO_TEXTO_LONGO,
    notas: TEXTO_LONGO,
    prazo: null,
  });
});

const comEstrela = (page: Page) =>
  page.locator('.lista-item', { has: page.locator('.lista-nome', { hasText: /^Com estrela$/ }) });

test('na visão Com estrela, a tarefa nasce na lista comum e com estrela, não em Ideias', async ({ page }) => {
  await trazerDoApp(
    page,
    {
      listas: [{ id: 'ideias', nome: 'Ideias' }, ...LISTAS],
    },
    './#tarefas',
  );
  await comEstrela(page).click();
  const campo = page.getByRole('textbox', { name: 'Título da nova tarefa' });
  await campo.fill('Ligar para o banco');
  await campo.press('Enter');
  await expect(campo).toHaveValue('');
  expect(await tarefaGuardada(page)).toMatchObject({ titulo: 'Ligar para o banco', listaId: 'l1', estrela: true });
});

test('na visão Com estrela sem lista comum, a tela avisa a causa e mantém o texto', async ({ page }) => {
  await trazerDoApp(
    page,
    {
      listas: [{ id: 'ideias', nome: 'Ideias' }],
      tarefas: [{ id: 't1', listaId: 'ideias', titulo: 'Ideia solta' }],
    },
    './#tarefas',
  );
  await comEstrela(page).click();
  await semAviso(page);
  const campo = page.getByRole('textbox', { name: 'Título da nova tarefa' });
  await campo.fill('Tarefa sem lista');
  await campo.press('Enter');
  await expect(page.locator('.aviso')).toHaveText('Falta uma lista de tarefas');
  await expect(campo).toHaveValue('Tarefa sem lista');
  await esperarSalvo(page, (e) => e.tarefas.length === 1);
  expect((await salvo(page)).tarefas.map((t) => [t.id, t.listaId])).toEqual([['t1', 'ideias']]);
});

test('Virar tarefa no Painel sem lista comum avisa a causa, sem Desfazer, e a ideia fica na caixa', async ({
  page,
}) => {
  await trazerDoApp(
    page,
    {
      listas: [{ id: 'ideias', nome: 'Ideias' }],
      tarefas: [{ id: 't1', listaId: 'ideias', titulo: 'Ideia solta' }],
    },
    './#hoje',
  );
  await semAviso(page);
  await caixa(page, 'Ideias').getByRole('button', { name: 'Virar tarefa' }).click();
  await expect(page.locator('.aviso')).toHaveText('Falta uma lista de tarefas');
  await expect(page.locator('.aviso').getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
  await expect(caixa(page, 'Ideias').getByText('Ideia solta')).toBeVisible();
  await esperarSalvo(page, (e) => e.tarefas.length === 1);
  expect((await salvo(page)).tarefas.map((t) => [t.id, t.listaId])).toEqual([['t1', 'ideias']]);
});

const HABITO = { id: 'h1', nome: 'Beber água' };
const ITEM = (id: string) => ({ id, tipo: 'item', texto: `Linha ${id}`, hora: null, habitoId: null });

async function abrirHabito(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Beber água' }).first().click();
  await expect(folhasAbertas(page)).toHaveCount(1);
}

test('Pôr na rotina não aparece na folha do hábito quando não existe rotina', async ({ page }) => {
  await trazerDoApp(page, { listas: LISTAS, habitos: [HABITO], rotinas: [] }, './#habitos');
  await abrirHabito(page);
  await expect(folhasAbertas(page).getByRole('button', { name: 'Arquivar' })).toBeVisible();
  await expect(folhasAbertas(page).getByRole('button', { name: 'Pôr na rotina' })).toHaveCount(0);
});

test('Pôr na rotina com uma rotina só põe nela e o Desfazer tira o item', async ({ page }) => {
  await trazerDoApp(
    page,
    { listas: LISTAS, habitos: [HABITO], rotinas: [{ id: 'r1', nome: 'Manhã', itens: [ITEM('i0')] }] },
    './#habitos',
  );
  await abrirHabito(page);
  await folhasAbertas(page).getByRole('button', { name: 'Pôr na rotina' }).click();
  await expect(folhasAbertas(page)).toHaveCount(0);
  await avisoPorCima(page, 'Posto na rotina');
  await esperarSalvo(page, (e) => e.rotinas[0]?.itens.length === 2);
  const feito = await salvo(page);
  expect(feito.rotinas[0]?.itens.map((i) => [i.texto, i.habitoId])).toEqual([
    ['Linha i0', null],
    ['Beber água', 'h1'],
  ]);

  await page.locator('.aviso').getByRole('button', { name: 'Desfazer' }).click();
  await esperarSalvo(page, (e) => e.rotinas[0]?.itens.length === 1);
  expect((await salvo(page)).habitos.map((x) => x.id)).toEqual(['h1']);
});

test('Pôr na rotina com duas rotinas pergunta qual e põe só na escolhida', async ({ page }) => {
  await trazerDoApp(
    page,
    {
      listas: LISTAS,
      habitos: [HABITO],
      rotinas: [
        { id: 'r1', nome: 'Manhã', itens: [ITEM('i0')] },
        { id: 'r2', nome: 'Tarde', itens: [] },
      ],
    },
    './#habitos',
  );
  await abrirHabito(page);
  await folhasAbertas(page).getByRole('button', { name: 'Pôr na rotina' }).click();
  const escolha = page.getByRole('dialog', { name: 'Pôr na rotina' });
  await expect(escolha.locator('.fluxo-escolhas').getByRole('button')).toHaveText(['Manhã', 'Tarde']);
  await escolha.getByRole('button', { name: 'Tarde' }).click();
  await expect(folhasAbertas(page)).toHaveCount(0);
  await avisoPorCima(page, 'Posto na rotina');
  await esperarSalvo(page, (e) => e.rotinas[1]?.itens.length === 1);
  const feito = await salvo(page);
  expect(feito.rotinas[1]?.itens[0]).toMatchObject({ texto: 'Beber água', habitoId: 'h1' });
  expect(feito.rotinas[0]?.itens.map((i) => i.id)).toEqual(['i0']);
});

test('Pôr na rotina cheia avisa o limite por cima da folha, sem Desfazer, e nada muda', async ({ page }) => {
  const cheia = Array.from({ length: 500 }, (_, i) => ITEM(`x${String(i)}`));
  await trazerDoApp(
    page,
    { listas: LISTAS, habitos: [HABITO], rotinas: [{ id: 'r1', nome: 'Manhã', itens: cheia }] },
    './#habitos',
  );
  await abrirHabito(page);
  await semAviso(page);
  await folhasAbertas(page).getByRole('button', { name: 'Pôr na rotina' }).click();
  await expect(folhasAbertas(page)).toHaveCount(0);
  await avisoPorCima(page, 'Uma rotina pode ter até 500 linhas.');
  await expect(page.locator('.aviso').getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
  await esperarSalvo(page, (e) => e.rotinas.length === 1);
  expect((await salvo(page)).rotinas[0]?.itens).toHaveLength(500);
});

// Menos texto: o estado vazio é só o título (e o botão ou link que já existia), o cabeçalho fixo
// não tem subtítulo e o aviso que some tem poucas palavras e nenhum ponto.

const ESTADOS_VAZIOS = [
  ['habitos', ['Nenhum hábito Novo hábito']],
  ['rotinas', ['Nenhuma rotina', 'Nenhuma rotina aberta Nova rotina']],
  ['tarefas', ['Nenhuma tarefa']],
  ['notas', ['Nenhuma nota']],
] as const;

for (const [rota, esperado] of ESTADOS_VAZIOS) {
  test(`com tudo vazio, ${rota} mostra só o título no estado vazio`, async ({ page }) => {
    await page.goto(`./#${rota}`);
    await expect(page.locator('.tela h1').first()).toBeVisible();
    await expect(page.locator('.tela .vazio')).toHaveText([...esperado], { useInnerText: true });
  });
}

const SEM_SUBTITULO = [
  ['agenda', 'Agenda'],
  ['diario', 'Diário'],
  ['foco', 'Foco e alarmes'],
  ['metas', 'Metas'],
  ['ponte', 'Ponte com o app'],
  ['rotinas', 'Rotinas'],
  ['tarefas', 'Tarefas'],
  ['visao', 'Visão'],
] as const;

for (const [rota, titulo] of SEM_SUBTITULO) {
  test(`${titulo} não tem subtítulo no cabeçalho`, async ({ page }) => {
    await page.goto(`./#${rota}`);
    await expect(page.locator('.tela-cabecalho h1')).toHaveText(titulo);
    await expect(page.locator('.tela-cabecalho .tela-subtitulo')).toHaveCount(0);
  });
}

test('Hábitos continua com o subtítulo calculado', async ({ page }) => {
  await page.goto('./#habitos');
  await expect(page.locator('.tela-cabecalho h1')).toHaveText('Hábitos');
  await expect(page.locator('.tela-cabecalho .tela-subtitulo')).toHaveText('sexta-feira, 11 de dezembro');
});

test('arquivar um hábito avisa só "Hábito arquivado", sem ponto, e oferece Desfazer', async ({ page }) => {
  await trazerDoApp(page, { listas: LISTAS, habitos: [HABITO], rotinas: [] }, './#habitos');
  await abrirHabito(page);
  await semAviso(page);
  await folhasAbertas(page).getByRole('button', { name: 'Arquivar', exact: true }).click();
  await expect(page.locator('.aviso span')).toHaveText('Hábito arquivado');
  await expect(page.locator('.aviso').getByRole('button', { name: 'Desfazer' })).toBeVisible();
});

test('a ponte cita o caminho atual dos Ajustes do app', async ({ page }) => {
  await page.goto('./#ponte');
  const tela = page.locator('.tela');
  await expect(tela).toContainText('No app: Ajustes > Dados > Copiar dados. Cole aqui.');
  await expect(tela).toContainText('No app: Ajustes > Dados > Colar para restaurar.');
  await expect(tela).not.toContainText('Ajustes > Backup');
  await expect(tela).not.toContainText('Ajustes > Restaurar');
});
