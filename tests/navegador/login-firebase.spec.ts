import { gunzipSync } from 'node:zlib';
import type { Locator, Page, Route } from '@playwright/test';
import { expect, test } from './fixtures.ts';

// Entrar e sincronizar pelo Firebase. Os três serviços (login, renovação e Firestore) respondem
// por page.route: nada aqui fala com o Firebase de verdade. O build dos testes recebe um projeto
// de mentira (playwright.config.ts).

test.use({ errosHttpEsperados: [/^https:\/\/(identitytoolkit|securetoken|firestore)\.googleapis\.com\//] });

const CHAVE_SESSAO = 'foco-web:firebase';
const EMAIL = 'pessoa@exemplo.test';
const SENHA = 'senha-de-teste';
const DOCUMENTOS =
  'https://firestore.googleapis.com/v1/projects/projeto-de-teste/databases/(default)/documents/usuarios/uid-de-teste/arquivos';

interface Resposta {
  status: number;
  corpo: unknown;
}

interface Pedido {
  metodo: string;
  url: string;
  autorizacao: string | undefined;
  tipo: string | undefined;
  corpo: string | null;
}

interface Simulacao {
  entrar: Resposta;
  renovar: Resposta;
  gravar: Resposta;
  primeiraLeituraRecusada: boolean;
  leituraEstragada: boolean;
  // Segura a resposta da renovação até esta promessa se resolver.
  esperarRenovacao?: Promise<void>;
}

const SIMULACAO: Simulacao = {
  entrar: {
    status: 200,
    corpo: {
      idToken: 'token-de-teste',
      refreshToken: 'refresh-de-teste',
      expiresIn: '3600',
      localId: 'uid-de-teste',
      email: EMAIL,
    },
  },
  renovar: {
    status: 200,
    corpo: {
      id_token: 'token-renovado',
      refresh_token: 'refresh-renovado',
      expires_in: '3600',
      user_id: 'uid-de-teste',
    },
  },
  gravar: { status: 200, corpo: { name: 'documento-de-teste' } },
  primeiraLeituraRecusada: false,
  leituraEstragada: false,
};

const NAO_ACHADO: Resposta = { status: 404, corpo: { error: { code: 404, status: 'NOT_FOUND' } } };
const NAO_AUTORIZADO: Resposta = { status: 401, corpo: { error: { code: 401, status: 'UNAUTHENTICATED' } } };

// Sem cabeçalhos de CORS o navegador descarta a resposta de outro endereço.
function responder(rota: Route, resposta: Resposta): Promise<void> {
  return rota.fulfill({
    status: resposta.status,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(resposta.corpo),
  });
}

// Responde os três serviços e devolve a lista, que vai enchendo, dos pedidos recebidos. O Firestore
// de mentira guarda o que recebe no PATCH e devolve no GET seguinte do mesmo documento.
async function simular(page: Page, mudancas: Partial<Simulacao> = {}): Promise<Pedido[]> {
  const simulacao = { ...SIMULACAO, ...mudancas };
  const pedidos: Pedido[] = [];
  let recusouLeitura = false;
  const guardados = new Map<string, unknown>();
  await page.route(/^https:\/\/(identitytoolkit|securetoken|firestore)\.googleapis\.com\//, async (rota) => {
    const pedido = rota.request();
    const cabecalhos = await pedido.allHeaders();
    if (pedido.method() === 'OPTIONS') {
      await rota.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, POST, PATCH',
          'access-control-allow-headers': cabecalhos['access-control-request-headers'] ?? '',
        },
      });
      return;
    }
    const { hostname } = new URL(pedido.url());
    pedidos.push({
      metodo: pedido.method(),
      url: pedido.url(),
      autorizacao: cabecalhos['authorization'],
      tipo: cabecalhos['content-type'],
      corpo: pedido.postData(),
    });
    if (hostname === 'identitytoolkit.googleapis.com') {
      await responder(rota, simulacao.entrar);
    } else if (hostname === 'securetoken.googleapis.com') {
      await simulacao.esperarRenovacao;
      await responder(rota, simulacao.renovar);
    } else if (pedido.method() === 'PATCH') {
      guardados.set(pedido.url(), JSON.parse(pedido.postData() ?? 'null'));
      await responder(rota, simulacao.gravar);
    } else if (simulacao.primeiraLeituraRecusada && !recusouLeitura) {
      recusouLeitura = true;
      await responder(rota, NAO_AUTORIZADO);
    } else if (simulacao.leituraEstragada) {
      await responder(rota, { status: 200, corpo: { fields: { conteudo: { stringValue: '{}' } } } });
    } else if (guardados.has(pedido.url())) {
      await responder(rota, { status: 200, corpo: guardados.get(pedido.url()) });
    } else {
      await responder(rota, NAO_ACHADO);
    }
  });
  return pedidos;
}

// Guarda uma sessão no aparelho antes de qualquer script da página rodar.
async function semearSessao(page: Page, vencida: boolean): Promise<void> {
  await page.addInitScript(
    ({ chave, vencimento }) => {
      const sessao = {
        uid: 'uid-de-teste',
        email: 'pessoa@exemplo.test',
        refreshToken: 'refresh-de-teste',
        idToken: 'token-guardado',
        vence: Date.now() + vencimento,
      };
      localStorage.setItem(chave, JSON.stringify(sessao));
    },
    { chave: CHAVE_SESSAO, vencimento: vencida ? -1000 : 3_600_000 },
  );
}

const cartaoSincronia = (page: Page): Locator =>
  page.locator('.cartao', { has: page.getByRole('heading', { name: 'Sincronia', exact: true }) });

const sessaoGuardada = (page: Page): Promise<string | null> =>
  page.evaluate((chave) => localStorage.getItem(chave), CHAVE_SESSAO);

// Tudo que a página guardou em localStorage e sessionStorage, em um texto só.
const armazenado = (page: Page): Promise<string> =>
  page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]));

async function entrarPelaTela(page: Page): Promise<void> {
  await page.getByLabel('E-mail', { exact: true }).fill(EMAIL);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

const doFirestore = (pedidos: Pedido[]): Pedido[] => pedidos.filter((p) => p.url.startsWith(DOCUMENTOS));

test('entra com e-mail e senha e mostra quem está conectado', async ({ page }) => {
  const pedidos = await simular(page);
  await page.goto('./#ponte');
  await expect(cartaoSincronia(page)).toContainText('Os mesmos dados do app Foco, guardados na sua conta do Firebase.');
  await entrarPelaTela(page);
  await expect(cartaoSincronia(page)).toContainText(`Conectado como ${EMAIL}`);
  await expect(page.getByRole('button', { name: 'Sincronizar agora' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible();

  const entrada = pedidos[0];
  expect(entrada?.metodo).toBe('POST');
  expect(entrada?.url).toBe('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=chave-de-teste');
  expect(JSON.parse(entrada?.corpo ?? 'null')).toEqual({ email: EMAIL, password: SENHA, returnSecureToken: true });

  const guardada = JSON.parse((await sessaoGuardada(page)) ?? 'null') as Record<string, unknown>;
  expect(guardada).toMatchObject({
    uid: 'uid-de-teste',
    email: EMAIL,
    refreshToken: 'refresh-de-teste',
    idToken: 'token-de-teste',
  });
  expect(typeof guardada['vence']).toBe('number');
});

test('a senha não fica em localStorage nem em sessionStorage', async ({ page }) => {
  await simular(page);
  await page.goto('./#ponte');
  await entrarPelaTela(page);
  await expect(cartaoSincronia(page)).toContainText('Conectado como');
  const guardado = await armazenado(page);
  expect(guardado).not.toContain(SENHA);
});

test('senha errada mostra o texto do contrato, limpa a senha e não guarda sessão', async ({ page }) => {
  const pedidos = await simular(page, {
    entrar: { status: 400, corpo: { error: { code: 400, message: 'INVALID_LOGIN_CREDENTIALS' } } },
  });
  await page.goto('./#ponte');
  await entrarPelaTela(page);
  await expect(cartaoSincronia(page).getByRole('status')).toHaveText('E-mail ou senha incorretos.');
  await expect(page.getByLabel('Senha', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('E-mail', { exact: true })).toHaveValue(EMAIL);
  expect(await sessaoGuardada(page)).toBeNull();
  expect(pedidos).toHaveLength(1);
  const guardado = await armazenado(page);
  expect(guardado).not.toContain(SENHA);
});

test('depois de entrar, a rodada lê os dois arquivos (404) e grava os dois documentos', async ({ page }) => {
  const pedidos = await simular(page);
  await page.goto('./#ponte');
  await entrarPelaTela(page);
  await expect.poll(() => doFirestore(pedidos).length).toBe(4);

  const firestore = doFirestore(pedidos);
  expect(firestore.map((p) => `${p.metodo} ${p.url}`)).toEqual([
    `GET ${DOCUMENTOS}/foco-sync`,
    `PATCH ${DOCUMENTOS}/foco-sync`,
    `GET ${DOCUMENTOS}/foco-web`,
    `PATCH ${DOCUMENTOS}/foco-web`,
  ]);
  for (const pedido of firestore) expect(pedido.autorizacao).toBe('Bearer token-de-teste');

  for (const nome of ['foco-sync', 'foco-web']) {
    const gravacao = firestore.find((p) => p.metodo === 'PATCH' && p.url.endsWith(`/${nome}`));
    expect(gravacao?.tipo).toContain('application/json');
    const corpo = JSON.parse(gravacao?.corpo ?? 'null') as {
      fields: Record<string, Record<string, string>>;
    };
    expect(Object.keys(corpo.fields).sort()).toEqual(['codificacao', 'conteudo', 'gravadoEm', 'origem']);
    expect(corpo.fields['codificacao']).toEqual({ stringValue: 'gzip' });
    const base64 = corpo.fields['conteudo']?.['bytesValue'] ?? '';
    expect(base64).toMatch(/^[A-Za-z0-9+/]+=*$/);
    const texto = gunzipSync(Buffer.from(base64, 'base64')).toString('utf8');
    expect(JSON.parse(texto)).toMatchObject({ formato: 'foco-sync', versao: 1 });
    expect(corpo.fields['gravadoEm']?.['integerValue']).toMatch(/^\d{13}$/);
    expect(corpo.fields['origem']).toEqual({ stringValue: 'site' });
  }
});

test('a rodada seguinte lê de volta o que gravou, sem erro', async ({ page }) => {
  const pedidos = await simular(page);
  await page.goto('./#ponte');
  await entrarPelaTela(page);
  await expect.poll(() => doFirestore(pedidos).length).toBe(4);
  await expect(cartaoSincronia(page)).toContainText('Última sincronia');
  await page.getByRole('button', { name: 'Sincronizar agora' }).click();
  await expect.poll(() => doFirestore(pedidos).filter((p) => p.metodo === 'GET').length).toBe(4);
  await expect(cartaoSincronia(page)).toContainText('Última sincronia');
  await expect(cartaoSincronia(page)).not.toContainText('ilegível');
});

test('documento no formato antigo (texto, sem gzip) é arquivo estragado: avisa e não grava por cima', async ({
  page,
}) => {
  await semearSessao(page, false);
  const pedidos = await simular(page, { leituraEstragada: true });
  await page.goto('./#ponte');
  await expect(cartaoSincronia(page).getByRole('status')).toHaveText('O arquivo foco-sync no Firebase está ilegível.');
  expect(doFirestore(pedidos).map((p) => p.metodo)).toEqual(['GET']);
});

test('token vencido é renovado antes do pedido', async ({ page }) => {
  await semearSessao(page, true);
  const pedidos = await simular(page);
  await page.goto('./#ponte');
  await expect.poll(() => doFirestore(pedidos).length).toBe(4);

  const renovacao = pedidos[0];
  expect(renovacao?.url).toBe('https://securetoken.googleapis.com/v1/token?key=chave-de-teste');
  expect(renovacao?.metodo).toBe('POST');
  expect(renovacao?.tipo).toContain('application/x-www-form-urlencoded');
  expect(renovacao?.corpo).toBe('grant_type=refresh_token&refresh_token=refresh-de-teste');
  for (const pedido of doFirestore(pedidos)) expect(pedido.autorizacao).toBe('Bearer token-renovado');
  expect(pedidos.filter((p) => p.url.includes('securetoken'))).toHaveLength(1);
  expect(JSON.parse((await sessaoGuardada(page)) ?? 'null')).toMatchObject({
    refreshToken: 'refresh-renovado',
    idToken: 'token-renovado',
    email: EMAIL,
  });
});

test('401 no documento renova o token uma vez e repete o pedido', async ({ page }) => {
  await semearSessao(page, false);
  const pedidos = await simular(page, { primeiraLeituraRecusada: true });
  await page.goto('./#ponte');
  await expect.poll(() => doFirestore(pedidos).length).toBe(5);

  expect(pedidos.map((p) => `${p.metodo} ${p.url.split('?')[0] ?? ''}`).slice(0, 3)).toEqual([
    `GET ${DOCUMENTOS}/foco-sync`,
    'POST https://securetoken.googleapis.com/v1/token',
    `GET ${DOCUMENTOS}/foco-sync`,
  ]);
  expect(pedidos[0]?.autorizacao).toBe('Bearer token-guardado');
  expect(pedidos[2]?.autorizacao).toBe('Bearer token-renovado');
});

test('renovação recusada derruba a sessão e avisa', async ({ page }) => {
  await semearSessao(page, true);
  const pedidos = await simular(page, {
    renovar: { status: 400, corpo: { error: { code: 400, message: 'TOKEN_EXPIRED' } } },
  });
  await page.goto('./#ponte');
  await expect(cartaoSincronia(page).getByRole('status')).toHaveText('A sessão expirou. Entre de novo.');
  await expect(page.getByLabel('E-mail', { exact: true })).toBeVisible();
  expect(await sessaoGuardada(page)).toBeNull();
  expect(doFirestore(pedidos)).toHaveLength(0);
});

test('Sair apaga a sessão guardada e volta ao formulário', async ({ page }) => {
  await semearSessao(page, false);
  await simular(page);
  await page.goto('./#ponte');
  await expect(cartaoSincronia(page)).toContainText(`Conectado como ${EMAIL}`);
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByLabel('E-mail', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
  expect(await sessaoGuardada(page)).toBeNull();
});

test('Sair no meio da rodada: a renovação tardia é descartada, nada é guardado nem gravado', async ({ page }) => {
  await semearSessao(page, true);
  let soltar: () => void = () => undefined;
  const esperarRenovacao = new Promise<void>((resolver) => {
    soltar = resolver;
  });
  const pedidos = await simular(page, { esperarRenovacao });
  await page.goto('./#ponte');
  await expect.poll(() => pedidos.filter((p) => p.url.includes('securetoken')).length).toBe(1);
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByLabel('E-mail', { exact: true })).toBeVisible();
  const resposta = page.waitForResponse(/^https:\/\/securetoken\.googleapis\.com\//);
  soltar();
  await resposta;
  // Dá tempo de a rodada terminar (ela não faz mais nenhum pedido).
  await page.evaluate(
    () =>
      new Promise<void>((resolver) => {
        setTimeout(resolver, 500);
      }),
  );
  expect(await sessaoGuardada(page)).toBeNull();
  expect(doFirestore(pedidos)).toHaveLength(0);
  await expect(page.getByLabel('E-mail', { exact: true })).toBeVisible();
  await expect(cartaoSincronia(page)).not.toContainText('expirou');
  await expect(cartaoSincronia(page)).not.toContainText('Conectado como');
});

// Faz o armazenamento recusar a gravação de uma chave, como se estivesse cheio.
async function encherArmazenamento(page: Page, chave: string): Promise<void> {
  await page.addInitScript((alvo) => {
    const original = Object.getOwnPropertyDescriptor(Storage.prototype, 'setItem')?.value as (
      this: Storage,
      nome: string,
      valor: string,
    ) => void;
    Storage.prototype.setItem = function (this: Storage, nome: string, valor: string): void {
      if (nome === alvo) throw new DOMException('cheio', 'QuotaExceededError');
      original.call(this, nome, valor);
    };
  }, chave);
}

test('exceção ao guardar a sessão no login não vira "sem conexão"', async ({ page }) => {
  await encherArmazenamento(page, CHAVE_SESSAO);
  await simular(page);
  await page.goto('./#ponte');
  await entrarPelaTela(page);
  await expect(cartaoSincronia(page).getByRole('status')).toHaveText('Não foi possível entrar por um erro inesperado.');
  expect(await sessaoGuardada(page)).toBeNull();
});

test('exceção no meio da rodada não vira "sem conexão"', async ({ page }) => {
  await semearSessao(page, false);
  await encherArmazenamento(page, 'foco-web:ultima-sincronia');
  await simular(page);
  await page.goto('./#ponte');
  await expect(cartaoSincronia(page).getByRole('status')).toHaveText('A sincronia falhou por um erro inesperado.');
});
