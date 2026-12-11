# Foco Web

Site de produtividade ligado ao app Foco (celular). O app fica simples e rápido; o site tem
tudo num lugar só:

| Seção           | O que faz                                                                |
| --------------- | ------------------------------------------------------------------------ |
| Hoje            | O dia em uma tela: tarefas, rotina, hábitos, agenda e o próximo alarme   |
| Tarefas         | Listas, prazo, hora, repetição, estrela e subtarefas (no formato do app) |
| Rotinas         | Rotinas por dia da semana, com hora e ligação com hábitos                |
| Hábitos         | Grade de marcação, sequência, taxa e mapa de calor                       |
| Foco e alarmes  | Timer de foco e alarmes que tocam com o site aberto                      |
| Agenda          | Mês, semana e dia com eventos, tarefas com prazo e rotinas               |
| Metas           | Ano, trimestre, mês e semana, com progresso e revisão semanal            |
| Notas           | Notas de texto e checklist, cores, etiquetas, fixar e arquivar           |
| Diário          | O que foi entregue e otimizado no dia, com histórico                     |
| Visão           | A frase, a direção e as motivações                                       |
| Ponte com o app | Traz e leva os dados do app; backup completo do site                     |

Os dados ficam no navegador de quem usa (IndexedDB). Nada vai para servidor nem para o
repositório. A ponte com o app está em [`docs/PONTE.md`](docs/PONTE.md).

## Rodar

```sh
npm ci
npm run dev        # servidor de desenvolvimento
npm run check      # o portão inteiro: commits, lint, formato, tipos, testes e build
```

## Stack e qualidade

TypeScript estrito com Vite, sem framework, na mesma arquitetura do app Foco: núcleo de lógica
pura com 100% de cobertura e telas que montam o DOM sem HTML em texto. O portão de qualidade
vem do template [eng-software-quality](https://github.com/Dante-138/eng-software-quality):
lint sem exceção, testes de unidade e de navegador, mutação, CSP e revisão antes do merge. As
regras para quem edita estão em [`AGENTS.md`](AGENTS.md).

## Licença

MIT.
