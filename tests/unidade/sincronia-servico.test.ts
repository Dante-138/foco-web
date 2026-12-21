import { beforeEach, describe, expect, it, vi } from 'vitest';
import { paraArquivo } from '../../src/nucleo/sincronia.ts';

// A rodada de sincronia com o Firebase e a loja de mentira: o que importa aqui é o texto que a
// pessoa vê em cada tipo de falha.
const sessao = { uid: 'uid-de-teste', email: 'pessoa@exemplo.test' };

const mocks = vi.hoisted(() => ({
  lerArquivo: vi.fn(),
  gravarArquivo: vi.fn(),
  sessaoAtual: vi.fn(),
  gravarPendentes: vi.fn(),
  aplicarSincronia: vi.fn(),
}));

vi.mock('../../src/servicos/firebase.ts', () => {
  class ErroFirebase extends Error {}
  class ErroSaiu extends ErroFirebase {
    constructor() {
      super('');
    }
  }
  return {
    ErroFirebase,
    ErroSaiu,
    firebaseConfigurado: () => true,
    lerArquivo: mocks.lerArquivo,
    gravarArquivo: mocks.gravarArquivo,
    sessaoAtual: mocks.sessaoAtual,
  };
});

vi.mock('../../src/dados/loja.ts', () => ({
  gerarId: () => 'id-de-teste',
  gravarPendentes: mocks.gravarPendentes,
  loja: {
    copia: () => ({ pedacos: new Map<string, string>(), carimbos: {} }),
    plano: () => ({}),
    aplicarSincronia: mocks.aplicarSincronia,
    aoMudarLocal: vi.fn(),
  },
}));

const armazem = new Map<string, string>();
const gravarNoArmazem = vi.fn((chave: string, valor: string) => void armazem.set(chave, valor));
vi.stubGlobal('localStorage', {
  getItem: (chave: string) => armazem.get(chave) ?? null,
  setItem: gravarNoArmazem,
  removeItem: (chave: string) => void armazem.delete(chave),
});

const { sincronizar, situacaoDaSincronia } = await import('../../src/servicos/sincronia.ts');
const { ErroFirebase, ErroSaiu } = await import('../../src/servicos/firebase.ts');

const remotoComPreferencia = paraArquivo({
  pedacos: new Map([['["pref","lembretes"]', 'true']]),
  carimbos: { '["pref","lembretes"]': 5 },
});

beforeEach(() => {
  vi.clearAllMocks();
  armazem.clear();
  mocks.sessaoAtual.mockReturnValue(sessao);
  mocks.gravarPendentes.mockResolvedValue(undefined);
  mocks.aplicarSincronia.mockResolvedValue(undefined);
  mocks.lerArquivo.mockResolvedValue(null);
  mocks.gravarArquivo.mockResolvedValue(undefined);
});

describe('sincronizar: texto de cada falha', () => {
  it('rodada sem falha registra a última sincronia e nenhum erro', async () => {
    await sincronizar();
    expect(situacaoDaSincronia().erro).toBeNull();
    expect(situacaoDaSincronia().ultima).not.toBeNull();
  });

  it('falha do Firebase mostra o texto dela', async () => {
    mocks.lerArquivo.mockRejectedValue(new ErroFirebase('Sem conexão com o Firebase agora.'));
    await sincronizar();
    expect(situacaoDaSincronia().erro).toBe('Sem conexão com o Firebase agora.');
  });

  it('exceção ao aplicar os dados juntados não vira "sem conexão"', async () => {
    mocks.lerArquivo.mockResolvedValue(remotoComPreferencia);
    mocks.aplicarSincronia.mockRejectedValue(new TypeError('estourou'));
    await sincronizar();
    expect(mocks.aplicarSincronia).toHaveBeenCalledTimes(1);
    expect(situacaoDaSincronia().erro).toBe('A sincronia falhou por um erro inesperado.');
  });

  it('armazenamento cheio ao registrar o sucesso não vira "sem conexão"', async () => {
    gravarNoArmazem.mockImplementationOnce(() => {
      throw new DOMException('cheio', 'QuotaExceededError');
    });
    await sincronizar();
    expect(situacaoDaSincronia().erro).toBe('A sincronia falhou por um erro inesperado.');
  });

  it('sair no meio da rodada termina sem erro', async () => {
    mocks.lerArquivo.mockRejectedValue(new ErroSaiu());
    await sincronizar();
    expect(situacaoDaSincronia().erro).toBeNull();
    expect(situacaoDaSincronia().rodando).toBe(false);
  });

  it.each([
    ['JSON ilegível', '{nao e json'],
    ['formato errado', '{"formato":"outro","versao":1,"pedacos":{},"carimbos":{}}'],
    ['versão mais nova', '{"formato":"foco-sync","versao":99,"pedacos":{},"carimbos":{}}'],
  ])('arquivo que abre mas não é entendido (%s) tem o texto do contrato e não grava', async (_caso, texto) => {
    mocks.lerArquivo.mockResolvedValue(texto);
    await sincronizar();
    expect(situacaoDaSincronia().erro).toBe(
      'O arquivo foco-sync no Firebase não pôde ser lido (versão mais nova ou formato desconhecido).',
    );
    expect(mocks.gravarArquivo).not.toHaveBeenCalled();
  });
});
