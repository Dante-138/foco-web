// Conta e arquivos no Firebase, por REST (sem biblioteca): login por e-mail e senha (Identity
// Toolkit) e um documento por arquivo no Firestore. Este arquivo só faz fetch, guarda a sessão no
// navegador e lê o relógio; o resto (endereços, corpos, leitura das respostas, textos) é do
// núcleo (src/nucleo/firebase.ts). A senha vai só do formulário para o corpo do pedido: não é
// guardada, nem aparece em mensagem de erro.

import {
  MENSAGENS,
  bytesParaBase64,
  cabeNoLimite,
  configurado,
  corpoDeEntrada,
  corpoDeGravacao,
  corpoDeRenovacao,
  lerDocumento,
  lerEntrada,
  lerRenovacao,
  lerSessaoGuardada,
  mensagemDeStatus,
  mensagemEstragado,
  sessaoValida,
  urlDocumento,
  urlEntrar,
  urlRenovar,
  type Sessao,
} from '../nucleo/firebase.ts';
import { CONFIG_FIREBASE } from './firebase-config.ts';

const CHAVE_SESSAO = 'foco-web:firebase';

export class ErroFirebase extends Error {}

// A pessoa saiu da conta no meio de um pedido: a rodada para sem erro na tela.
export class ErroSaiu extends ErroFirebase {
  constructor() {
    super('');
  }
}

interface Resposta {
  status: number;
  corpo: unknown;
}

export const firebaseConfigurado = (): boolean => configurado(CONFIG_FIREBASE);

function exigirConfiguracao(): void {
  if (!firebaseConfigurado()) throw new ErroFirebase(MENSAGENS.emPreparo);
}

function lerSessao(): Sessao | null {
  try {
    const texto = localStorage.getItem(CHAVE_SESSAO);
    return texto === null ? null : lerSessaoGuardada(texto);
  } catch {
    return null;
  }
}

function guardarSessao(sessao: Sessao): void {
  localStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao));
}

// Apaga só a sessão: os dados locais ficam.
export function sair(): void {
  localStorage.removeItem(CHAVE_SESSAO);
}

// Quem está na conta, para a tela (null se ninguém entrou).
export function sessaoAtual(): { uid: string; email: string } | null {
  const sessao = lerSessao();
  return sessao === null ? null : { uid: sessao.uid, email: sessao.email };
}

async function enviar(url: string, opcoes: RequestInit): Promise<Resposta> {
  let resposta: Response;
  try {
    resposta = await fetch(url, opcoes);
  } catch {
    throw new ErroFirebase(MENSAGENS.semConexao);
  }
  const corpo: unknown = await resposta.json().catch(() => null);
  return { status: resposta.status, corpo };
}

export async function entrar(email: string, senha: string): Promise<void> {
  exigirConfiguracao();
  const resposta = await enviar(urlEntrar(CONFIG_FIREBASE.chaveDeApi), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: corpoDeEntrada(email, senha),
  });
  const lido = lerEntrada(resposta.status, resposta.corpo, Date.now());
  if (!lido.ok) throw new ErroFirebase(lido.mensagem);
  guardarSessao(lido.sessao);
}

// Troca o refresh token por um token novo. Recusa da renovação acaba a sessão; falha de rede ou
// do servidor não apaga nada.
// Se a pessoa saiu (ou trocou de conta) enquanto o pedido andava, a resposta é descartada: nada é
// guardado e a rodada para.
const aindaNaConta = (sessao: Sessao): boolean => lerSessao()?.uid === sessao.uid;

async function renovar(sessao: Sessao): Promise<Sessao> {
  const resposta = await enviar(urlRenovar(CONFIG_FIREBASE.chaveDeApi), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: corpoDeRenovacao(sessao.refreshToken),
  });
  if (!aindaNaConta(sessao)) throw new ErroSaiu();
  const lido = lerRenovacao(resposta.status, resposta.corpo, sessao, Date.now());
  if (lido.tipo === 'ok') {
    guardarSessao(lido.sessao);
    return lido.sessao;
  }
  if (lido.tipo === 'expirou') sair();
  throw new ErroFirebase(lido.mensagem);
}

// A sessão guardada, renovada antes se o token já venceu (ou está para vencer).
async function sessaoParaUsar(): Promise<Sessao> {
  const sessao = lerSessao();
  if (sessao === null) throw new ErroSaiu();
  return sessaoValida(sessao, Date.now()) ? sessao : renovar(sessao);
}

function opcoesDoDocumento(metodo: 'GET' | 'PATCH', corpo: string | null, token: string): RequestInit {
  const cabecalhos: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (corpo === null) return { method: metodo, headers: cabecalhos };
  return { method: metodo, headers: { ...cabecalhos, 'Content-Type': 'application/json' }, body: corpo };
}

// Pede o documento com o token da sessão. Um 401 renova o token uma vez e repete o pedido; se
// voltar 401, a sessão acabou.
async function pedirDocumento(nome: string, metodo: 'GET' | 'PATCH', corpo: string | null): Promise<Resposta> {
  const sessao = await sessaoParaUsar();
  const url = urlDocumento(CONFIG_FIREBASE.projeto, sessao.uid, nome);
  const primeira = await enviar(url, opcoesDoDocumento(metodo, corpo, sessao.idToken));
  if (primeira.status !== 401) return primeira;
  const renovada = await renovar(sessao);
  const segunda = await enviar(url, opcoesDoDocumento(metodo, corpo, renovada.idToken));
  if (!aindaNaConta(sessao)) throw new ErroSaiu();
  if (segunda.status === 401) {
    sair();
    throw new ErroFirebase(MENSAGENS.expirou);
  }
  return segunda;
}

// Compressão da plataforma (assíncrona), por isso fica aqui e não no núcleo.
async function passarPeloFluxo(bytes: Uint8Array, fluxo: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const resposta = new Response(new Blob([new Uint8Array(bytes)]).stream().pipeThrough(fluxo));
  return new Uint8Array(await resposta.arrayBuffer());
}

const comprimir = (texto: string): Promise<Uint8Array> =>
  passarPeloFluxo(new TextEncoder().encode(texto), new CompressionStream('gzip'));

async function descomprimir(bytes: Uint8Array): Promise<string> {
  const aberto = await passarPeloFluxo(bytes, new DecompressionStream('gzip'));
  return new TextDecoder('utf-8', { fatal: true }).decode(aberto);
}

function exigirCompressao(): void {
  if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') {
    throw new ErroFirebase(MENSAGENS.semCompressao);
  }
}

// O texto do arquivo, ou null se ele ainda não existe. Documento que não abre (sem bytes, outra
// codificação, base64 ou gzip inválidos) é arquivo estragado: lança, para a rodada não juntar nem
// gravar por cima.
export async function lerArquivo(nome: string): Promise<string | null> {
  exigirConfiguracao();
  exigirCompressao();
  const resposta = await pedirDocumento(nome, 'GET', null);
  const lido = lerDocumento(resposta.status, resposta.corpo);
  if (lido.tipo === 'erro') throw new ErroFirebase(lido.mensagem);
  if (lido.tipo === 'ausente') return null;
  if (lido.tipo === 'bytes') {
    try {
      return await descomprimir(lido.bytes);
    } catch {
      // cai no arquivo estragado
    }
  }
  throw new ErroFirebase(mensagemEstragado(nome));
}

export async function gravarArquivo(nome: string, conteudo: string): Promise<void> {
  exigirConfiguracao();
  exigirCompressao();
  const comprimido = await comprimir(conteudo);
  if (!cabeNoLimite(comprimido.length)) throw new ErroFirebase(MENSAGENS.grande);
  const corpo = corpoDeGravacao(bytesParaBase64(comprimido), Date.now());
  const resposta = await pedirDocumento(nome, 'PATCH', corpo);
  const falha = mensagemDeStatus(resposta.status);
  if (falha !== null) throw new ErroFirebase(falha);
}
