import AxeBuilder from '@axe-core/playwright';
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

test('é instalável: manifest e service worker registrados sem violar a CSP', async ({ page }) => {
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', './manifest.webmanifest');
  await expect
    .poll(() => page.evaluate(async () => Boolean(await navigator.serviceWorker.getRegistration())))
    .toBe(true);
});

test('Ctrl+K cria uma tarefa para hoje sem sair do teclado', async ({ page }) => {
  await page.keyboard.press('Control+k');
  await page.getByRole('textbox', { name: 'Buscar ou criar' }).fill('h Revisar o PR');
  await page.keyboard.press('Enter');
  await page.goto('./#tarefas');
  await expect(page.getByText('Revisar o PR')).toBeVisible();
});
