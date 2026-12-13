# Ponte entre o app Foco e o Foco Web

Contrato entre os dois repositórios: `app-foco` (celular) e `foco-web` (este site). Mudança
de formato de qualquer lado entra aqui antes do merge.

## Quem guarda o quê

| Dado                                                    | Dono       | Formato                                   |
| ------------------------------------------------------- | ---------- | ----------------------------------------- |
| Rotinas, hábitos, registros, notas de hábito, pausas,   | app e site | estado do app, versão 12 (`esquema.js` do |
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
- Ao subir o formato do app, o PR do site entra primeiro e o do app depois, no mesmo dia: o site
  passa a aceitar a versão antiga e a nova. Nesse intervalo, a cópia que o site gera sai na
  versão nova e um app ainda na antiga a recusa como versão mais nova. Nada se perde, e isso se
  resolve quando o app atualiza.

## Alarmes com grupos (versão 12)

O estado do app ganha duas coleções: `gruposDeAlarme` (`id`, `nome`, `ligado`) e `alarmes` (`id`,
`grupoId`, `rotulo`, `hora`, `dias`, `data`, `ligado`). Um alarme toca em `hora` nos `dias` da
semana (0 a 6, 0 é domingo, como `Date.getDay`); com `dias` vazio é "uma vez" e toca só em `data`.
Ele só toca quando está ligado, o grupo dele (se tiver) está ligado e, sendo "uma vez", a data e a
hora ainda não passaram. Ligar ou desligar o grupo não muda o `ligado` dos alarmes. O site guarda,
junta (cada grupo e cada alarme é um pedaço, como cada tarefa) e devolve; ainda não mostra nem
edita.

Os alarmes do site (`web.alarmes`, tela "Foco e alarmes") continuam à parte: não se misturam com
estes.

## Listas reservadas

Ideia e problema são tarefas de duas listas do estado do app (versão 11, sem mudar a versão):

| Lista     | Id fixo     | Nome ao criar | Tarefa                               | Encerrar                     |
| --------- | ----------- | ------------- | ------------------------------------ | ---------------------------- |
| Ideias    | `ideias`    | Ideias        | título: a ideia; notas: o detalhe    | "Arquivar" conclui a tarefa  |
| Problemas | `problemas` | Problemas     | título: o problema; notas: a solução | "Resolvido" conclui a tarefa |

Regras:

- Quem precisar primeiro cria a lista, com o id fixo, para as duas pontas chegarem na mesma lista
  mesmo criando cada uma do seu lado. Uma ponta que não conhece o assunto mostra as duas como
  listas comuns, sem quebrar.
- O usuário pode renomear a lista: o que vale é o id. Se ele a apagar, a próxima captura cria de
  novo.
- Texto longo: o título é a primeira linha, até 200 caracteres, cortado em fim de palavra. Se
  algo ficou de fora do título, o texto inteiro vai para as notas (até 2000 caracteres). Vale em
  todo lugar que cria tarefa de texto digitado: captura, tela Hoje, paleta e tela Tarefas.

Conferido no app (`esquema.js` e `mesclar.js`), nas duas pontas:

1. O id de lista aceita um texto fixo: vale qualquer texto de 1 a 64 caracteres.
2. O saneamento não descarta nem troca esse id (só repetido ou vazio é descartado).
3. A junção de duas cópias que criaram `ideias` cada uma do seu lado dá uma lista só, com as
   tarefas das duas: a lista é um pedaço por id e cada tarefa é outro pedaço, por id.

## Entrada de fora

O site instalado aparece na folha de compartilhar do sistema (`share_target` do manifesto) e tem
atalhos no ícone (`shortcuts`). Os dois abrem o site por um endereço com estes parâmetros, e o
app usa os mesmos nomes:

| Parâmetro | O que é                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------- |
| `nova`    | `tarefa`, `ideia` ou `problema`: só leva o foco à barra de captura (ela já tem os três botões) |
| `titulo`  | título do que foi compartilhado                                                                |
| `texto`   | texto do que foi compartilhado                                                                 |
| `url`     | endereço do que foi compartilhado                                                              |

No site (`src/nucleo/entrada.ts`):

- Os três textos viram uma linha só no campo da barra de captura da tela Hoje, com o foco nele:
  título, texto e endereço, sem repetir o que já está dito. Acima do limite das notas (2000
  caracteres), o texto é cortado em fim de palavra, termina em `…` e um aviso diz que ficou só o
  começo.
- Nada é gravado até a pessoa escolher Ideia, Tarefa ou Problema (ou Enter, que grava como ideia).
- Os parâmetros saem do endereço na carga da página, valendo ou não, e a tela que abre é a Hoje
  quando a entrada vale. Outros parâmetros do endereço ficam. A volta do login do Google tem
  prioridade: a entrada que vier junto é descartada.
- Atalhos do ícone: Capturar (`./?nova=ideia`), Tarefas (`./#tarefas`), Hábitos (`./#habitos`)
  e Notas (`./#notas`).
- Com o site instalado, o texto compartilhado não sai do aparelho: o service worker pede a página
  ao servidor sem a busca do endereço, e a página só manda a origem como referência. Antes de o
  service worker assumir (primeira visita numa aba), um endereço digitado com `?texto=` chega ao
  servidor como qualquer endereço.

## v1: backup em texto (funciona hoje)

- **App para o site:** no app, Ajustes > Dados > Copiar dados; no site, "Ponte com o app" > Trazer
  do app > colar > Trazer. Troca os dados do app no site (com Desfazer).
- **Site para o app:** no site, "Levar para o app" > Copiar para o app (ou Baixar arquivo); no
  app, Ajustes > Dados > Colar para restaurar.
- **Backup completo do site:** arquivo `foco-web-backup` com `app` e `web`, cada parte
  opcional. Importar troca só as partes presentes. O arquivo escolhido passa de 20 MiB: o site
  recusa sem ler e diz o motivo.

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
  O `state` é aleatório por tentativa, guardado na sessão do navegador e conferido na volta (vale
  uma vez); o login pede só `drive.appdata`.
- Parte do app: ler e gravar `foco-sync.json` com o mesmo `mesclar` (cliente OAuth Android do
  mesmo projeto). Até lá, o site sincroniza entre navegadores e o celular entra pela ponte v1.
