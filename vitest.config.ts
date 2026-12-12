import { defineConfig } from 'vitest/config';

// Testes de unidade. O núcleo precisa de 100% de cobertura em linhas, ramos,
// funções e instruções: abaixo disso o "npm test" reprova.
export default defineConfig({
  test: {
    include: ['tests/unidade/**/*.test.ts'],
    // Os testes do verificar-commits criam repositórios git de verdade: no Windows, com o PC
    // ocupado (build e outros testes ao mesmo tempo), passam dos 5 s padrão. O limite maior não
    // muda nenhuma asserção.
    testTimeout: 20_000,
    hookTimeout: 20_000,
    coverage: {
      provider: 'v8',
      include: ['src/nucleo/**'],
      reporter: ['text', 'html'],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
});
