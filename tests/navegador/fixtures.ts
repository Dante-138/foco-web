// Fixture compartilhada pelos testes de navegador: o "sanitizer" da web.
//
// Todo teste falha no fim se a página registrou erro de console, exceção não
// tratada, promessa rejeitada sem catch, violação de CSP ou requisição que
// falhou. Erro que só aparece no console não passa despercebido.
//
// Um arquivo de teste que simula respostas de erro de um serviço (400, 401, 404) declara os
// endereços dele em `errosHttpEsperados` (test.use): só a resposta com status de erro desses
// endereços deixa de contar. Todo o resto continua reprovando o teste.

import { test as base, expect } from '@playwright/test';

export const test = base.extend<{ errosDaPagina: string[]; errosHttpEsperados: RegExp[] }>({
  errosHttpEsperados: [[], { option: true }],
  errosDaPagina: [
    async ({ page, errosHttpEsperados }, usar) => {
      const esperado = (url: string): boolean => errosHttpEsperados.some((padrao) => padrao.test(url));
      const erros: string[] = [];
      page.on('pageerror', (erro) => erros.push(`exceção: ${erro.message}`));
      page.on('console', (mensagem) => {
        if (mensagem.type() === 'error' || mensagem.type() === 'warning') {
          const recurso = mensagem.text().startsWith('Failed to load resource') && esperado(mensagem.location().url);
          if (recurso) return;
          erros.push(`console.${mensagem.type()}: ${mensagem.text()}`);
        }
      });
      page.on('requestfailed', (pedido) => erros.push(`requisição falhou: ${pedido.url()}`));
      page.on('response', (resposta) => {
        if (resposta.status() >= 400 && !esperado(resposta.url())) {
          erros.push(`HTTP ${resposta.status()}: ${resposta.url()}`);
        }
      });

      await usar(erros);

      expect(erros, 'a página registrou erros durante o teste').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
