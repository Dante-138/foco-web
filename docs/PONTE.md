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

## v2: sincronia automática pelo Drive

Decisão de 16/11/2026: arquivos na pasta oculta do app no Google Drive da pessoa
(`appDataFolder`, escopo `https://www.googleapis.com/auth/drive.appdata`).

- `foco-sync.json`: dados do app. `foco-web.json`: dados só do site. Mesmo formato nos dois:
  `{ "formato": "foco-sync", "versao": 1, "pedacos": { <caminho>: <texto JSON> }, "carimbos": { <caminho>: ms } }`.
- Pedaços, carimbos, lápides e junção são os do `nucleo/mesclar.js` do app (branch
  `feat/sync-merge`), portados em `src/nucleo/sincronia.ts`, com os mesmos caminhos para os
  dados do app. O site acrescenta o tipo `["entrada", dicionário, chave]` só para o diário e as
  revisões, que ficam em `foco-web.json` (o app nunca lê).
- Arquivo com `versao` maior que a conhecida: o lado mais velho não junta nem grava por cima.
- Login: OAuth do Google pelo redirecionamento da própria página (fluxo de token), cliente Web
  do projeto do dono, com origem `https://dante-138.github.io` e endereço de volta
  `https://dante-138.github.io/foco-web/`. O ID do cliente fica em `src/servicos/google.ts`;
  a chave secreta nunca entra no repositório.
- Parte do app: ler e gravar `foco-sync.json` com o mesmo `mesclar` (cliente OAuth Android do
  mesmo projeto). Até lá, o site sincroniza entre navegadores e o celular entra pela ponte v1.
