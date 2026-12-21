import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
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

const corDoCorpo = (page: Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

async function medir(alvo: Locator) {
  const retangulo = await alvo.boundingBox();
  if (!retangulo) throw new Error('sem caixa para medir');
  return retangulo;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(HOJE);
});

test.describe('tema claro', () => {
  test.use({ colorScheme: 'light' });

  test('o corpo usa o fundo claro', async ({ page }) => {
    await page.goto('./');
    expect(await corDoCorpo(page)).toBe('rgb(248, 250, 253)');
  });

  for (const [rota, titulo] of SECOES) {
    test(`a seção ${titulo} não tem violação de acessibilidade no tema claro`, async ({ page }) => {
      await page.goto('./');
      await page.getByRole('button', { name: 'Mais', exact: true }).click();
      await page.locator(`.nav-item[data-rota="${rota}"]`).click();
      await expect(page).toHaveURL(new RegExp(`#${rota}$`));
      await expect(page.locator('.tela h1').first()).toBeVisible();
      const resultado = await new AxeBuilder({ page })
        .include('.tela')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(resultado.violations).toEqual([]);
    });
  }
});

test.describe('tema escuro', () => {
  test.use({ colorScheme: 'dark' });

  test('o corpo usa o fundo escuro, sem preto puro', async ({ page }) => {
    await page.goto('./');
    expect(await corDoCorpo(page)).toBe('rgb(19, 19, 20)');
  });
});

test.describe('defeitos visuais corrigidos', () => {
  test('no cartão Ideias, o texto de várias palavras tem pelo menos 120 px de largura', async ({ page }) => {
    for (const largura of [342, 1280]) {
      await page.setViewportSize({ width: largura, height: 800 });
      await page.goto('./#hoje');
      const campo = page.getByRole('textbox', { name: 'Capturar' });
      await campo.fill('Comprar um caderno novo para anotar as ideias da semana');
      await campo.press('Enter');
      const cartao = page.locator('.cartao', { has: page.getByRole('heading', { name: 'Ideias', exact: true }) });
      const texto = cartao.locator('.linha-texto').first();
      await expect(texto).toContainText('Comprar um caderno novo');
      const caixaTexto = await medir(texto);
      expect(caixaTexto.width).toBeGreaterThanOrEqual(120);
      // Os botões descem para a linha de baixo: nenhum fica ao lado do texto.
      const acao = await medir(cartao.getByRole('button', { name: 'Virar tarefa' }).first());
      expect(acao.y).toBeGreaterThanOrEqual(caixaTexto.y + caixaTexto.height - 1);
    }
  });

  test('a grade de hábitos abre com a coluna de hoje visível, a 342 px', async ({ page }) => {
    await page.setViewportSize({ width: 342, height: 800 });
    await page.goto('./#ponte');
    await page.getByLabel('Backup do app').fill(JSON.stringify({ versao: 11, habitos: [{ id: 'h1', nome: 'Ler' }] }));
    await page.getByRole('button', { name: 'Trazer' }).click();
    await page.getByRole('button', { name: 'Trocar' }).click();
    await expect(page.locator('.ponte-resumo')).toContainText('1 hábitos');
    await page.goto('./#habitos');
    const rolagem = page.locator('.hab-rolagem');
    const hoje = page.locator('.hab-celula.hoje').first();
    await expect(hoje).toBeVisible();
    await expect
      .poll(async () => {
        const area = await medir(rolagem);
        const celula = await medir(hoje);
        return celula.x >= area.x - 1 && celula.x + celula.width <= area.x + area.width + 1;
      })
      .toBe(true);
  });

  test('o título do mês da Agenda não tem "De" com maiúscula', async ({ page }) => {
    await page.goto('./#agenda');
    const titulo = page.locator('.ag-periodo');
    await expect(titulo).toContainText('2026');
    const texto = await titulo.evaluate((el) => (el as HTMLElement).innerText);
    expect(texto).not.toMatch(/\bDe\b/);
    expect(texto).toMatch(/^[Dd]ezembro de 2026$/);
    // A primeira letra sobe por CSS (::first-letter), sem mexer no resto.
    const primeira = await titulo.evaluate((el) => getComputedStyle(el, '::first-letter').textTransform);
    expect(primeira).toBe('uppercase');
    const resto = await titulo.evaluate((el) => getComputedStyle(el).textTransform);
    expect(resto).toBe('none');
  });
});
