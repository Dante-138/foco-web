import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { capturarRetorno, entrar, tokenAtual } from '../../src/servicos/google.ts';

// Armazenamento de mentira com a mesma interface mínima do navegador.
function armazenamento(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const dados = new Map<string, string>();
  return {
    getItem: (chave) => dados.get(chave) ?? null,
    setItem: (chave, valor) => void dados.set(chave, valor),
    removeItem: (chave) => void dados.delete(chave),
  };
}

const sessao = armazenamento();
const local = armazenamento();
const lugar = { origin: 'https://exemplo.test', pathname: '/foco-web/', hash: '', assign: vi.fn() };
const historico = { replaceState: vi.fn() };

// O endereço de login que entrar() mandou abrir, como parâmetros.
const ultimoLogin = (): URLSearchParams => {
  const endereco = lugar.assign.mock.lastCall?.[0] as string;
  expect(endereco.startsWith('https://accounts.google.com/o/oauth2/v2/auth?')).toBe(true);
  return new URL(endereco).searchParams;
};

beforeEach(() => {
  vi.stubGlobal('location', lugar);
  vi.stubGlobal('history', historico);
  vi.stubGlobal('sessionStorage', sessao);
  vi.stubGlobal('localStorage', local);
  lugar.hash = '';
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  sessao.removeItem('foco-web:login');
  local.removeItem('foco-web:google');
});

describe('entrar', () => {
  it('manda o state sorteado, o mesmo guardado na sessão, e pede só a pasta oculta do Drive', () => {
    entrar();
    const parametros = ultimoLogin();
    const estado = parametros.get('state');
    expect(estado).toMatch(/^[0-9a-f]{32}$/);
    expect(sessao.getItem('foco-web:login')).toBe(estado);
    expect(parametros.get('scope')).toBe('https://www.googleapis.com/auth/drive.appdata');
    expect(parametros.get('response_type')).toBe('token');
    expect(parametros.get('redirect_uri')).toBe('https://exemplo.test/foco-web/');
  });

  it('cada tentativa tem um state diferente', () => {
    entrar();
    const primeiro = ultimoLogin().get('state');
    entrar();
    expect(ultimoLogin().get('state')).not.toBe(primeiro);
  });
});

describe('capturarRetorno', () => {
  it('endereço comum não mexe em nada', () => {
    entrar();
    lugar.hash = '#tarefas';
    expect(capturarRetorno()).toBeNull();
    expect(historico.replaceState).not.toHaveBeenCalled();
    expect(sessao.getItem('foco-web:login')).not.toBeNull();
  });

  it('com o state que entrar() gerou, guarda o token uma vez só', () => {
    entrar();
    const estado = ultimoLogin().get('state') ?? '';
    lugar.hash = `#state=${estado}&access_token=tokenbom&expires_in=3600`;
    expect(capturarRetorno()).toBe('Conta conectada');
    expect(tokenAtual()).toBe('tokenbom');
    expect(sessao.getItem('foco-web:login')).toBeNull();
    expect(historico.replaceState).toHaveBeenLastCalledWith(null, '', '/foco-web/#ponte');

    lugar.hash = `#state=${estado}&access_token=outrotoken&expires_in=3600`;
    expect(capturarRetorno()).toBe('Login do Google não reconhecido');
    expect(tokenAtual()).toBe('tokenbom');
  });

  it('state que não confere: avisa, limpa o endereço e não guarda nada nem gasta o state', () => {
    entrar();
    lugar.hash = '#state=foco-web&access_token=tokenfalso&expires_in=3600';
    expect(capturarRetorno()).toBe('Login do Google não reconhecido');
    expect(tokenAtual()).toBeNull();
    expect(sessao.getItem('foco-web:login')).not.toBeNull();
    expect(historico.replaceState).toHaveBeenLastCalledWith(null, '', '/foco-web/#ponte');
  });

  it('recusa do Google com o state certo não repete texto do endereço e gasta o state', () => {
    entrar();
    const estado = ultimoLogin().get('state') ?? '';
    lugar.hash = `#state=${estado}&error=texto%20de%20fora`;
    expect(capturarRetorno()).toBe('O Google não liberou o acesso');
    expect(tokenAtual()).toBeNull();
    expect(sessao.getItem('foco-web:login')).toBeNull();
  });
});
