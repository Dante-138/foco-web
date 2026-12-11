# Ponte entre o app Foco e o Foco Web

Contrato entre os dois repositórios: `app-foco` (celular) e `foco-web` (este site). Mudança
de formato de qualquer lado entra aqui antes do merge.

## Quem guarda o quê

| Dado                                                    | Dono       | Formato                                   |
| ------------------------------------------------------- | ---------- | ----------------------------------------- |
| Rotinas, hábitos, registros, notas de hábito, pausas,   | app e site | estado do app, versão 11 (`esquema.js` do |
| listas e tarefas                                        |            | app; `src/nucleo/app-foco.ts` aqui)       |
| Notas, eventos, diário, metas, revisões, alarmes, foco, | só o site  | `src/nucleo/web.ts`, versão 1             |
| visão                                                   |            |                                           |

Regras:

- O site guarda o estado do app inteiro, inclusive os campos que não usa (`extras`), e devolve
  tudo ao app sem perder nada.
- O app passa todo backup que recebe pelo `sanear()`, então o site não consegue quebrar o app.
- O app nunca lê nem escreve os dados que são só do site.
- Versão do app maior que a do site: o site recusa o backup ("versão mais nova") até ser
  atualizado. Ao subir o formato do app, atualizar `VERSAO_APP` e os tipos aqui.

## v1: backup em texto (funciona hoje)

- **App para o site:** no app, Ajustes > Backup > Copiar; no site, "Ponte com o app" > Trazer
  do app > colar > Trazer. Troca os dados do app no site (com Desfazer).
- **Site para o app:** no site, "Levar para o app" > Copiar para o app (ou Baixar arquivo); no
  app, Ajustes > Restaurar > colar.
- **Backup completo do site:** arquivo `foco-web-backup` com `app` e `web`, cada parte
  opcional. Importar troca só as partes presentes.

Cuidado da v1: é cópia inteira, sem junção. Use um lado de cada vez entre uma transferência e
outra.

## v2: sincronia automática (em preparo)

Decisão de 16/11/2026: arquivo na pasta oculta do app no Google Drive da pessoa
(`appDataFolder`, escopo `https://www.googleapis.com/auth/drive.appdata`).

- Arquivo comum: `foco-sync.json` =
  `{ "formato": "foco-sync", "versao": 1, "app": <estado v11>, "carimbos": { <caminho>: ms } }`.
- Junção pedaço a pedaço com carimbo e lápide, o algoritmo de `nucleo/mesclar.js` do app
  (branch `feat/sync-merge`). O site porta o mesmo algoritmo para TypeScript.
- Arquivo só do site: `foco-web.json` (dados de `web.ts`), na mesma pasta.
- OAuth: projeto do dono no Google Cloud com dois clientes, Web (origem
  `https://dante-138.github.io`) e Android. Nenhum segredo vai para o repositório.
- A CSP do site passa a liberar só `https://www.googleapis.com` e
  `https://accounts.google.com` em `connect-src` e `script-src` quando a v2 entrar.
