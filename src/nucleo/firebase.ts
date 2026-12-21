// Sincronia pelo Firebase (REST, sem biblioteca): a parte pura. Endereços, corpos dos pedidos,
// leitura das respostas, textos de erro, validade da sessão e limite de tamanho. O serviço
// (src/servicos/firebase.ts) cuida de fetch, armazenamento e relógio. O que vem da rede é
// desconfiado: nada aqui lança, tudo devolve um resultado com tipo.

export interface ConfigFirebase {
  chaveDeApi: string;
  projeto: string;
}

export interface Sessao {
  uid: string;
  email: string;
  refreshToken: string;
  idToken: string;
  vence: number; // ms (relógio do navegador) em que o idToken deixa de valer
}

export type ResultadoEntrada = { ok: true; sessao: Sessao } | { ok: false; mensagem: string };

export type ResultadoRenovacao =
  | { tipo: 'ok'; sessao: Sessao }
  | { tipo: 'expirou'; mensagem: string }
  | { tipo: 'falha'; mensagem: string };

export type Leitura =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'ausente' }
  | { tipo: 'estragado' }
  | { tipo: 'erro'; mensagem: string };

export const MENSAGENS = {
  emPreparo: 'Sincronia em preparo: falta a configuração do Firebase.',
  credenciais: 'E-mail ou senha incorretos.',
  desativada: 'Esta conta está desativada.',
  muitasTentativas: 'Muitas tentativas. Tente mais tarde.',
  semConexao: 'Sem conexão com o Firebase agora.',
  expirou: 'A sessão expirou. Entre de novo.',
  grande: 'Dados grandes demais para sincronizar (limite de 1 MB).',
  recusado: 'O Firebase recusou o acesso. Confira as regras do banco.',
} as const;

// O Firestore recusa documento acima de 1 MiB; o conteúdo fica abaixo disso, com folga para o resto.
export const LIMITE_BYTES = 1_000_000;

// A sessão vale se faltar mais que isto para vencer: dá tempo de o pedido chegar.
const MARGEM_MS = 60_000;

const CODIGOS_CREDENCIAIS = ['EMAIL_NOT_FOUND', 'INVALID_PASSWORD', 'INVALID_LOGIN_CREDENTIALS', 'INVALID_EMAIL'];
const CODIGOS_RENOVACAO_PERDIDA = ['TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND', 'INVALID_REFRESH_TOKEN'];

// ------------------------------------------------------------------ leitura segura

// Campo de um valor que veio da rede: nunca lança, devolve undefined se o valor não é objeto.
function campo(valor: unknown, chave: string): unknown {
  if (typeof valor !== 'object' || valor === null) return undefined;
  const lido: unknown = Reflect.get(valor, chave);
  return lido;
}

const textoDe = (valor: unknown): string | null => (typeof valor === 'string' && valor !== '' ? valor : null);

// Código do erro do Firebase, no começo do texto ("CODIGO" ou "CODIGO : detalhe").
function codigoDeErro(corpo: unknown): string | null {
  const mensagem = campo(campo(corpo, 'error'), 'message');
  return typeof mensagem === 'string' ? mensagem : null;
}

const comecaCom = (codigo: string | null, lista: readonly string[]): boolean =>
  codigo !== null && lista.some((c) => codigo.startsWith(c));

// Duração em segundos (texto, como o Firebase manda) para milissegundos; null se não vale.
function duracaoEmMs(valor: unknown): number | null {
  const texto = textoDe(valor);
  if (texto === null) return null;
  const segundos = Number(texto);
  return segundos > 0 && Number.isFinite(segundos) ? segundos * 1000 : null;
}

const respondeu = (status: number): string => `O Firebase respondeu ${String(status)}.`;

// --------------------------------------------------------------------- configuração

export const configurado = (config: ConfigFirebase): boolean => config.chaveDeApi !== '' && config.projeto !== '';

// A variável de ambiente do build (usada nos testes de navegador), quando existe, vale no lugar
// da constante do código.
export function resolverConfig(
  base: ConfigFirebase,
  ambiente: { chaveDeApi: unknown; projeto: unknown },
): ConfigFirebase {
  return {
    chaveDeApi: textoDe(ambiente.chaveDeApi) ?? base.chaveDeApi,
    projeto: textoDe(ambiente.projeto) ?? base.projeto,
  };
}

// ----------------------------------------------------------------- endereços e corpos

export const urlEntrar = (chaveDeApi: string): string =>
  `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(chaveDeApi)}`;

export const urlRenovar = (chaveDeApi: string): string =>
  `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(chaveDeApi)}`;

export const urlDocumento = (projeto: string, uid: string, nome: string): string =>
  `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projeto)}/databases/(default)/documents/usuarios/${encodeURIComponent(uid)}/arquivos/${encodeURIComponent(nome)}`;

export const corpoDeEntrada = (email: string, senha: string): string =>
  JSON.stringify({ email, password: senha, returnSecureToken: true });

export const corpoDeRenovacao = (refreshToken: string): string =>
  `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`;

// `integerValue` do Firestore é texto no JSON. Sem máscara, o documento inteiro é trocado.
export const corpoDeGravacao = (conteudo: string, agora: number): string =>
  JSON.stringify({
    fields: {
      conteudo: { stringValue: conteudo },
      gravadoEm: { integerValue: String(agora) },
      origem: { stringValue: 'site' },
    },
  });

// ------------------------------------------------------------------------ tamanho

const ehSurrogadoAlto = (c: number): boolean => c >= 0xd800 && c <= 0xdbff;
const ehSurrogadoBaixo = (c: number): boolean => c >= 0xdc00 && c <= 0xdfff;

// Bytes do texto em UTF-8 (sem TextEncoder: o núcleo não tem as definições do navegador). Um par
// de surrogados vale 4 bytes; surrogado solto vale 3 (o U+FFFD que o codificador poria no lugar).
export function tamanhoUtf8(texto: string): number {
  let bytes = 0;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    if (c < 0x80) {
      bytes += 1;
    } else if (c < 0x800) {
      bytes += 2;
    } else if (ehSurrogadoAlto(c) && ehSurrogadoBaixo(texto.charCodeAt(i + 1))) {
      bytes += 4;
      i++;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export const cabeNoLimite = (conteudo: string): boolean => tamanhoUtf8(conteudo) <= LIMITE_BYTES;

// ------------------------------------------------------------------------- sessão

export const sessaoValida = (sessao: Sessao, agora: number): boolean => sessao.vence > agora + MARGEM_MS;

function sessaoGuardada(bruto: unknown): Sessao | null {
  const uid = textoDe(campo(bruto, 'uid'));
  const email = textoDe(campo(bruto, 'email'));
  const refreshToken = textoDe(campo(bruto, 'refreshToken'));
  const idToken = textoDe(campo(bruto, 'idToken'));
  const vence = campo(bruto, 'vence');
  if (uid === null || email === null || refreshToken === null || idToken === null) return null;
  if (typeof vence !== 'number' || !Number.isFinite(vence)) return null;
  return { uid, email, refreshToken, idToken, vence };
}

// A sessão guardada no aparelho, ou null se o texto não for uma sessão completa.
export function lerSessaoGuardada(texto: string): Sessao | null {
  try {
    return sessaoGuardada(JSON.parse(texto) as unknown);
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ entrar e renovar

function mensagemDeEntrada(status: number, corpo: unknown): string {
  const codigo = codigoDeErro(corpo);
  if (comecaCom(codigo, CODIGOS_CREDENCIAIS)) return MENSAGENS.credenciais;
  if (comecaCom(codigo, ['USER_DISABLED'])) return MENSAGENS.desativada;
  if (comecaCom(codigo, ['TOO_MANY_ATTEMPTS_TRY_LATER'])) return MENSAGENS.muitasTentativas;
  return respondeu(status);
}

function sessaoDeEntrada(corpo: unknown, agora: number): Sessao | null {
  const idToken = textoDe(campo(corpo, 'idToken'));
  const refreshToken = textoDe(campo(corpo, 'refreshToken'));
  const uid = textoDe(campo(corpo, 'localId'));
  const email = textoDe(campo(corpo, 'email'));
  const duracao = duracaoEmMs(campo(corpo, 'expiresIn'));
  if (idToken === null || refreshToken === null || uid === null || email === null || duracao === null) return null;
  return { uid, email, refreshToken, idToken, vence: agora + duracao };
}

export function lerEntrada(status: number, corpo: unknown, agora: number): ResultadoEntrada {
  if (status === 200) {
    const sessao = sessaoDeEntrada(corpo, agora);
    if (sessao !== null) return { ok: true, sessao };
  }
  return { ok: false, mensagem: mensagemDeEntrada(status, corpo) };
}

function sessaoRenovada(corpo: unknown, anterior: Sessao, agora: number): Sessao | null {
  const idToken = textoDe(campo(corpo, 'id_token'));
  const refreshToken = textoDe(campo(corpo, 'refresh_token'));
  const uid = textoDe(campo(corpo, 'user_id'));
  const duracao = duracaoEmMs(campo(corpo, 'expires_in'));
  if (idToken === null || refreshToken === null || uid === null || duracao === null) return null;
  return { uid, email: anterior.email, refreshToken, idToken, vence: agora + duracao };
}

// Renovação recusada (qualquer 400 ou um dos códigos de sessão perdida): a sessão acaba.
// Qualquer outra falha (servidor fora do ar, resposta ilegível) não apaga a sessão.
export function lerRenovacao(status: number, corpo: unknown, anterior: Sessao, agora: number): ResultadoRenovacao {
  if (status === 200) {
    const sessao = sessaoRenovada(corpo, anterior, agora);
    if (sessao !== null) return { tipo: 'ok', sessao };
  }
  if (status === 400 || comecaCom(codigoDeErro(corpo), CODIGOS_RENOVACAO_PERDIDA)) {
    return { tipo: 'expirou', mensagem: MENSAGENS.expirou };
  }
  return { tipo: 'falha', mensagem: respondeu(status) };
}

// -------------------------------------------------------------------------- arquivos

// Texto de erro de um status do Firestore, ou null se o status é de sucesso. O 401 (renovar o
// token e repetir) é do serviço; aqui ele cai no texto geral.
export function mensagemDeStatus(status: number): string | null {
  if (status >= 200 && status < 300) return null;
  if (status === 403) return MENSAGENS.recusado;
  return respondeu(status);
}

export const mensagemEstragado = (nome: string): string => `O arquivo ${nome} no Firebase está ilegível.`;

export function lerDocumento(status: number, corpo: unknown): Leitura {
  if (status === 404) return { tipo: 'ausente' };
  const falha = mensagemDeStatus(status);
  if (falha !== null) return { tipo: 'erro', mensagem: falha };
  const texto = campo(campo(campo(corpo, 'fields'), 'conteudo'), 'stringValue');
  return typeof texto === 'string' ? { tipo: 'texto', texto } : { tipo: 'estragado' };
}
