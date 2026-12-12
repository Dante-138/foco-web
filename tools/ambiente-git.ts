// Ambiente e comando git para testes e ferramentas que usam uma pasta temporária.
// Dentro de um gancho (pre-push, por exemplo) o git exporta GIT_DIR, GIT_WORK_TREE,
// GIT_INDEX_FILE e outras GIT_*: um processo filho que as herda age no repositório
// real e não na pasta pedida. Aqui todo git roda sem nenhuma variável GIT_*.

import { execFileSync } from 'node:child_process';

export function ambienteSemGit(base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const limpo: NodeJS.ProcessEnv = {};
  for (const [nome, valor] of Object.entries(base)) {
    if (!nome.toUpperCase().startsWith('GIT_')) limpo[nome] = valor;
  }
  return limpo;
}

export function gitEm(pasta: string, ...argumentos: string[]): string {
  return execFileSync('git', argumentos, {
    cwd: pasta,
    encoding: 'utf8',
    env: ambienteSemGit(),
  }).trim();
}
