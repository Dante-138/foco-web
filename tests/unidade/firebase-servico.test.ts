import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ErroFirebase,
  ErroSaiu,
  entrar,
  firebaseConfigurado,
  gravarArquivo,
  lerArquivo,
  sessaoAtual,
} from '../../src/servicos/firebase.ts';

// Sem a chave de API e o projeto (o estado do build publicado), a sincronia fica desligada: nada
// vai para a rede e as chamadas dizem que a configuração falta.
const config = vi.hoisted(() => ({ chaveDeApi: '', projeto: '' }));
vi.mock('../../src/servicos/firebase-config.ts', () => ({ CONFIG_FIREBASE: config }));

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

// Com o projeto de mentira configurado e um fetch que responde o que cada teste manda.
describe('com configuração: ramos de erro e saída no meio do pedido', () => {
  const CHAVE = 'foco-web:firebase';
  const SESSAO = {
    uid: 'uid-de-teste',
    email: 'pessoa@exemplo.test',
    refreshToken: 'refresh-de-teste',
    idToken: 'token-de-teste',
  };
  let guardado: Map<string, string>;

  const json = (status: number, corpo: unknown): Response =>
    new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
  const renovada = (uid: string): Response =>
    json(200, { id_token: 'token-novo', refresh_token: 'refresh-novo', expires_in: '3600', user_id: uid });
  const urlsPedidas = (): string[] => rede.mock.calls.map((chamada) => String(chamada[0]));

  function guardarSessao(vence: number, uid = SESSAO.uid): void {
    guardado.set(CHAVE, JSON.stringify({ ...SESSAO, uid, vence }));
  }

  // Um pedido que fica pendurado até o teste soltar a resposta.
  function pendente(): { promessa: Promise<Response>; soltar: (resposta: Response) => void } {
    let soltar: (resposta: Response) => void = () => undefined;
    const promessa = new Promise<Response>((resolver) => {
      soltar = resolver;
    });
    return {
      promessa,
      soltar: (resposta) => {
        soltar(resposta);
      },
    };
  }

  beforeEach(() => {
    config.chaveDeApi = 'chave-de-teste';
    config.projeto = 'projeto-de-teste';
    guardado = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (chave: string) => guardado.get(chave) ?? null,
      setItem: (chave: string, valor: string) => void guardado.set(chave, valor),
      removeItem: (chave: string) => void guardado.delete(chave),
    });
  });

  afterEach(() => {
    config.chaveDeApi = '';
    config.projeto = '';
  });

  it('renovação que chega depois do "Sair" é descartada: nada é guardado e nenhum pedido segue', async () => {
    guardarSessao(Date.now() - 1000);
    const { promessa, soltar } = pendente();
    rede.mockReturnValueOnce(promessa);
    const rodada = motivo(gravarArquivo('foco-sync', '{}'));
    await vi.waitFor(() => {
      expect(rede).toHaveBeenCalledTimes(1);
    });
    guardado.delete(CHAVE);
    soltar(renovada(SESSAO.uid));
    const erro = await rodada;
    expect(erro).toBeInstanceOf(ErroSaiu);
    expect(erro).toMatchObject({ message: '' });
    expect(guardado.has(CHAVE)).toBe(false);
    expect(rede).toHaveBeenCalledTimes(1);
  });

  it('renovação que chega com outra conta já guardada não sobrescreve a outra conta', async () => {
    guardarSessao(Date.now() - 1000);
    const { promessa, soltar } = pendente();
    rede.mockReturnValueOnce(promessa);
    const rodada = motivo(lerArquivo('foco-sync'));
    await vi.waitFor(() => {
      expect(rede).toHaveBeenCalledTimes(1);
    });
    guardarSessao(Date.now() + 3_600_000, 'uid-de-outra-pessoa');
    soltar(renovada(SESSAO.uid));
    expect(await rodada).toBeInstanceOf(ErroSaiu);
    expect(JSON.parse(guardado.get(CHAVE) ?? 'null')).toMatchObject({ uid: 'uid-de-outra-pessoa' });
    expect(rede).toHaveBeenCalledTimes(1);
  });

  it('sem sessão guardada (a pessoa saiu), o pedido para em silêncio e não vai para a rede', async () => {
    expect(await motivo(lerArquivo('foco-sync'))).toBeInstanceOf(ErroSaiu);
    expect(rede).not.toHaveBeenCalled();
  });

  it('dois 401 seguidos acabam a sessão e avisam que ela expirou', async () => {
    guardarSessao(Date.now() + 3_600_000);
    rede
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(renovada(SESSAO.uid))
      .mockResolvedValueOnce(json(401, {}));
    const erro = await motivo(lerArquivo('foco-sync'));
    expect(erro).toBeInstanceOf(ErroFirebase);
    expect(erro).not.toBeInstanceOf(ErroSaiu);
    expect(erro).toMatchObject({ message: 'A sessão expirou. Entre de novo.' });
    expect(guardado.has(CHAVE)).toBe(false);
    expect(urlsPedidas()).toHaveLength(3);
  });

  it('sair durante o segundo pedido também termina sem o texto de sessão expirada', async () => {
    guardarSessao(Date.now() + 3_600_000);
    const { promessa, soltar } = pendente();
    rede.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(renovada(SESSAO.uid)).mockReturnValueOnce(promessa);
    const rodada = motivo(lerArquivo('foco-sync'));
    await vi.waitFor(() => {
      expect(rede).toHaveBeenCalledTimes(3);
    });
    guardado.delete(CHAVE);
    soltar(json(401, {}));
    expect(await rodada).toBeInstanceOf(ErroSaiu);
  });

  it('403 no GET diz para conferir as regras do banco', async () => {
    guardarSessao(Date.now() + 3_600_000);
    rede.mockResolvedValueOnce(json(403, { error: { code: 403 } }));
    expect(await motivo(lerArquivo('foco-sync'))).toMatchObject({
      message: 'O Firebase recusou o acesso. Confira as regras do banco.',
    });
    expect(guardado.has(CHAVE)).toBe(true);
  });

  it('403 no PATCH diz para conferir as regras do banco', async () => {
    guardarSessao(Date.now() + 3_600_000);
    rede.mockResolvedValueOnce(json(403, { error: { code: 403 } }));
    expect(await motivo(gravarArquivo('foco-sync', '{}'))).toMatchObject({
      message: 'O Firebase recusou o acesso. Confira as regras do banco.',
    });
  });

  it('PATCH com outro status de erro cita o status', async () => {
    guardarSessao(Date.now() + 3_600_000);
    rede.mockResolvedValueOnce(json(500, { error: { code: 500 } }));
    const erro = await motivo(gravarArquivo('foco-sync', '{}'));
    expect(erro).toBeInstanceOf(ErroFirebase);
    expect(erro).toMatchObject({ message: 'O Firebase respondeu 500.' });
  });
});
