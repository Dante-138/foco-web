import { describe, expect, it } from 'vitest';
import {
  LIMITE_BYTES,
  MENSAGENS,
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
  resolverConfig,
  sessaoValida,
  tamanhoUtf8,
  urlDocumento,
  urlEntrar,
  urlRenovar,
  type Sessao,
} from '../../src/nucleo/firebase.ts';

const AGORA = 1_700_000_000_000;

const SESSAO: Sessao = {
  uid: 'uid-de-teste',
  email: 'pessoa@exemplo.test',
  refreshToken: 'refresh-de-teste',
  idToken: 'token-de-teste',
  vence: AGORA + 3_600_000,
};

// O objeto sem uma das chaves.
const sem = (objeto: object, chave: string): Record<string, unknown> =>
  Object.fromEntries(Object.entries(objeto).filter(([nome]) => nome !== chave));

const erroDe = (message: string): unknown => ({ error: { code: 400, message } });

describe('MENSAGENS', () => {
  it('traz os textos do contrato, sem mudar uma letra', () => {
    expect(MENSAGENS).toEqual({
      emPreparo: 'Sincronia em preparo: falta a configuração do Firebase.',
      credenciais: 'E-mail ou senha incorretos.',
      desativada: 'Esta conta está desativada.',
      muitasTentativas: 'Muitas tentativas. Tente mais tarde.',
      semConexao: 'Sem conexão com o Firebase agora.',
      expirou: 'A sessão expirou. Entre de novo.',
      grande: 'Dados grandes demais para sincronizar (limite de 1 MB).',
      recusado: 'O Firebase recusou o acesso. Confira as regras do banco.',
    });
  });

  it('o limite é de 1 000 000 bytes', () => {
    expect(LIMITE_BYTES).toBe(1_000_000);
  });
});

describe('configurado e resolverConfig', () => {
  it('só vale com a chave e o projeto preenchidos', () => {
    expect(configurado({ chaveDeApi: 'chave', projeto: 'projeto' })).toBe(true);
    expect(configurado({ chaveDeApi: '', projeto: 'projeto' })).toBe(false);
    expect(configurado({ chaveDeApi: 'chave', projeto: '' })).toBe(false);
    expect(configurado({ chaveDeApi: '', projeto: '' })).toBe(false);
  });

  it('o valor do ambiente vale no lugar da constante', () => {
    const base = { chaveDeApi: 'chave-base', projeto: 'projeto-base' };
    expect(resolverConfig(base, { chaveDeApi: 'chave-de-teste', projeto: 'projeto-de-teste' })).toEqual({
      chaveDeApi: 'chave-de-teste',
      projeto: 'projeto-de-teste',
    });
  });

  it('ambiente ausente, vazio ou que não é texto deixa a constante', () => {
    const base = { chaveDeApi: 'chave-base', projeto: 'projeto-base' };
    expect(resolverConfig(base, { chaveDeApi: undefined, projeto: undefined })).toEqual(base);
    expect(resolverConfig(base, { chaveDeApi: '', projeto: '' })).toEqual(base);
    expect(resolverConfig(base, { chaveDeApi: 5, projeto: true })).toEqual(base);
  });

  it('cada valor é resolvido por si', () => {
    const base = { chaveDeApi: 'chave-base', projeto: 'projeto-base' };
    expect(resolverConfig(base, { chaveDeApi: 'outra', projeto: undefined })).toEqual({
      chaveDeApi: 'outra',
      projeto: 'projeto-base',
    });
    expect(resolverConfig(base, { chaveDeApi: undefined, projeto: 'outro' })).toEqual({
      chaveDeApi: 'chave-base',
      projeto: 'outro',
    });
  });
});

describe('endereços', () => {
  it('entrar e renovar levam a chave de API, codificada', () => {
    expect(urlEntrar('chave-de-teste')).toBe(
      'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=chave-de-teste',
    );
    expect(urlRenovar('chave-de-teste')).toBe('https://securetoken.googleapis.com/v1/token?key=chave-de-teste');
    expect(urlEntrar('a&b=c')).toBe(
      'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=a%26b%3Dc',
    );
    expect(urlRenovar('a&b=c')).toBe('https://securetoken.googleapis.com/v1/token?key=a%26b%3Dc');
  });

  it('o documento fica em usuarios/<uid>/arquivos/<nome>, cada parte codificada', () => {
    expect(urlDocumento('projeto-de-teste', 'uid-de-teste', 'foco-sync')).toBe(
      'https://firestore.googleapis.com/v1/projects/projeto-de-teste/databases/(default)/documents/usuarios/uid-de-teste/arquivos/foco-sync',
    );
    expect(urlDocumento('p/q', 'u?v', 'n#m')).toBe(
      'https://firestore.googleapis.com/v1/projects/p%2Fq/databases/(default)/documents/usuarios/u%3Fv/arquivos/n%23m',
    );
  });
});

describe('corpos dos pedidos', () => {
  it('entrar manda e-mail, senha e returnSecureToken', () => {
    expect(corpoDeEntrada('pessoa@exemplo.test', 'senha-de-teste')).toBe(
      '{"email":"pessoa@exemplo.test","password":"senha-de-teste","returnSecureToken":true}',
    );
  });

  it('renovar manda o refresh token codificado em formulário', () => {
    expect(corpoDeRenovacao('refresh-de-teste')).toBe('grant_type=refresh_token&refresh_token=refresh-de-teste');
    expect(corpoDeRenovacao('a+b/c=d&e')).toBe('grant_type=refresh_token&refresh_token=a%2Bb%2Fc%3Dd%26e');
  });

  it('gravar manda conteúdo, instante (texto) e origem site', () => {
    const corpo = corpoDeGravacao('{"formato":"foco-sync"}', AGORA);
    expect(corpo).toBe(
      '{"fields":{"conteudo":{"stringValue":"{\\"formato\\":\\"foco-sync\\"}"},"gravadoEm":{"integerValue":"1700000000000"},"origem":{"stringValue":"site"}}}',
    );
  });
});

describe('tamanhoUtf8 e cabeNoLimite', () => {
  it.each([
    ['', 0],
    ['a', 1],
    ['\u007f', 1],
    ['\u0080', 2],
    ['\u00e9', 2],
    ['\u07ff', 2],
    ['\u0800', 3],
    ['\u20ac', 3],
    ['\ud7ff', 3],
    ['\ue000', 3],
    ['\uffff', 3],
    ['\u{1f600}', 4],
    ['\u{10000}', 4],
    ['\u{10ffff}', 4],
    ['\u{10000}a', 5],
    ['a\u{10000}a', 6],
    ['\ud800', 3],
    ['\udbff', 3],
    ['\udc00', 3],
    ['\udfff', 3],
    ['\ud800\ud7ff', 6],
    ['\ud800\udbff', 6],
    ['\ud800\ue000', 6],
    ['\ud800\udbffa', 7],
    ['\ud800a', 4],
    ['\u{10000}\udc00', 7],
    ['\u20ac\udc00', 6],
    ['\ue000\udc00', 6],
    ['\udc00\udc00', 6],
    ['a\udc00', 4],
  ])('%j tem %i bytes', (texto, bytes) => {
    expect(tamanhoUtf8(texto)).toBe(bytes);
  });

  it('o limite vale exatamente 1 000 000 bytes', () => {
    expect(cabeNoLimite('a'.repeat(1_000_000))).toBe(true);
    expect(cabeNoLimite('a'.repeat(1_000_001))).toBe(false);
  });

  it('conta bytes, não caracteres', () => {
    expect(cabeNoLimite('€'.repeat(333_333))).toBe(true);
    expect(cabeNoLimite('€'.repeat(333_334))).toBe(false);
    expect(cabeNoLimite('\u{1f600}'.repeat(250_000))).toBe(true);
    expect(cabeNoLimite('\u{1f600}'.repeat(250_001))).toBe(false);
  });
});

describe('sessaoValida', () => {
  it('vale se faltar mais de 60 s para vencer', () => {
    expect(sessaoValida({ ...SESSAO, vence: AGORA + 60_001 }, AGORA)).toBe(true);
    expect(sessaoValida({ ...SESSAO, vence: AGORA + 60_000 }, AGORA)).toBe(false);
    expect(sessaoValida({ ...SESSAO, vence: AGORA }, AGORA)).toBe(false);
    expect(sessaoValida({ ...SESSAO, vence: AGORA - 1 }, AGORA)).toBe(false);
  });
});

describe('lerSessaoGuardada', () => {
  it('lê a sessão completa', () => {
    expect(lerSessaoGuardada(JSON.stringify(SESSAO))).toEqual(SESSAO);
  });

  it.each(['uid', 'email', 'refreshToken', 'idToken', 'vence'])('sem %s não é sessão', (chave) => {
    expect(lerSessaoGuardada(JSON.stringify(sem(SESSAO, chave)))).toBeNull();
  });

  it.each(['uid', 'email', 'refreshToken', 'idToken'])('%s vazio não é sessão', (chave) => {
    expect(lerSessaoGuardada(JSON.stringify({ ...SESSAO, [chave]: '' }))).toBeNull();
  });

  it('vence que não é número não é sessão', () => {
    expect(lerSessaoGuardada(JSON.stringify({ ...SESSAO, vence: '123' }))).toBeNull();
    expect(lerSessaoGuardada('{"uid":"u","email":"e","refreshToken":"r","idToken":"i","vence":null}')).toBeNull();
  });

  it('texto que não é JSON, nem objeto, não é sessão e não lança', () => {
    expect(lerSessaoGuardada('{quebrado')).toBeNull();
    expect(lerSessaoGuardada('')).toBeNull();
    expect(lerSessaoGuardada('null')).toBeNull();
    expect(lerSessaoGuardada('"texto"')).toBeNull();
    expect(lerSessaoGuardada('42')).toBeNull();
    expect(lerSessaoGuardada('[]')).toBeNull();
  });
});

describe('lerEntrada', () => {
  const corpoBom = {
    idToken: 'token-de-teste',
    refreshToken: 'refresh-de-teste',
    expiresIn: '3600',
    localId: 'uid-de-teste',
    email: 'pessoa@exemplo.test',
  };

  it('200 completo vira sessão com o vencimento em ms', () => {
    expect(lerEntrada(200, corpoBom, AGORA)).toEqual({ ok: true, sessao: SESSAO });
    expect(lerEntrada(200, { ...corpoBom, expiresIn: '60' }, AGORA)).toEqual({
      ok: true,
      sessao: { ...SESSAO, vence: AGORA + 60_000 },
    });
  });

  it.each(['idToken', 'refreshToken', 'expiresIn', 'localId', 'email'])('200 sem %s é resposta ilegível', (chave) => {
    expect(lerEntrada(200, sem(corpoBom, chave), AGORA)).toEqual({ ok: false, mensagem: 'O Firebase respondeu 200.' });
  });

  it.each(['abc', '0', '-5', 'Infinity', '', 3600, null])('200 com expiresIn %j é resposta ilegível', (duracao) => {
    expect(lerEntrada(200, { ...corpoBom, expiresIn: duracao }, AGORA)).toEqual({
      ok: false,
      mensagem: 'O Firebase respondeu 200.',
    });
  });

  it.each([null, undefined, 'texto', 7, []])('200 com corpo %j é resposta ilegível e não lança', (corpo) => {
    expect(lerEntrada(200, corpo, AGORA)).toEqual({ ok: false, mensagem: 'O Firebase respondeu 200.' });
  });

  it.each(['EMAIL_NOT_FOUND', 'INVALID_PASSWORD', 'INVALID_LOGIN_CREDENTIALS', 'INVALID_EMAIL'])(
    '%s vira o texto de e-mail ou senha incorretos, com ou sem sufixo',
    (codigo) => {
      const esperado = { ok: false, mensagem: 'E-mail ou senha incorretos.' };
      expect(lerEntrada(400, erroDe(codigo), AGORA)).toEqual(esperado);
      expect(lerEntrada(400, erroDe(`${codigo} : detalhe`), AGORA)).toEqual(esperado);
    },
  );

  it('USER_DISABLED e TOO_MANY_ATTEMPTS_TRY_LATER têm texto próprio', () => {
    expect(lerEntrada(400, erroDe('USER_DISABLED'), AGORA)).toEqual({
      ok: false,
      mensagem: 'Esta conta está desativada.',
    });
    expect(lerEntrada(400, erroDe('USER_DISABLED : detalhe'), AGORA)).toEqual({
      ok: false,
      mensagem: 'Esta conta está desativada.',
    });
    expect(lerEntrada(400, erroDe('TOO_MANY_ATTEMPTS_TRY_LATER'), AGORA)).toEqual({
      ok: false,
      mensagem: 'Muitas tentativas. Tente mais tarde.',
    });
    expect(lerEntrada(400, erroDe('TOO_MANY_ATTEMPTS_TRY_LATER : detalhe'), AGORA)).toEqual({
      ok: false,
      mensagem: 'Muitas tentativas. Tente mais tarde.',
    });
  });

  it('o código só vale no começo do texto', () => {
    const esperado = { ok: false, mensagem: 'O Firebase respondeu 400.' };
    expect(lerEntrada(400, erroDe('XINVALID_PASSWORD'), AGORA)).toEqual(esperado);
    expect(lerEntrada(400, erroDe('algo : INVALID_PASSWORD'), AGORA)).toEqual(esperado);
    expect(lerEntrada(400, erroDe('XUSER_DISABLED'), AGORA)).toEqual(esperado);
    expect(lerEntrada(400, erroDe('XTOO_MANY_ATTEMPTS_TRY_LATER'), AGORA)).toEqual(esperado);
  });

  it('outro código, corpo ilegível ou erro mal formado dizem o status', () => {
    expect(lerEntrada(400, erroDe('OUTRO_CODIGO'), AGORA)).toEqual({
      ok: false,
      mensagem: 'O Firebase respondeu 400.',
    });
    expect(lerEntrada(500, null, AGORA)).toEqual({ ok: false, mensagem: 'O Firebase respondeu 500.' });
    expect(lerEntrada(503, undefined, AGORA)).toEqual({ ok: false, mensagem: 'O Firebase respondeu 503.' });
    expect(lerEntrada(502, 'texto', AGORA)).toEqual({ ok: false, mensagem: 'O Firebase respondeu 502.' });
    expect(lerEntrada(400, {}, AGORA)).toEqual({ ok: false, mensagem: 'O Firebase respondeu 400.' });
    expect(lerEntrada(400, { error: 'texto' }, AGORA)).toEqual({ ok: false, mensagem: 'O Firebase respondeu 400.' });
    expect(lerEntrada(400, { error: {} }, AGORA)).toEqual({ ok: false, mensagem: 'O Firebase respondeu 400.' });
    expect(lerEntrada(400, { error: { message: 5 } }, AGORA)).toEqual({
      ok: false,
      mensagem: 'O Firebase respondeu 400.',
    });
  });

  it('um status de sucesso que não é 200 também é lido como erro', () => {
    expect(lerEntrada(204, corpoBom, AGORA)).toEqual({ ok: false, mensagem: 'O Firebase respondeu 204.' });
  });
});

describe('lerRenovacao', () => {
  const corpoBom = {
    id_token: 'token-novo',
    refresh_token: 'refresh-novo',
    expires_in: '1800',
    user_id: 'uid-de-teste',
  };

  it('200 completo vira a sessão renovada, mantendo o e-mail', () => {
    expect(lerRenovacao(200, corpoBom, SESSAO, AGORA)).toEqual({
      tipo: 'ok',
      sessao: {
        uid: 'uid-de-teste',
        email: 'pessoa@exemplo.test',
        refreshToken: 'refresh-novo',
        idToken: 'token-novo',
        vence: AGORA + 1_800_000,
      },
    });
  });

  it.each(['id_token', 'refresh_token', 'expires_in', 'user_id'])(
    '200 sem %s é falha, sem apagar a sessão',
    (chave) => {
      expect(lerRenovacao(200, sem(corpoBom, chave), SESSAO, AGORA)).toEqual({
        tipo: 'falha',
        mensagem: 'O Firebase respondeu 200.',
      });
    },
  );

  it('200 com duração inválida é falha', () => {
    expect(lerRenovacao(200, { ...corpoBom, expires_in: '0' }, SESSAO, AGORA).tipo).toBe('falha');
    expect(lerRenovacao(200, null, SESSAO, AGORA).tipo).toBe('falha');
  });

  it('qualquer 400 derruba a sessão', () => {
    const esperado = { tipo: 'expirou', mensagem: 'A sessão expirou. Entre de novo.' };
    expect(lerRenovacao(400, null, SESSAO, AGORA)).toEqual(esperado);
    expect(lerRenovacao(400, erroDe('OUTRO'), SESSAO, AGORA)).toEqual(esperado);
  });

  it.each(['TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND', 'INVALID_REFRESH_TOKEN'])(
    '%s derruba a sessão, em qualquer status',
    (codigo) => {
      const esperado = { tipo: 'expirou', mensagem: 'A sessão expirou. Entre de novo.' };
      expect(lerRenovacao(401, erroDe(codigo), SESSAO, AGORA)).toEqual(esperado);
      expect(lerRenovacao(403, erroDe(`${codigo} : detalhe`), SESSAO, AGORA)).toEqual(esperado);
    },
  );

  it('só o status 200 vale como renovação, mesmo com o corpo completo', () => {
    expect(lerRenovacao(500, corpoBom, SESSAO, AGORA)).toEqual({
      tipo: 'falha',
      mensagem: 'O Firebase respondeu 500.',
    });
    expect(lerRenovacao(201, corpoBom, SESSAO, AGORA)).toEqual({
      tipo: 'falha',
      mensagem: 'O Firebase respondeu 201.',
    });
    expect(lerRenovacao(400, corpoBom, SESSAO, AGORA).tipo).toBe('expirou');
  });

  it('outra falha não derruba a sessão', () => {
    expect(lerRenovacao(500, null, SESSAO, AGORA)).toEqual({ tipo: 'falha', mensagem: 'O Firebase respondeu 500.' });
    expect(lerRenovacao(503, erroDe('OUTRO'), SESSAO, AGORA)).toEqual({
      tipo: 'falha',
      mensagem: 'O Firebase respondeu 503.',
    });
    expect(lerRenovacao(401, erroDe('XTOKEN_EXPIRED'), SESSAO, AGORA).tipo).toBe('falha');
  });
});

describe('mensagemDeStatus', () => {
  it('2xx é sucesso', () => {
    expect(mensagemDeStatus(199)).toBe('O Firebase respondeu 199.');
    expect(mensagemDeStatus(200)).toBeNull();
    expect(mensagemDeStatus(204)).toBeNull();
    expect(mensagemDeStatus(299)).toBeNull();
    expect(mensagemDeStatus(300)).toBe('O Firebase respondeu 300.');
  });

  it('403 manda conferir as regras do banco; o resto diz o status', () => {
    expect(mensagemDeStatus(403)).toBe('O Firebase recusou o acesso. Confira as regras do banco.');
    expect(mensagemDeStatus(401)).toBe('O Firebase respondeu 401.');
    expect(mensagemDeStatus(500)).toBe('O Firebase respondeu 500.');
  });
});

describe('lerDocumento', () => {
  it('200 com conteudo em texto devolve o texto', () => {
    const corpo = { fields: { conteudo: { stringValue: '{"a":1}' }, origem: { stringValue: 'app' } } };
    expect(lerDocumento(200, corpo)).toEqual({ tipo: 'texto', texto: '{"a":1}' });
  });

  it('conteudo vazio ainda é texto', () => {
    expect(lerDocumento(200, { fields: { conteudo: { stringValue: '' } } })).toEqual({ tipo: 'texto', texto: '' });
  });

  it('404 é arquivo que ainda não existe', () => {
    expect(lerDocumento(404, { error: { code: 404 } })).toEqual({ tipo: 'ausente' });
    expect(lerDocumento(404, null)).toEqual({ tipo: 'ausente' });
  });

  it.each([
    ['sem corpo', null],
    ['sem fields', {}],
    ['fields que não é objeto', { fields: 'texto' }],
    ['sem conteudo', { fields: {} }],
    ['conteudo que não é objeto', { fields: { conteudo: 'texto' } }],
    ['conteudo sem stringValue', { fields: { conteudo: {} } }],
    ['conteudo que não é texto', { fields: { conteudo: { integerValue: '5' } } }],
    ['stringValue que não é texto', { fields: { conteudo: { stringValue: 5 } } }],
  ])('200 %s é arquivo estragado', (_nome, corpo) => {
    expect(lerDocumento(200, corpo)).toEqual({ tipo: 'estragado' });
  });

  it('outros status viram erro com o texto do contrato', () => {
    expect(lerDocumento(403, null)).toEqual({
      tipo: 'erro',
      mensagem: 'O Firebase recusou o acesso. Confira as regras do banco.',
    });
    expect(lerDocumento(500, null)).toEqual({ tipo: 'erro', mensagem: 'O Firebase respondeu 500.' });
    expect(lerDocumento(401, null)).toEqual({ tipo: 'erro', mensagem: 'O Firebase respondeu 401.' });
  });
});

describe('mensagemEstragado', () => {
  it('cita o arquivo', () => {
    expect(mensagemEstragado('foco-sync')).toBe('O arquivo foco-sync no Firebase está ilegível.');
  });
});
