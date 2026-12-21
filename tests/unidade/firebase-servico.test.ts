import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ErroFirebase,
  entrar,
  firebaseConfigurado,
  gravarArquivo,
  lerArquivo,
  sessaoAtual,
} from '../../src/servicos/firebase.ts';

// Sem a chave de API e o projeto (o estado do build publicado), a sincronia fica desligada: nada
// vai para a rede e as chamadas dizem que a configuração falta.
vi.mock('../../src/servicos/firebase-config.ts', () => ({ CONFIG_FIREBASE: { chaveDeApi: '', projeto: '' } }));

const rede = vi.fn();
const armazenamento = { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() };

beforeEach(() => {
  vi.stubGlobal('fetch', rede);
  vi.stubGlobal('localStorage', armazenamento);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

// O erro com que a promessa foi rejeitada (null se ela deu certo).
async function motivo(promessa: Promise<unknown>): Promise<unknown> {
  try {
    await promessa;
    return null;
  } catch (erro) {
    return erro;
  }
}

describe('sem configuração do Firebase', () => {
  it('a sincronia está desligada e ninguém está na conta', () => {
    expect(firebaseConfigurado()).toBe(false);
    expect(sessaoAtual()).toBeNull();
  });

  it.each([
    ['entrar', () => entrar('pessoa@exemplo.test', 'senha-de-teste')],
    ['lerArquivo', () => lerArquivo('foco-sync')],
    ['gravarArquivo', () => gravarArquivo('foco-sync', '{}')],
  ])('%s recusa com o texto de em preparo e nada vai para a rede', async (_nome, chamar) => {
    const erro = await motivo(chamar());
    expect(erro).toBeInstanceOf(ErroFirebase);
    expect(erro).toMatchObject({ message: 'Sincronia em preparo: falta a configuração do Firebase.' });
    expect(rede).not.toHaveBeenCalled();
    expect(armazenamento.setItem).not.toHaveBeenCalled();
  });
});
