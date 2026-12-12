// O portão de commits pela linha de comando, num repositório git de verdade:
// prova que o autor de cada commit vem do git log, commit por commit.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { ambienteSemGit, gitEm } from '../../tools/ambiente-git.ts';

const SCRIPT = resolve('tools/verificar-commits.ts');
const ROBO = 'dependabot[bot] <49699333+dependabot[bot]@users.noreply.github.com>';
const ASSINATURA = 'Signed-off-by: dependabot[bot] <support@github.com>';
const MENSAGEM = `build: bump the npm group with 2 updates\n\nBumps eslint.\n\n${ASSINATURA}`;

let pasta = '';

function git(...argumentos: string[]): string {
  return gitEm(pasta, ...argumentos);
}

function commit(mensagem: string, autor?: string): string {
  git('commit', '--quiet', '--allow-empty', '-m', mensagem, ...(autor ? [`--author=${autor}`] : []));
  return git('rev-parse', 'HEAD');
}

function rodar(base: string): { status: number | null; saida: string } {
  const r = spawnSync(process.execPath, [SCRIPT, base], {
    cwd: pasta,
    encoding: 'utf8',
    env: { ...ambienteSemGit(), ARQUIVO_TERMOS_PROIBIDOS: join(pasta, 'nao-existe.txt') },
  });
  return { status: r.status, saida: r.stdout + r.stderr };
}

beforeAll(() => {
  pasta = mkdtempSync(join(tmpdir(), 'portao-'));
  git('init', '--quiet');
  git('config', 'user.name', 'Pessoa');
  git('config', 'user.email', 'pessoa@exemplo.com');
  git('config', 'commit.gpgsign', 'false');
  commit('chore: start');
});

afterAll(() => {
  rmSync(pasta, { recursive: true, force: true });
});

test('commit do robô com a assinatura dele passa', () => {
  const base = git('rev-parse', 'HEAD');
  commit(MENSAGEM, ROBO);
  expect(rodar(base).status).toBe(0);
});

test('a mesma mensagem com autor pessoa reprova', () => {
  const base = git('rev-parse', 'HEAD');
  commit(MENSAGEM);
  const resultado = rodar(base);
  expect(resultado.status).toBe(1);
  expect(resultado.saida).toContain('coautoria');
});
