import { describe, expect, it } from 'vitest';
import {
  LIMITE_BYTES,
  MENSAGENS,
  base64ParaBytes,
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
  mensagemIlegivel,
  resolverConfig,
  sessaoValida,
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
      semCompressao: 'Este navegador não consegue comprimir os dados para sincronizar.',
      recusado: 'O Firebase recusou o acesso. Confira as regras do banco.',
      inesperadoNaRodada: 'A sincronia falhou por um erro inesperado.',
      inesperadoNaEntrada: 'Não foi possível entrar por um erro inesperado.',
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

  it('gravar manda os bytes em base64, a codificação, o instante (texto) e a origem site', () => {
    expect(corpoDeGravacao('H4sIAAAA', AGORA)).toBe(
      '{"fields":{"conteudo":{"bytesValue":"H4sIAAAA"},"codificacao":{"stringValue":"gzip"},"gravadoEm":{"integerValue":"1700000000000"},"origem":{"stringValue":"site"}}}',
    );
  });
});

const bytesDe = (texto: string): Uint8Array => Uint8Array.from(texto, (letra) => letra.charCodeAt(0));

describe('bytesParaBase64', () => {
  it.each([
    ['', ''],
    ['f', 'Zg=='],
    ['fo', 'Zm8='],
    ['foo', 'Zm9v'],
    ['foob', 'Zm9vYg=='],
    ['fooba', 'Zm9vYmE='],
    ['foobar', 'Zm9vYmFy'],
  ])('%j vira %j (vetores do RFC 4648)', (texto, base64) => {
    expect(bytesParaBase64(bytesDe(texto))).toBe(base64);
  });

  it('usa + e / e todos os bytes', () => {
    expect(bytesParaBase64(Uint8Array.of(251, 255, 191))).toBe('+/+/');
    expect(bytesParaBase64(Uint8Array.of(0, 0, 0))).toBe('AAAA');
    expect(bytesParaBase64(Uint8Array.of(255, 255, 255))).toBe('////');
    expect(bytesParaBase64(Uint8Array.of(255))).toBe('/w==');
    expect(bytesParaBase64(Uint8Array.of(255, 254))).toBe('//4=');
  });

  it('entrada grande não estoura', () => {
    const grande = new Uint8Array(3_000_000).fill(65);
    const texto = bytesParaBase64(grande);
    expect(texto.length).toBe(4_000_000);
    expect(texto.startsWith('QUFB')).toBe(true);
  });
});

describe('base64ParaBytes', () => {
  it.each([
    ['', ''],
    ['Zg==', 'f'],
    ['Zm8=', 'fo'],
    ['Zm9v', 'foo'],
    ['Zm9vYg==', 'foob'],
    ['Zm9vYmE=', 'fooba'],
    ['Zm9vYmFy', 'foobar'],
  ])('%j vira %j', (base64, texto) => {
    expect(base64ParaBytes(base64)).toEqual(bytesDe(texto));
  });

  it('lê + e / e o valor zero', () => {
    expect(base64ParaBytes('+/+/')).toEqual(Uint8Array.of(251, 255, 191));
    expect(base64ParaBytes('AAAA')).toEqual(Uint8Array.of(0, 0, 0));
    expect(base64ParaBytes('////')).toEqual(Uint8Array.of(255, 255, 255));
    expect(base64ParaBytes('/w==')).toEqual(Uint8Array.of(255));
    expect(base64ParaBytes('Ag==')).toEqual(Uint8Array.of(2));
  });

  it.each([
    ['Zg='],
    ['Zg'],
    ['Z'],
    ['Zm9'],
    ['Zm9vY'],
    ['Zg==Zg=='],
    ['=Zg='],
    ['Z=g='],
    ['Zm9v='],
    ['Zm9v==='],
    ['Zm9v\n'],
    ['\nZm9v'],
    [' Zm9v'],
    ['Zm9v '],
    ['Zm-v'],
    ['Zm_v'],
    ['Zm9\u00e9'],
    ['Zm9!'],
    ['Zm9v@'],
    ['@Zm9v'],
  ])('%j não é base64 válido', (texto) => {
    expect(base64ParaBytes(texto)).toBeNull();
  });

  it('todos os bytes dão a volta inteira, em tamanhos que cobrem os três restos', () => {
    const todos = Uint8Array.from({ length: 256 }, (_v, i) => i);
    for (const tamanho of [253, 254, 255, 256]) {
      const bytes = todos.slice(0, tamanho);
      expect(base64ParaBytes(bytesParaBase64(bytes))).toEqual(bytes);
    }
  });

  it('entrada grande dá a volta', () => {
    const grande = Uint8Array.from({ length: 3_000_001 }, (_v, i) => (i * 7) % 256);
    expect(base64ParaBytes(bytesParaBase64(grande))).toEqual(grande);
  });
});

describe('cabeNoLimite', () => {
  it('o limite vale exatamente 1 000 000 bytes comprimidos', () => {
    expect(cabeNoLimite(0)).toBe(true);
    expect(cabeNoLimite(1_000_000)).toBe(true);
    expect(cabeNoLimite(1_000_001)).toBe(false);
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
  const doc = (base64: unknown, codificacao: unknown = 'gzip'): unknown => ({
    fields: {
      conteudo: { bytesValue: base64 },
      codificacao: { stringValue: codificacao },
      origem: { stringValue: 'app' },
    },
  });

  it('200 com bytes em gzip devolve os bytes', () => {
    expect(lerDocumento(200, doc('Zm9vYmFy'))).toEqual({ tipo: 'bytes', bytes: bytesDe('foobar') });
  });

  it('conteudo vazio ainda são bytes (quem abre o gzip é o serviço)', () => {
    expect(lerDocumento(200, doc(''))).toEqual({ tipo: 'bytes', bytes: new Uint8Array(0) });
  });

  it('404 é arquivo que ainda não existe', () => {
    expect(lerDocumento(404, { error: { code: 404 } })).toEqual({ tipo: 'ausente' });
    expect(lerDocumento(404, null)).toEqual({ tipo: 'ausente' });
  });

  it.each([
    ['sem corpo', null],
    ['sem fields', {}],
    ['fields que não é objeto', { fields: 'texto' }],
    ['sem conteudo', { fields: { codificacao: { stringValue: 'gzip' } } }],
    ['conteudo que não é objeto', { fields: { conteudo: 'texto', codificacao: { stringValue: 'gzip' } } }],
    ['conteudo sem bytesValue', { fields: { conteudo: {}, codificacao: { stringValue: 'gzip' } } }],
    ['conteudo em stringValue (formato antigo)', { fields: { conteudo: { stringValue: 'Zm9v' } } }],
    ['bytesValue que não é texto', doc(1234)],
    ['sem codificacao', { fields: { conteudo: { bytesValue: 'Zm9v' } } }],
    ['codificacao que não é objeto', { fields: { conteudo: { bytesValue: 'Zm9v' }, codificacao: 'gzip' } }],
    ['codificacao diferente de gzip', doc('Zm9v', 'identity')],
    ['codificacao que não é texto', doc('Zm9v', 5)],
    ['base64 inválido', doc('Zm9')],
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

describe('mensagemIlegivel', () => {
  it('cita o arquivo e as duas causas possíveis', () => {
    expect(mensagemIlegivel('foco-web')).toBe(
      'O arquivo foco-web no Firebase não pôde ser lido (versão mais nova ou formato desconhecido).',
    );
  });
});

describe('mensagemEstragado', () => {
  it('cita o arquivo', () => {
    expect(mensagemEstragado('foco-sync')).toBe('O arquivo foco-sync no Firebase está ilegível.');
  });
});
