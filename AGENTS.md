# Regras para quem edita este repositório

Vale para agentes de IA e para pessoas. O portão de qualidade vem do template
[eng-software-quality](https://github.com/Dante-138/eng-software-quality): os guias de lá
explicam o porquê de cada regra.

## O que é o Foco Web

Site de produtividade ligado ao app Foco (celular). O app é simples e rápido; o site tem tudo:
tarefas, hábitos, rotinas, foco e alarmes, agenda, metas, notas, diário e visão. Os dois
conversam pela ponte (ver `docs/PONTE.md`).

## Estrutura

| Pasta            | O que tem                                                                          |
| ---------------- | ---------------------------------------------------------------------------------- |
| `src/nucleo/`    | Lógica pura: tipos e funções sem DOM, sem armazenamento, sem relógio. 100% testada |
| `src/dados/`     | `armazem.ts` (IndexedDB) e `loja.ts` (estado em memória, assinatura, gravação)     |
| `src/ui/`        | `dom.ts` (`h()`, `trocar()`, `icone()`) e `componentes.ts` (peças de interface)    |
| `src/telas/`     | Uma tela por seção: `montar(raiz, ctx)` devolve a limpeza (ver `tipos.ts`)         |
| `src/servicos/`  | O que roda com o site aberto, fora das telas (alarmes)                             |
| `tests/unidade/` | Vitest, um arquivo por módulo do núcleo                                            |

Dois estados, ambos na loja:

- `loja.app()`: formato do app Foco v11 (`src/nucleo/app-foco.ts`): rotinas, hábitos,
  registros, listas e tarefas. Vai e volta para o celular pela ponte.
- `loja.web()`: o que só o site tem (`src/nucleo/web.ts`): notas, eventos, diário, metas,
  revisões, alarmes, sessões de foco e visão.

Toda mudança é uma função pura do núcleo que recebe o estado e devolve um estado novo (nunca
muta o que recebeu): `loja.mudarApp((e) => concluirTarefa(e, id, ctx.agora()))`.

## Regras de código (o lint e o tsc reprovam o resto)

- TypeScript estrito. Sem `any`, sem `!`, sem `as` para esconder `undefined`.
- Sem `innerHTML` e afins: DOM só com `h()` e `textContent`.
- Núcleo puro: nada de `window`, `document`, `Date.now()`, `new Date()` sem argumentos,
  `localStorage`, `setTimeout`. Hoje e agora chegam por parâmetro (`ctx.hoje()`, `ctx.agora()`).
- Função com até 60 linhas, complexidade até 15, até 4 parâmetros (passe um objeto), até 3
  níveis de bloco.
- Interface em português, rótulos em caixa de frase, sem emoji. Visual só com os tokens e as
  classes de `src/estilo.css` e as peças de `src/ui/componentes.ts`. CSS próprio de uma tela
  fica em `src/telas/<tela>.css`, importado pela tela, usando só `var(--...)` do tema.
- Ao mudar a loja, a tela redesenha as listas, não o formulário que tem foco.
- Nenhuma dependência nova sem decisão do dono.
- Formato do app (v11): ao criar ou mudar tarefa, hábito ou rotina, preencha todos os campos do
  tipo em `app-foco.ts`. A referência do comportamento é o próprio app, em
  `C:/dev/foco` (só leitura): `git -C C:/dev/foco show origin/main:www/js/nucleo/<arquivo>.js`.

## Testes

- Cada módulo do núcleo tem `tests/unidade/<modulo>.test.ts` com 100% de cobertura em linhas,
  ramos, funções e instruções, e asserções que conferem o resultado (o Stryker muta o núcleo e
  a meta é 100%).
- Rodar só o seu módulo enquanto outros estão em andamento:
  `npx vitest run tests/unidade/<modulo>.test.ts --coverage --coverage.include=src/nucleo/<modulo>.ts`

## Antes de entregar

```sh
npx prettier --write <seus arquivos>
npx eslint <seus arquivos> --max-warnings 0
npx tsc -p tsconfig.json && npx tsc -p tsconfig.nucleo.json
```

Sem commit nem push: quem integra faz. Relatório final em até 15 linhas: o que mudou, os
comandos rodados com o resultado e o que ficou em aberto.
