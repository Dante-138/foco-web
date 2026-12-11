// Conta Google: login (OAuth 2, fluxo de token pelo redirecionamento da própria página, sem
// biblioteca externa) e os arquivos na pasta oculta do app no Drive (appDataFolder).
//
// O ID do cliente não é segredo: ele identifica o app na tela de permissão do Google. A chave
// secreta do cliente nunca entra no site. O token fica só neste navegador e vale uma hora.

// Cliente OAuth do tipo Web do projeto Foco no Google Cloud (ver docs/PONTE.md).
const CONFIG: { clienteId: string } = {
  clienteId: '364362852689-i92kijeapvnm3i67lprd687jfv3etkpo.apps.googleusercontent.com',
};
export const CLIENTE_ID = CONFIG.clienteId;

const ESCOPOS = [
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/calendar.readonly',
].join(' ');
const CHAVE_TOKEN = 'foco-web:google';
const API = 'https://www.googleapis.com';

export class ErroGoogle extends Error {}

export const googleConfigurado = (): boolean => CLIENTE_ID !== '';

// Endereço de volta do login: a raiz do site (registrada no cliente OAuth).
const enderecoDeVolta = (): string => `${location.origin}${location.pathname}`;

export function tokenAtual(): string | null {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_TOKEN) ?? 'null') as unknown;
    if (salvo === null || typeof salvo !== 'object') return null;
    const { valor, expira } = salvo as { valor?: unknown; expira?: unknown };
    return typeof valor === 'string' && typeof expira === 'number' && expira > Date.now() + 60_000 ? valor : null;
  } catch {
    return null;
  }
}

export function sair(): void {
  localStorage.removeItem(CHAVE_TOKEN);
}

// Vai para a tela de login do Google. Na volta, capturarRetorno() guarda o token.
export function entrar(): void {
  const parametros = new URLSearchParams({
    client_id: CLIENTE_ID,
    redirect_uri: enderecoDeVolta(),
    response_type: 'token',
    scope: ESCOPOS,
    include_granted_scopes: 'true',
    state: 'foco-web',
  });
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${parametros.toString()}`);
}

// Na carga da página: se ela voltou do login, guarda o token, limpa o endereço e devolve a
// mensagem para mostrar (ou null se não era volta de login).
export function capturarRetorno(): string | null {
  const parametros = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (parametros.get('state') !== 'foco-web') return null;
  history.replaceState(null, '', `${location.pathname}#ponte`);
  const valor = parametros.get('access_token');
  if (!valor) return `O Google não liberou o acesso (${parametros.get('error') ?? 'cancelado'}).`;
  const duracao = Number(parametros.get('expires_in') ?? '3600');
  localStorage.setItem(CHAVE_TOKEN, JSON.stringify({ valor, expira: Date.now() + duracao * 1000 }));
  return 'Conta Google conectada.';
}

async function pedido(token: string, url: string, opcoes: RequestInit = {}): Promise<Response> {
  const cabecalhos = new Headers(opcoes.headers);
  cabecalhos.set('Authorization', `Bearer ${token}`);
  const resposta = await fetch(url, { ...opcoes, headers: cabecalhos });
  if (resposta.status === 401) {
    sair();
    throw new ErroGoogle('A sessão do Google expirou. Entre de novo.');
  }
  if (!resposta.ok) throw new ErroGoogle(`O Google respondeu ${String(resposta.status)}.`);
  return resposta;
}

async function acharArquivo(token: string, nome: string): Promise<string | null> {
  const consulta = encodeURIComponent(`name='${nome}'`);
  const resposta = await pedido(token, `${API}/drive/v3/files?spaces=appDataFolder&q=${consulta}&fields=files(id)`);
  const dados = (await resposta.json()) as { files?: { id?: unknown }[] };
  const id = dados.files?.[0]?.id;
  return typeof id === 'string' ? id : null;
}

export async function lerArquivo(token: string, nome: string): Promise<string | null> {
  const id = await acharArquivo(token, nome);
  if (id === null) return null;
  return (await pedido(token, `${API}/drive/v3/files/${id}?alt=media`)).text();
}

export async function gravarArquivo(token: string, nome: string, conteudo: string): Promise<void> {
  const id = await acharArquivo(token, nome);
  if (id !== null) {
    await pedido(token, `${API}/upload/drive/v3/files/${id}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: conteudo,
    });
    return;
  }
  const limite = `foco${String(Date.now())}`;
  const corpo = [
    `--${limite}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify({ name: nome, parents: ['appDataFolder'] }),
    `--${limite}`,
    'Content-Type: application/json',
    '',
    conteudo,
    `--${limite}--`,
  ].join('\r\n');
  await pedido(token, `${API}/upload/drive/v3/files?uploadType=multipart`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${limite}` },
    body: corpo,
  });
}
