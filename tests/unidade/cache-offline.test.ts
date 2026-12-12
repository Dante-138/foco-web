import { describe, expect, test } from 'vitest';
import { arquivosDaPagina, entradasObsoletas, usaCopiaPrimeiro } from '../../src/nucleo/cache-offline.ts';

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
