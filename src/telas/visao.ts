// Tela Visão: leitura bonita (frase em destaque, direção e seções em cartões) e o modo de
// edição de frase, direção, seções e itens. O conteúdo vem só dos dados do usuário.

import './visao.css';
import {
  adicionarItem,
  adicionarSecao,
  definirDirecao,
  definirFrase,
  editarItem,
  moverItem,
  moverSecao,
  removerItem,
  removerSecao,
  renomearSecao,
  visaoVazia,
} from '../nucleo/visao.ts';
import type { EstadoWeb, SecaoVisao, Visao } from '../nucleo/web.ts';
import { loja } from '../dados/loja.ts';
import { botao, botaoIcone, cabecalhoTela, campo, cartao, entrada, vazio } from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import type { Contexto, MontarTela } from './tipos.ts';

function secaoLeitura(secao: SecaoVisao): HTMLElement {
  return h(
    'section',
    { class: 'cartao visao-secao' },
    h('h2', { class: 'cartao-titulo' }, secao.titulo),
    secao.itens.length === 0
      ? h('p', { class: 'secundario' }, 'Sem itens.')
      : h('ul', { class: 'visao-itens' }, ...secao.itens.map((item) => h('li', {}, item))),
  );
}

function leitura(visao: Visao): HTMLElement {
  return h(
    'div',
    { class: 'visao-leitura' },
    visao.frase === '' ? null : h('blockquote', { class: 'visao-frase' }, visao.frase),
    visao.direcao === '' ? null : h('p', { class: 'visao-direcao' }, visao.direcao),
    visao.secoes.length === 0 ? null : h('div', { class: 'visao-grade' }, ...visao.secoes.map(secaoLeitura)),
  );
}

// Campo de texto que grava ao sair do campo (evento change), sem redesenhar a tela.
function campoTexto(valor: string, aoGravar: (texto: string) => void, rotulo: string): HTMLInputElement {
  const el = entrada(valor, { placeholder: rotulo });
  el.setAttribute('aria-label', rotulo);
  el.addEventListener('change', () => {
    aoGravar(el.value);
  });
  return el;
}

function botaoSimbolo(simbolo: string, titulo: string, aoClicar: () => void): HTMLButtonElement {
  return h(
    'button',
    {
      class: 'botao-icone visao-simbolo',
      attrs: { type: 'button', title: titulo, 'aria-label': titulo },
      on: { click: aoClicar },
    },
    simbolo,
  );
}

class TelaVisao {
  private readonly raiz: HTMLElement;
  private readonly ctx: Contexto;
  private editando = false;
  private foco: string | null = null; // data-foco do campo que deve receber o foco ao redesenhar

  constructor(raiz: HTMLElement, ctx: Contexto) {
    this.raiz = raiz;
    this.ctx = ctx;
  }

  // Muda a loja e redesenha a edição (usado pelos botões de estrutura, nunca pelos campos).
  private acao(mudar: () => void): () => void {
    return () => {
      mudar();
      this.desenhar();
    };
  }

  private alternar(editar: boolean): void {
    this.editando = editar;
    this.desenhar();
  }

  private linhaItem(secao: SecaoVisao, indice: number, texto: string): HTMLElement {
    const mudar = (f: (e: EstadoWeb) => EstadoWeb): (() => void) =>
      this.acao(() => {
        loja.mudarWeb(f);
      });
    return h(
      'li',
      { class: 'visao-edita-item' },
      campoTexto(
        texto,
        (novo) => {
          const apagado = novo.trim() === '';
          loja.mudarWeb((e) => editarItem(e, secao.id, indice, novo));
          if (apagado) this.desenhar();
        },
        'Item',
      ),
      botaoSimbolo(
        '↑',
        'Mover item para cima',
        mudar((e) => moverItem(e, secao.id, indice, -1)),
      ),
      botaoSimbolo(
        '↓',
        'Mover item para baixo',
        mudar((e) => moverItem(e, secao.id, indice, 1)),
      ),
      botaoIcone(
        'lixo',
        'Remover item',
        mudar((e) => removerItem(e, secao.id, indice)),
      ),
    );
  }

  private novoItem(secao: SecaoVisao): HTMLElement {
    const campoNovo = entrada('', { placeholder: 'Novo item' });
    campoNovo.setAttribute('aria-label', 'Novo item');
    campoNovo.dataset['foco'] = `item-${secao.id}`;
    const adicionar = (): void => {
      if (campoNovo.value.trim() === '') return;
      loja.mudarWeb((e) => adicionarItem(e, secao.id, campoNovo.value));
      this.foco = `item-${secao.id}`;
      this.desenhar();
    };
    campoNovo.addEventListener('keydown', (evento) => {
      if (evento.key !== 'Enter') return;
      evento.preventDefault();
      adicionar();
    });
    return h('div', { class: 'visao-novo' }, campoNovo, botao('Adicionar item', adicionar));
  }

  private secaoEdicao(secao: SecaoVisao): HTMLElement {
    const mudar = (f: (e: EstadoWeb) => EstadoWeb): (() => void) =>
      this.acao(() => {
        loja.mudarWeb(f);
      });
    return h(
      'section',
      { class: 'cartao visao-edita-secao' },
      h(
        'div',
        { class: 'visao-edita-topo' },
        campoTexto(
          secao.titulo,
          (novo) => {
            loja.mudarWeb((e) => renomearSecao(e, secao.id, novo));
          },
          'Título da seção',
        ),
        botaoSimbolo(
          '↑',
          'Mover seção para cima',
          mudar((e) => moverSecao(e, secao.id, -1)),
        ),
        botaoSimbolo(
          '↓',
          'Mover seção para baixo',
          mudar((e) => moverSecao(e, secao.id, 1)),
        ),
        botaoIcone(
          'lixo',
          'Remover seção',
          mudar((e) => removerSecao(e, secao.id)),
        ),
      ),
      h('ul', { class: 'lista' }, ...secao.itens.map((texto, i) => this.linhaItem(secao, i, texto))),
      this.novoItem(secao),
    );
  }

  private novaSecao(): HTMLElement {
    const titulo = entrada('', { placeholder: 'Título da nova seção' });
    titulo.setAttribute('aria-label', 'Título da nova seção');
    titulo.dataset['foco'] = 'secao';
    const adicionar = (): void => {
      if (titulo.value.trim() === '') return;
      loja.mudarWeb((e) => adicionarSecao(e, this.ctx.gerarId(), titulo.value));
      this.foco = 'secao';
      this.desenhar();
    };
    titulo.addEventListener('keydown', (evento) => {
      if (evento.key !== 'Enter') return;
      evento.preventDefault();
      adicionar();
    });
    return cartao('Nova seção', h('div', { class: 'visao-novo' }, titulo, botao('Adicionar seção', adicionar)));
  }

  private edicao(visao: Visao): HTMLElement {
    const frase = h('textarea', {
      class: 'entrada',
      attrs: { rows: 2, placeholder: 'Uma frase que resume o que você quer' },
    });
    frase.value = visao.frase;
    frase.addEventListener('change', () => {
      loja.mudarWeb((e) => definirFrase(e, frase.value));
    });
    const direcao = h('textarea', { class: 'entrada', attrs: { rows: 4, placeholder: 'Para onde você está indo' } });
    direcao.value = visao.direcao;
    direcao.addEventListener('change', () => {
      loja.mudarWeb((e) => definirDirecao(e, direcao.value));
    });
    return h(
      'div',
      { class: 'visao-edicao' },
      cartao(null, campo('Frase', frase), campo('Direção', direcao)),
      ...visao.secoes.map((s) => this.secaoEdicao(s)),
      this.novaSecao(),
    );
  }

  private desenhar(): void {
    const visao = loja.web().visao;
    const vazia = visaoVazia(visao);
    const acao = this.editando
      ? botao(
          'Concluir edição',
          () => {
            this.alternar(false);
          },
          { variante: 'primario' },
        )
      : botao(
          'Editar',
          () => {
            this.alternar(true);
          },
          { variante: vazia ? 'secundario' : 'primario' },
        );
    let corpo: HTMLElement;
    if (this.editando) corpo = this.edicao(visao);
    else if (vazia) {
      corpo = vazio(
        'Sua visão ainda está em branco. Escreva a frase, a direção e as seções, ou importe do app pela Ponte.',
        h(
          'div',
          { class: 'linha-acoes visao-vazio-acoes' },
          botao(
            'Escrever minha visão',
            () => {
              this.alternar(true);
            },
            { variante: 'primario' },
          ),
          botao('Ponte com o app', () => {
            this.ctx.navegar('ponte');
          }),
        ),
      );
    } else corpo = leitura(visao);
    trocar(this.raiz, cabecalhoTela('Visão', 'Quem você quer ser e para onde está indo.', acao), corpo);
    if (this.foco !== null) {
      this.raiz.querySelector<HTMLElement>(`[data-foco="${CSS.escape(this.foco)}"]`)?.focus();
      this.foco = null;
    }
  }

  montar(): () => void {
    this.desenhar();
    // Em leitura a tela acompanha a loja (importação pela ponte); na edição os campos gravam
    // direto e o formulário não é redesenhado.
    return loja.assinar(() => {
      if (!this.editando) this.desenhar();
    });
  }
}

export const montar: MontarTela = (raiz, ctx) => new TelaVisao(raiz, ctx).montar();
