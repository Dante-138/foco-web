// Prova que o git dos testes ignora GIT_DIR e GIT_WORK_TREE herdados (como num gancho
// de pre-push): a pasta do teste é afetada e o repositório-isca não muda.

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ambienteSemGit, gitEm } from '../../tools/ambiente-git.ts';

let isca = '';
let pasta = '';

beforeEach(() => {
  isca = mkdtempSync(join(tmpdir(), 'isca-'));
  pasta = mkdtempSync(join(tmpdir(), 'pasta-'));
  gitEm(isca, 'init', '--quiet');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(isca, { recursive: true, force: true });
  rmSync(pasta, { recursive: true, force: true });
});

test('com GIT_DIR e GIT_WORK_TREE no ambiente, o git age na pasta e a isca não muda', () => {
  const configAntes = readFileSync(join(isca, '.git', 'config'), 'utf8');
  vi.stubEnv('GIT_DIR', join(isca, '.git'));
  vi.stubEnv('GIT_WORK_TREE', isca);

  gitEm(pasta, 'init', '--quiet');
  gitEm(pasta, 'config', 'user.name', 'Pessoa');
  gitEm(pasta, 'config', 'user.email', 'pessoa@exemplo.com');
  gitEm(pasta, 'config', 'commit.gpgsign', 'false');
  gitEm(pasta, 'commit', '--quiet', '--allow-empty', '-m', 'chore: start');

  expect(existsSync(join(pasta, '.git'))).toBe(true);
  expect(gitEm(pasta, 'rev-list', '--count', 'HEAD')).toBe('1');
  expect(readFileSync(join(isca, '.git', 'config'), 'utf8')).toBe(configAntes);
  vi.unstubAllEnvs();
  expect(gitEm(isca, 'rev-list', '--all', '--count')).toBe('0');
});

test('ambienteSemGit tira toda variável GIT_*, em qualquer caixa, e guarda o resto', () => {
  const limpo = ambienteSemGit({
    GIT_DIR: 'a',
    GIT_INDEX_FILE: 'b',
    git_prefix: 'c',
    PATH: 'p',
    OUTRA: 'o',
  });
  expect(limpo).toEqual({ PATH: 'p', OUTRA: 'o' });
});
