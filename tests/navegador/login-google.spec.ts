import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

// A volta do login do Google: só vale o endereço com o `state` guardado por quem saiu para o login.

const CHAVE_LOGIN = 'foco-web:login';
const CHAVE_TOKEN = 'foco-web:google';

// Com o cliente Google preenchido, o site sincroniza com o Drive logo depois de conectar a conta.
// Os testes nunca falam com o Google de verdade: aqui o Drive responde sem arquivos e aceita a
// gravação.
test.beforeEach(async ({ page }) => {
  await page.route('https://www.googleapis.com/**', (rota) =>
    rota.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(rota.request().method() === 'GET' ? { files: [] } : { id: 'arquivo-de-teste' }),
    }),
  );
});

// Põe o estado de login na sessão antes de qualquer script da página rodar.
async function guardarEstado(page: Page, estado: string): Promise<void> {
  await page.addInitScript(
    ({ chave, valor }) => {
      sessionStorage.setItem(chave, valor);
    },
    { chave: CHAVE_LOGIN, valor: estado },
  );
}

test('link forjado com o state fixo não guarda token e avisa', async ({ page }) => {
  await page.goto('./#state=foco-web&access_token=tokenfalso&expires_in=3600');
  await expect(page.locator('.aviso')).toHaveText('Login do Google não reconhecido');
  expect(await page.evaluate((c) => localStorage.getItem(c), CHAVE_TOKEN)).toBeNull();
  expect(page.url()).not.toContain('access_token');
});

test('volta com o state guardado conecta a conta e gasta o state', async ({ page }) => {
  await guardarEstado(page, 'abc123');
  await page.goto('./#state=abc123&access_token=tokenbom&expires_in=3600');
  await expect(page.locator('.aviso')).toHaveText('Conta conectada');
  const salvo = await page.evaluate((c) => localStorage.getItem(c), CHAVE_TOKEN);
  expect((JSON.parse(salvo ?? 'null') as { valor?: string }).valor).toBe('tokenbom');
  expect(await page.evaluate((c) => sessionStorage.getItem(c), CHAVE_LOGIN)).toBeNull();
  expect(page.url()).toMatch(/#ponte$/);
});

test('recusa do Google com o state certo não repete o texto do endereço', async ({ page }) => {
  await guardarEstado(page, 'abc123');
  await page.goto('./#state=abc123&error=texto%20de%20fora');
  await expect(page.locator('.aviso')).toHaveText('O Google não liberou o acesso');
  await expect(page.getByText('texto de fora')).toHaveCount(0);
  expect(await page.evaluate((c) => localStorage.getItem(c), CHAVE_TOKEN)).toBeNull();
});

test('endereço comum não mexe no state guardado nem mostra aviso de login', async ({ page }) => {
  await guardarEstado(page, 'abc123');
  await page.goto('./#tarefas');
  await expect(page.locator('.nav-item[aria-current]')).toHaveAttribute('data-rota', 'tarefas');
  await expect(page.locator('.aviso')).toHaveCount(0);
  expect(await page.evaluate((c) => sessionStorage.getItem(c), CHAVE_LOGIN)).toBe('abc123');
});

test('entrada de fora no endereço da volta do login é descartada e o endereço fica como o login deixou', async ({
  page,
}) => {
  await guardarEstado(page, 'abc123');
  await page.goto('./?texto=nao%20deve%20entrar#state=abc123&access_token=tokenbom&expires_in=3600');
  await expect(page.locator('.aviso')).toHaveText('Conta conectada');
  expect(page.url()).toMatch(/\/#ponte$/);
  await expect(page.locator('.nav-item[aria-current]')).toHaveAttribute('data-rota', 'ponte');
  await page.goto('./#hoje');
  await expect(page.getByRole('textbox', { name: 'Capturar' })).toHaveValue('');
});
