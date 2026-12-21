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
  quando a entrada vale. Outros parâmetros do endereço ficam.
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

## v2: sincronia automática pelo Firebase

Decisão de 21/12/2026: a sincronia troca o Google Drive pelo Firebase (login por e-mail e senha,
Firestore). O login Google exigia um plugin nativo no celular, ou seja, APK novo e a chave de
assinatura; o Firebase roda só com `fetch`. A última versão do site com o Drive é o commit
`944fd3d`. Antes da Play Store a decisão volta à mesa.

- Tudo por REST, sem a biblioteca do Firebase. A parte pura (endereços, corpos, leitura das
  respostas, textos de erro, validade da sessão, limite de tamanho) está em
  `src/nucleo/firebase.ts`; `src/servicos/firebase.ts` só faz `fetch`, guarda a sessão e lê o relógio.
- Um documento por arquivo, em `usuarios/<uid>/arquivos/<nome>`:
  - `foco-sync`: dados do app (o app lê e grava só este).
  - `foco-web`: dados só do site (o app nunca lê).
- O texto do arquivo (`paraArquivo`) vai comprimido: UTF-8, depois gzip (`CompressionStream`, da
  plataforma, no serviço), depois base64 padrão. O documento tem `conteudo` (`bytesValue`),
  `codificacao` (`gzip`), `gravadoEm` (ms, como texto) e `origem` (`site`). O texto de
  `paraArquivo` com os dados reais do dono passa de 2,7 MB, três vezes o limite do documento; em
  gzip fica entre 156 KB e 261 KB. Ler faz o caminho inverso (`DecompressionStream` e UTF-8
  estrito). A parte pura (base64 de e para bytes, corpo do pedido, leitura da resposta) está no
  núcleo.
- Limite: o Firestore recusa documento acima de 1 MiB. Se os bytes do gzip (antes do base64)
  passarem de 1 000 000, nada é enviado e a tela diz "Dados grandes demais para sincronizar
  (limite de 1 MB).". Sem `CompressionStream` no navegador, a tela diz "Este navegador não
  consegue comprimir os dados para sincronizar.".
- Documento sem `conteudo` em `bytesValue`, com `codificacao` diferente de `gzip`, com base64
  inválido ou com gzip que não abre é arquivo estragado: a rodada não junta nem grava por cima.
- Pedaços, carimbos, lápides e junção são os do `nucleo/mesclar.js` do app (branch
  `feat/sync-merge`), portados em `src/nucleo/sincronia.ts`, com os mesmos caminhos para os
  dados do app. O site acrescenta o tipo `["entrada", dicionário, chave]` só para o diário e as
  revisões, que ficam em `foco-web` (o app nunca lê).
- Documento de versão mais nova (o `formato` lido do texto): o lado mais velho não junta nem
  grava por cima.
- Sem pré-condição de gravação: quem grava por último fica no documento, e a rodada seguinte de
  cada ponta junta de novo.
- Login: e-mail e senha pelo Identity Toolkit (`accounts:signInWithPassword`). Não há cadastro
  pela tela: o usuário é criado no console do Firebase. A senha não é guardada em lugar nenhum.
- Sessão: `uid`, e-mail, refresh token e o token com a hora em que vence, em `localStorage`
  (chave `foco-web:firebase`), fora dos dados e do backup. O token é renovado quando falta menos
  de 60 s para vencer e, uma vez, quando o Firestore responde 401. Renovação recusada acaba a
  sessão ("A sessão expirou. Entre de novo."). "Sair" apaga a sessão e deixa os dados locais; uma renovação que chega depois do "Sair" é descartada (nada é guardado, a rodada para sem erro na tela). Falha que não é do pedido (armazenamento cheio, erro ao aplicar os dados) mostra "A sincronia falhou por um erro inesperado." (no login: "Não foi possível entrar por um erro inesperado.").
- Configuração: `src/servicos/firebase-config.ts` guarda a chave de API (Web API Key) e o ID do
  projeto, dois valores públicos. Vazios, a sincronia fica desligada, nada vai para a rede e a
  tela diz "Sincronia em preparo: falta a configuração do Firebase.". Os testes de navegador
  montam o site com um projeto de mentira pelas variáveis `VITE_FOCO_FIREBASE_CHAVE` e
  `VITE_FOCO_FIREBASE_PROJETO` (`playwright.config.ts`); o build publicado não as define.
- Regras do banco (coladas pelo dono no console): só o dono lê e grava os próprios documentos.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /usuarios/{uid}/{documento=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

- CSP (`vite.config.ts`): `connect-src` aceita `identitytoolkit.googleapis.com`,
  `securetoken.googleapis.com` e `firestore.googleapis.com`.
- Não confirmado em documentação oficial: o status de documento inexistente no `GET` (tratado como 404) e que o `PATCH` sem máscara troca o documento inteiro. CORS dos três serviços: conferido
  com `curl` em 21/12; falta o teste com conta de verdade. Só o teste com o projeto real fecha.
- Parte do app: ler e gravar `foco-sync` com o mesmo `mesclar`, pelo mesmo contrato. Até lá, o
  site sincroniza entre navegadores e o celular entra pela ponte v1.
