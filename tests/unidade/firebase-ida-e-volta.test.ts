import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroFirebase, gravarArquivo, lerArquivo } from '../../src/servicos/firebase.ts';

// Com o projeto de mentira configurado, o serviço fala com um Firestore de mentira (fetch trocado):
// o que se grava é o que se lê de volta, comprimido em gzip no caminho.
vi.mock('../../src/servicos/firebase-config.ts', () => ({
  CONFIG_FIREBASE: { chaveDeApi: 'chave-de-teste', projeto: 'projeto-de-teste' },
}));

const DOCUMENTO =
  'https://firestore.googleapis.com/v1/projects/projeto-de-teste/databases/(default)/documents/usuarios/uid-de-teste/arquivos/foco-sync';

interface Gravado {
  fields: Record<string, Record<string, string>>;
}

let guardados: Map<string, Gravado>;
let pedidos: { metodo: string; url: string }[];

const resposta = (status: number, corpo: unknown): Response =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

function firestoreDeMentira(url: string, opcoes: RequestInit): Promise<Response> {
  const metodo = opcoes.method ?? 'GET';
  pedidos.push({ metodo, url });
  if (metodo === 'PATCH') {
    guardados.set(url, JSON.parse(opcoes.body as string) as Gravado);
    return Promise.resolve(resposta(200, { name: 'documento-de-teste' }));
  }
  const guardado = guardados.get(url);
  return Promise.resolve(guardado ? resposta(200, guardado) : resposta(404, { error: { code: 404 } }));
}

beforeEach(() => {
  guardados = new Map();
  pedidos = [];
  const sessao = {
    uid: 'uid-de-teste',
    email: 'pessoa@exemplo.test',
    refreshToken: 'refresh-de-teste',
    idToken: 'token-de-teste',
    vence: Date.now() + 3_600_000,
  };
  const armazem = new Map([['foco-web:firebase', JSON.stringify(sessao)]]);
  vi.stubGlobal('localStorage', {
    getItem: (chave: string) => armazem.get(chave) ?? null,
    setItem: (chave: string, valor: string) => void armazem.set(chave, valor),
    removeItem: (chave: string) => void armazem.delete(chave),
  });
  vi.stubGlobal('fetch', vi.fn(firestoreDeMentira));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// Texto que quase não comprime: 6 bits de entropia por letra, sorteados por uma sequência fixa.
function textoQueNaoComprime(tamanho: number): string {
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let estado = 2463534242;
  let texto = '';
  for (let i = 0; i < tamanho; i++) {
    estado ^= estado << 13;
    estado ^= estado >>> 17;
    estado ^= estado << 5;
    texto += letras.charAt((estado >>> 0) % 64);
  }
  return texto;
}

describe('gravar e ler', () => {
  it('o que se grava é o que se lê, com acento e emoji', async () => {
    const texto = '{"nota":"Ação, coração e ótimo: \u{1f600} ✓ ü"}';
    await gravarArquivo('foco-sync', texto);
    expect(await lerArquivo('foco-sync')).toBe(texto);
  });

  it('texto grande (3 MB) dá a volta e vai em gzip, bem abaixo do tamanho do texto', async () => {
    const texto = '{"pedaco":"abcdefghij"}'.repeat(130_000);
    expect(texto.length).toBeGreaterThan(2_900_000);
    await gravarArquivo('foco-sync', texto);
    expect(await lerArquivo('foco-sync')).toBe(texto);
    const campos = guardados.get(DOCUMENTO)?.fields;
    expect(campos?.['conteudo']?.['bytesValue']?.length ?? Infinity).toBeLessThan(100_000);
  });

  it('o corpo gravado traz bytesValue, codificacao gzip, gravadoEm em texto e origem site', async () => {
    await gravarArquivo('foco-sync', '{"a":1}');
    const campos = guardados.get(DOCUMENTO)?.fields;
    expect(Object.keys(campos ?? {}).sort()).toEqual(['codificacao', 'conteudo', 'gravadoEm', 'origem']);
    expect(campos?.['conteudo']?.['bytesValue']?.startsWith('H4sI')).toBe(true);
    expect(campos?.['codificacao']).toEqual({ stringValue: 'gzip' });
    expect(campos?.['gravadoEm']?.['integerValue']).toMatch(/^\d{13}$/);
    expect(campos?.['origem']).toEqual({ stringValue: 'site' });
  });

  it('arquivo que ainda não existe devolve null', async () => {
    expect(await lerArquivo('foco-sync')).toBeNull();
  });

  it('conteúdo comprimido acima de 1 000 000 bytes não é enviado', async () => {
    const erro = await gravarArquivo('foco-sync', textoQueNaoComprime(1_800_000)).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroFirebase);
    expect(erro).toMatchObject({ message: 'Dados grandes demais para sincronizar (limite de 1 MB).' });
    expect(pedidos.filter((p) => p.metodo === 'PATCH')).toHaveLength(0);
  });
});

describe('arquivo estragado', () => {
  const estragado = async (campos: Gravado['fields']): Promise<unknown> => {
    guardados.set(DOCUMENTO, { fields: campos });
    return lerArquivo('foco-sync').catch((e: unknown) => e);
  };
  const MENSAGEM = 'O arquivo foco-sync no Firebase está ilegível.';

  it.each([
    ['base64 válido que não é gzip', { conteudo: { bytesValue: 'Zm9vYmFy' }, codificacao: { stringValue: 'gzip' } }],
    ['bytes vazios', { conteudo: { bytesValue: '' }, codificacao: { stringValue: 'gzip' } }],
    ['base64 inválido', { conteudo: { bytesValue: 'Zm9' }, codificacao: { stringValue: 'gzip' } }],
    ['sem codificacao', { conteudo: { bytesValue: 'H4sIAAAA' } }],
    ['codificacao que não é gzip', { conteudo: { bytesValue: 'H4sIAAAA' }, codificacao: { stringValue: 'zip' } }],
    ['conteudo em texto (formato antigo)', { conteudo: { stringValue: '{}' } }],
  ])('%s: lança e não devolve texto', async (_nome, campos) => {
    const erro = await estragado(campos);
    expect(erro).toBeInstanceOf(ErroFirebase);
    expect(erro).toMatchObject({ message: MENSAGEM });
  });

  it('gzip que abre mas não é UTF-8 também é estragado', async () => {
    const invalido = new Uint8Array([0xff, 0xfe, 0xfd]);
    const fluxo = new Blob([invalido]).stream().pipeThrough(new CompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(fluxo).arrayBuffer());
    const { bytesParaBase64 } = await import('../../src/nucleo/firebase.ts');
    const erro = await estragado({
      conteudo: { bytesValue: bytesParaBase64(bytes) },
      codificacao: { stringValue: 'gzip' },
    });
    expect(erro).toMatchObject({ message: MENSAGEM });
  });
});

describe('sem CompressionStream', () => {
  it('ler e gravar dizem que o navegador não consegue comprimir, sem pedir nada', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    for (const chamada of [() => lerArquivo('foco-sync'), () => gravarArquivo('foco-sync', '{}')]) {
      const erro = await chamada().catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ErroFirebase);
      expect(erro).toMatchObject({ message: 'Este navegador não consegue comprimir os dados para sincronizar.' });
    }
    expect(pedidos).toHaveLength(0);
  });
});
