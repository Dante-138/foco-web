# Firebase do Foco: guia para quem cria o projeto

O Foco é um app de organização pessoal com duas pontas: o site (este repositório) e o app Android
([app-foco](https://github.com/Dante-138/app-foco)). As duas guardam os dados no próprio aparelho e
usam o Firebase só para uma coisa: deixar uma cópia sincronizada entre elas. Este guia diz o que
criar no console, o que devolver para o dono do app e o que dá para melhorar.

Estado: protótipo para uso pessoal (uma ou duas contas). O código da sincronia está no branch
`feat/firebase-sync` de cada repositório e ainda não foi mesclado.

## O que o Foco usa do Firebase

- **Authentication**, provedor e-mail e senha. Sem cadastro pela tela: os usuários são criados no
  console.
- **Cloud Firestore**, banco `(default)`, em modo nativo. Dois documentos por usuário.
- Mais nada: sem Functions, Storage, Hosting, Analytics ou App Check.

O site e o app falam com o Firebase por REST (`identitytoolkit.googleapis.com`,
`securetoken.googleapis.com` e `firestore.googleapis.com`), sem a biblioteca do Firebase.

## Passo a passo no console

Os nomes dos menus podem ter mudado, e os passos 3, 4 e 8 foram escritos sem conferir na tela.

1. Criar o projeto em <https://console.firebase.google.com>. O Analytics pode ficar desligado.
2. **Authentication > Sign-in method > Email/Password > Enable > Save.** Só e-mail e senha; o link
   por e-mail (passwordless) fica desligado.
3. **Authentication > Settings > User actions:** se a opção existir no projeto, desmarcar "Enable
   create (sign-up)". A chave de API é pública (veja "Segurança"), e sem isso qualquer pessoa com
   a chave cria uma conta no projeto (sem acesso aos dados dos outros, por causa das regras).
4. **Authentication > Users > Add user:** um usuário para cada pessoa que vai usar, com o e-mail
   dela e uma senha provisória. Depois, no menu da linha do usuário, "Reset password" manda um
   e-mail para a pessoa escolher a própria senha. O Foco não tem tela de trocar senha.
5. **Firestore Database > Create database:** banco com o id `(default)` (o código usa esse nome),
   modo nativo (se o console perguntar a edição, Standard), em **Production mode**. A região não pode ser trocada depois;
   `southamerica-east1` (São Paulo) é a mais próxima.
6. **Firestore Database > Rules:** colar as regras abaixo e publicar.
7. **Project settings > General > Your apps > Web (`</>`):** registrar um app Web (sem Hosting).
   O console mostra o `firebaseConfig`.
8. Opcional: **Project settings > Users and permissions > Add member**, para o dono do app ver o
   console.

## Regras do banco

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

Cada usuário lê e grava só o que está debaixo de `usuarios/<uid dele>`. Todo o resto é negado.

## O que devolver

Só dois valores do `firebaseConfig`:

- `apiKey`
- `projectId`

Eles entram numa constante em cada ponta (`src/servicos/firebase-config.ts` aqui,
`www/js/firebase-config.js` no app). Enquanto estiverem vazios, a sincronia fica desligada.

## Como os dados ficam

```
usuarios/{uid}/arquivos/foco-sync   dados comuns ao app e ao site (tarefas, hábitos, rotinas)
usuarios/{uid}/arquivos/foco-web    o que só o site tem (notas, eventos, diário, metas)
```

Campos de cada documento:

| Campo         | Tipo    | Conteúdo                                                   |
| ------------- | ------- | ---------------------------------------------------------- |
| `conteudo`    | bytes   | o arquivo de sincronia (JSON em UTF-8) comprimido com gzip |
| `codificacao` | string  | `gzip`                                                     |
| `gravadoEm`   | integer | hora da gravação, em milissegundos                         |
| `origem`      | string  | `site` ou `app`                                            |

Cada ponta lê o documento inteiro, junta com os dados locais (cada pedaço tem um carimbo de hora
e vence o mais novo) e grava o documento inteiro de volta, com `PATCH` e sem pré-condição. Não há
consulta, índice nem escuta em tempo real.

Quando roda: no site, ao abrir, a cada 5 minutos, 15 segundos depois de uma mudança e ao voltar
para a aba; no app, ao abrir, ao voltar para o app e 5 segundos depois de uma mudança.

## Tamanho e cota

- Um documento do Firestore aceita até 1 MiB. O arquivo de sincronia de um uso real (dois anos e
  meio de hábitos, 17 mil pedaços) tem 2,8 MB sem comprimir e entre 156 KB e 261 KB em gzip. Por
  isso o conteúdo vai comprimido. Acima de 1 MB comprimido o Foco não envia e avisa na tela.
- Leituras e gravações: cada rodada do site lê dois documentos e grava até dois; a do app lê um e
  grava até um. Com o site aberto o dia inteiro isso fica na casa das centenas de operações por
  dia (estimativa, não medido), longe da cota gratuita de 50 mil leituras e 20 mil gravações.
- Tráfego: cada leitura baixa o documento inteiro. É o ponto mais fraco do desenho de hoje.

## O que dá para melhorar

Sugestões são bem-vindas, de preferência como issue neste repositório. O que mexe no formato
precisa mudar no site e no app ao mesmo tempo.

- Ler só `gravadoEm` (máscara de campo) antes de baixar o conteúdo, para não trafegar o arquivo
  quando nada mudou.
- Pré-condição de gravação (`currentDocument.updateTime`), para duas pontas gravando ao mesmo
  tempo não se atropelarem. Hoje quem grava por último fica, e a rodada seguinte junta de novo.
- Um documento por item no lugar de um arquivo só, com consulta pelo que mudou desde a última
  rodada. É um redesenho da sincronia.
- Listas e notas compartilhadas entre duas contas. Ainda não existe: muda as regras e o formato.
- Livres para ajustar sem mexer no código: alertas de orçamento, backup do banco e os modelos de
  e-mail do Authentication.

## Segurança

- `apiKey` e `projectId` não são segredo e ficam no código público. O que protege os dados são as
  regras do banco e o login.
- Quem é dono ou editor do projeto no Firebase consegue ver os documentos pelo console (o
  conteúdo está comprimido, não cifrado).
- A senha de cada usuário só é digitada na tela de login do site e do app. Não vai para o
  armazenamento local nem para o repositório.
- App Check não é usado. Não ative a obrigatoriedade dele no Firestore nem no Authentication: os
  pedidos do Foco não levam o token do App Check e seriam recusados.
