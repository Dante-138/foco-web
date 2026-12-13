import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { CAMPOS_DE_ENTRADA, lerEntrada, separarEntrada } from '../../src/nucleo/entrada.ts';

// O manifesto é o contrato do site instalado com o sistema: o que a folha de compartilhar e o
// menu do ícone abrem tem que ser um endereço que o site sabe ler (src/nucleo/entrada.ts).

interface Atalho {
  name: string;
  url: string;
  icons: { src: string }[];
}
interface Manifesto {
  share_target: { action: string; method: string; params: Record<string, string> };
  shortcuts: Atalho[];
}

const ARQUIVO = new URL('../../public/manifest.webmanifest', import.meta.url);
const manifesto = JSON.parse(readFileSync(ARQUIVO, 'utf8')) as Manifesto;

describe('share_target', () => {
  test('abre a página inicial por GET', () => {
    expect(manifesto.share_target.action).toBe('./');
    expect(manifesto.share_target.method).toBe('GET');
  });

  test('título, texto e endereço vão para os campos de entrada do site', () => {
    expect(manifesto.share_target.params).toEqual({ title: 'titulo', text: 'texto', url: 'url' });
    for (const campo of Object.values(manifesto.share_target.params)) {
      expect(CAMPOS_DE_ENTRADA as readonly string[]).toContain(campo);
    }
  });

  test('o que o sistema compartilha vira texto da captura', () => {
    const { params } = manifesto.share_target;
    const busca = new URLSearchParams({
      [params['title'] ?? '']: 'Artigo',
      [params['text'] ?? '']: 'resumo',
      [params['url'] ?? '']: 'https://exemplo.test/a',
    });
    const { bruto } = separarEntrada([...busca]);
    expect(lerEntrada(bruto)).toEqual({ texto: 'Artigo resumo https://exemplo.test/a', cortado: false });
  });
});

describe('shortcuts', () => {
  test('quatro atalhos, nesta ordem', () => {
    expect(manifesto.shortcuts.map((a) => [a.name, a.url])).toEqual([
      ['Capturar', './?nova=ideia'],
      ['Tarefas', './#tarefas'],
      ['Hábitos', './#habitos'],
      ['Notas', './#notas'],
    ]);
  });

  test('todo endereço começa por ./ e todo atalho usa o ícone de 192 px, que existe', () => {
    for (const atalho of manifesto.shortcuts) {
      expect(atalho.url.startsWith('./')).toBe(true);
      expect(atalho.icons.map((i) => i.src)).toEqual(['icone-192.png']);
    }
    expect(existsSync(new URL('../../public/icone-192.png', import.meta.url))).toBe(true);
  });

  test('o endereço com busca é uma entrada que o site lê', () => {
    const comBusca = manifesto.shortcuts.filter((a) => a.url.includes('?'));
    expect(comBusca.length).toBeGreaterThan(0);
    for (const atalho of comBusca) {
      const busca = atalho.url.slice(atalho.url.indexOf('?')).split('#')[0] ?? '';
      const { bruto, resto } = separarEntrada([...new URLSearchParams(busca)]);
      expect(lerEntrada(bruto)).not.toBeNull();
      expect(resto).toBe('');
    }
  });
});
