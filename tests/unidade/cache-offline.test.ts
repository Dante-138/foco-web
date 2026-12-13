import { describe, expect, test } from 'vitest';
import {
  arquivosDaPagina,
  ehPaginaDoApp,
  entradasObsoletas,
  semBusca,
  trocarCopia,
  usaCopiaPrimeiro,
  type Copia,
} from '../../src/nucleo/cache-offline.ts';

describe('semBusca', () => {
  test('sem busca devolve o mesmo texto', () => {
    expect(semBusca('https://exemplo.test/foco/')).toBe('https://exemplo.test/foco/');
    expect(semBusca('https://exemplo.test/foco/#tarefas')).toBe('https://exemplo.test/foco/#tarefas');
  });

  test('com busca tira tudo do primeiro ? ao fim, inclusive outro ? dentro da busca', () => {
    expect(semBusca('https://exemplo.test/foco/?texto=segredo&url=a?b')).toBe('https://exemplo.test/foco/');
  });

  test('com busca e fragmento, o fragmento fica', () => {
    expect(semBusca('https://exemplo.test/foco/?texto=segredo#tarefas')).toBe('https://exemplo.test/foco/#tarefas');
  });

  test('? sozinho no fim sai', () => {
    expect(semBusca('https://exemplo.test/foco/?')).toBe('https://exemplo.test/foco/');
    expect(semBusca('https://exemplo.test/foco/?#hoje')).toBe('https://exemplo.test/foco/#hoje');
  });

  test('? só dentro do fragmento não é busca e fica', () => {
    expect(semBusca('https://exemplo.test/foco/#tarefas?x=1')).toBe('https://exemplo.test/foco/#tarefas?x=1');
    expect(semBusca('https://exemplo.test/foco/#?')).toBe('https://exemplo.test/foco/#?');
  });

  test('texto vazio continua vazio', () => {
    expect(semBusca('')).toBe('');
  });

  test('só a busca ou só o fragmento', () => {
    expect(semBusca('?a=1')).toBe('');
    expect(semBusca('#?a=1')).toBe('#?a=1');
  });
});

describe('arquivosDaPagina', () => {
  test('lê src e href que começam com ./, na ordem do HTML', () => {
    const html = [
      '<link rel="icon" href="./favicon.svg" type="image/svg+xml" />',
      '<script type="module" src="./assets/index-abc.js"></script>',
      '<link rel="stylesheet" href="./assets/index-def.css" />',
    ].join('\n');
    expect(arquivosDaPagina(html)).toEqual(['./favicon.svg', './assets/index-abc.js', './assets/index-def.css']);
  });

  test('ignora endereço de outro site, absoluto, âncora e atributo de outro nome', () => {
    const html = [
      '<a href="https://exemplo.test/x.js">fora</a>',
      '<a href="//exemplo.test/y.js">fora</a>',
      '<a href="/raiz.js">raiz</a>',
      '<a href="#topo">ancora</a>',
      '<a href="x./z.js">meio</a>',
      '<img alt="./nao-e-src.png" />',
      '<script src="./assets/ok.js"></script>',
    ].join('\n');
    expect(arquivosDaPagina(html)).toEqual(['./assets/ok.js']);
  });

  test('só aceita aspas duplas e o valor inteiro até a aspa', () => {
    expect(arquivosDaPagina("<script src='./assets/aspa-simples.js'></script>")).toEqual([]);
    expect(arquivosDaPagina('<script src="./assets/a b.js"></script>')).toEqual(['./assets/a b.js']);
    expect(arquivosDaPagina('<script src="./"></script>')).toEqual(['./']);
  });

  test('sem repetição e sem nada para guardar', () => {
    const html = '<link href="./a.svg"><link href="./b.svg"><link href="./a.svg">';
    expect(arquivosDaPagina(html)).toEqual(['./a.svg', './b.svg']);
    expect(arquivosDaPagina('')).toEqual([]);
  });
});

describe('entradasObsoletas', () => {
  test('devolve o que está guardado e não está nas mantidas, na ordem', () => {
    const entradas = ['a.js', 'b.js', 'c.js', 'd.js'];
    expect(entradasObsoletas(entradas, ['b.js', 'd.js'])).toEqual(['a.js', 'c.js']);
  });

  test('tudo mantido não apaga nada; nada mantido apaga tudo', () => {
    expect(entradasObsoletas(['a.js', 'b.js'], ['b.js', 'a.js', 'z.js'])).toEqual([]);
    expect(entradasObsoletas(['a.js', 'b.js'], [])).toEqual(['a.js', 'b.js']);
    expect(entradasObsoletas([], ['a.js'])).toEqual([]);
  });

  test('compara o endereço inteiro, não um pedaço', () => {
    expect(entradasObsoletas(['http://x.test/a.js'], ['a.js'])).toEqual(['http://x.test/a.js']);
  });
});

describe('usaCopiaPrimeiro', () => {
  test('arquivos de assets/ no escopo vão à cópia primeiro', () => {
    expect(usaCopiaPrimeiro('/assets/index-abc.js', '/')).toBe(true);
    expect(usaCopiaPrimeiro('/foco/assets/index-abc.css', '/foco/')).toBe(true);
  });

  test('manifest, favicon, ícones e a página vão à rede primeiro', () => {
    expect(usaCopiaPrimeiro('/manifest.webmanifest', '/')).toBe(false);
    expect(usaCopiaPrimeiro('/favicon.svg', '/')).toBe(false);
    expect(usaCopiaPrimeiro('/icone-512.png', '/')).toBe(false);
    expect(usaCopiaPrimeiro('/foco/manifest.webmanifest', '/foco/')).toBe(false);
  });

  test('assets só conta logo depois da base do escopo', () => {
    expect(usaCopiaPrimeiro('/outro/assets/x.js', '/')).toBe(false);
    expect(usaCopiaPrimeiro('/foco/assets/x.js', '/')).toBe(false);
    expect(usaCopiaPrimeiro('/xassets/x.js', '/')).toBe(false);
    expect(usaCopiaPrimeiro('/assets/x.js', '/foco/')).toBe(false);
  });
});

describe('ehPaginaDoApp', () => {
  const comAssets = ['./favicon.svg', './assets/index-abc.js'];

  test('HTML que aponta arquivo de assets/ é a página do app, com ou sem charset', () => {
    expect(ehPaginaDoApp('text/html', comAssets)).toBe(true);
    expect(ehPaginaDoApp('text/html; charset=utf-8', comAssets)).toBe(true);
  });

  test('tipo nulo ou que não é HTML não é a página', () => {
    expect(ehPaginaDoApp(null, comAssets)).toBe(false);
    expect(ehPaginaDoApp('application/json', comAssets)).toBe(false);
    expect(ehPaginaDoApp('image/png', comAssets)).toBe(false);
  });

  test('HTML sem arquivo de assets/ não é a página', () => {
    expect(ehPaginaDoApp('text/html', [])).toBe(false);
    expect(ehPaginaDoApp('text/html', ['./favicon.svg', './manifest.webmanifest'])).toBe(false);
    expect(ehPaginaDoApp('text/html', ['./outro/assets/x.js', './xassets/y.js'])).toBe(false);
  });

  test('basta um arquivo de assets/ no meio de arquivos de outros tipos', () => {
    expect(ehPaginaDoApp('text/html', ['./a.svg', './assets/x.css', './b.png'])).toBe(true);
  });
});

describe('trocarCopia', () => {
  const BASE = 'http://site.test/';
  const PAGINA = `${BASE}index.html`;
  const NOVO_JS = `${BASE}assets/index-novo.js`;
  const NOVO_CSS = `${BASE}assets/index-novo.css`;
  const FAVICON = `${BASE}favicon.svg`;

  /** Cópia de mentira: registra as chamadas em ordem e deixa o teste fazer um passo falhar. */
  function copiaDeMentira(inicial: string[], falhas: { baixar?: boolean; gravarPagina?: boolean } = {}) {
    const chamadas: string[] = [];
    let guardadas = [...inicial];
    const copia: Copia = {
      entradas: () => {
        chamadas.push('entradas');
        return Promise.resolve([...guardadas]);
      },
      baixar: (enderecos) => {
        chamadas.push(`baixar ${enderecos.join(',')}`);
        if (falhas.baixar) return Promise.reject(new Error('rede caiu'));
        guardadas = [...guardadas, ...enderecos];
        return Promise.resolve();
      },
      gravarPagina: () => {
        chamadas.push('gravarPagina');
        if (falhas.gravarPagina) return Promise.reject(new Error('disco cheio'));
        guardadas = [...guardadas.filter((entrada) => entrada !== PAGINA), PAGINA];
        return Promise.resolve();
      },
      apagar: (endereco) => {
        chamadas.push(`apagar ${endereco}`);
        guardadas = guardadas.filter((entrada) => entrada !== endereco);
        return Promise.resolve();
      },
    };
    return { copia, chamadas, guardadas: () => guardadas };
  }

  test('nada falta: baixa lista vazia, grava a página e apaga só o obsoleto', async () => {
    const velho = `${BASE}assets/index-velho.js`;
    const { copia, chamadas } = copiaDeMentira([PAGINA, NOVO_JS, NOVO_CSS, velho]);
    await trocarCopia(copia, PAGINA, [NOVO_JS, NOVO_CSS], BASE);
    expect(chamadas).toEqual(['entradas', 'baixar ', 'gravarPagina', 'entradas', `apagar ${velho}`]);
  });

  test('falta parte: baixa exatamente o que falta, na ordem ler, baixar, gravar, ler, apagar', async () => {
    const velho = `${BASE}assets/index-velho.css`;
    const { copia, chamadas, guardadas } = copiaDeMentira([PAGINA, NOVO_JS, velho]);
    await trocarCopia(copia, PAGINA, [NOVO_JS, NOVO_CSS, FAVICON], BASE);
    expect(chamadas).toEqual([
      'entradas',
      `baixar ${NOVO_CSS},${FAVICON}`,
      'gravarPagina',
      'entradas',
      `apagar ${velho}`,
    ]);
    expect(guardadas()).toEqual([NOVO_JS, NOVO_CSS, FAVICON, PAGINA]);
  });

  test('a página citada entre os arquivos não é baixada: quem a grava é a troca', async () => {
    const { copia, chamadas } = copiaDeMentira([]);
    await trocarCopia(copia, PAGINA, [PAGINA, NOVO_JS], BASE);
    expect(chamadas[1]).toBe(`baixar ${NOVO_JS}`);
  });

  test('baixar rejeita: a troca rejeita e nada é gravado nem apagado', async () => {
    const velho = `${BASE}assets/index-velho.js`;
    const { copia, chamadas, guardadas } = copiaDeMentira([PAGINA, velho], { baixar: true });
    await expect(trocarCopia(copia, PAGINA, [NOVO_JS], BASE)).rejects.toThrow('rede caiu');
    expect(chamadas).toEqual(['entradas', `baixar ${NOVO_JS}`]);
    expect(guardadas()).toEqual([PAGINA, velho]);
  });

  test('gravarPagina rejeita: a troca rejeita e nada é apagado', async () => {
    const velho = `${BASE}assets/index-velho.js`;
    const { copia, chamadas, guardadas } = copiaDeMentira([PAGINA, velho], { gravarPagina: true });
    await expect(trocarCopia(copia, PAGINA, [NOVO_JS], BASE)).rejects.toThrow('disco cheio');
    expect(chamadas).toEqual(['entradas', `baixar ${NOVO_JS}`, 'gravarPagina']);
    expect(guardadas()).toContain(velho);
  });

  test('sem hash e fora de assets/ nunca sai: ícone do manifest, manifest, favicon, a página e os arquivos dela', async () => {
    const entradas = [
      PAGINA,
      NOVO_JS,
      `${BASE}manifest.webmanifest`,
      `${BASE}icone-512.png`,
      `${BASE}icone-mascara-512.png`,
      FAVICON,
      `${BASE}fonte.woff2`,
      `${BASE}outro/assets/x.js`,
    ];
    const { copia, chamadas } = copiaDeMentira(entradas);
    await trocarCopia(copia, PAGINA, [NOVO_JS], BASE);
    expect(chamadas.filter((chamada) => chamada.startsWith('apagar'))).toEqual([]);
  });

  test('arquivo com hash de versão antiga sai, todos eles, e só o escopo da base conta', async () => {
    const velhoJs = `${BASE}foco/assets/index-a.js`;
    const velhoCss = `${BASE}foco/assets/index-a.css`;
    const outroEscopo = `${BASE}assets/index-b.js`;
    const base = `${BASE}foco/`;
    const { copia, chamadas } = copiaDeMentira([velhoJs, velhoCss, outroEscopo, `${base}assets/index-novo.js`]);
    await trocarCopia(copia, `${base}index.html`, [`${base}assets/index-novo.js`], base);
    expect(chamadas.filter((chamada) => chamada.startsWith('apagar'))).toEqual([
      `apagar ${velhoJs}`,
      `apagar ${velhoCss}`,
    ]);
  });

  test('as entradas da limpeza vêm da leitura depois de gravar a página', async () => {
    const { copia, chamadas } = copiaDeMentira([]);
    await trocarCopia(copia, PAGINA, [NOVO_JS], BASE);
    expect(chamadas).toEqual(['entradas', `baixar ${NOVO_JS}`, 'gravarPagina', 'entradas']);
  });
});
