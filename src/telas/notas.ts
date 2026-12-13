// Tela Notas: o substituto do Google Keep. Compositor no topo, filtro por etiqueta, busca,
// mural com Fixadas e Outras, checklist marcável no cartão e folha de edição completa.
// A regra de negócio fica em src/nucleo/notas.ts; aqui só se monta e se liga a interface.

import './notas.css';
import { loja } from '../dados/loja.ts';
import {
  adicionarEtiqueta,
  adicionarItem,
  alternarChecklist,
  arquivar,
  criarNota,
  definirCor,
  editarItem,
  editarNota,
  excluirItem,
  excluirNota,
  fixar,
  listarEtiquetas,
  marcarItem,
  montarSecoes,
  notaVazia,
  removerEtiqueta,
  restaurarNota,
} from '../nucleo/notas.ts';
import { CORES_NOTA, type CorNota, type Nota } from '../nucleo/web.ts';
import {
  abrirFolha,
  areaTexto,
  aviso,
  botao,
  botaoIcone,
  cabecalhoTela,
  entrada,
  marcador,
  segmentos,
  vazio,
} from '../ui/componentes.ts';
import { h, icone, trocar } from '../ui/dom.ts';
import type { Contexto, MontarTela } from './tipos.ts';

const NOMES_COR: Record<CorNota, string> = {
  padrao: 'Padrão',
  vermelho: 'Vermelho',
  laranja: 'Laranja',
  amarelo: 'Amarelo',
  verde: 'Verde',
  ciano: 'Ciano',
  azul: 'Azul',
  roxo: 'Roxo',
  rosa: 'Rosa',
};

const ITENS_NO_CARTAO = 12;

type Mudanca = (notas: Nota[]) => Nota[];

function mudarNotas(mudanca: Mudanca): void {
  loja.mudarWeb((estado) => {
    const notas = mudanca(estado.notas);
    return notas === estado.notas ? estado : { ...estado, notas };
  });
}

const acharNota = (id: string): Nota | undefined => loja.web().notas.find((n) => n.id === id);

// ------------------------------------------------------------------ editor
// Mesmo editor no compositor (sobre um rascunho em memória) e na folha (sobre a loja): quem
// usa diz como ler e como aplicar a mudança.

interface Acesso {
  id: string;
  obter: () => Nota | undefined;
  aplicar: (mudanca: Mudanca) => void;
}

interface Editor {
  ctx: Contexto;
  acesso: Acesso;
  caixa: HTMLElement;
  titulo: HTMLInputElement;
  corpo: HTMLElement;
  etiquetas: HTMLElement;
  barra: HTMLElement;
  novoItem: HTMLInputElement | null;
  novaEtiqueta: HTMLInputElement | null;
}

interface EditorPronto {
  elemento: HTMLElement;
  focar: () => void;
  descarregar: () => void; // grava o que foi digitado e ainda não virou item ou etiqueta
}

function paleta(atual: CorNota, aoEscolher: (cor: CorNota) => void): HTMLElement {
  return h(
    'div',
    { class: 'nota-paleta', attrs: { role: 'group', 'aria-label': 'Cor da nota' } },
    ...CORES_NOTA.map((cor) =>
      h('button', {
        class: `nota-amostra cor-${cor}`,
        attrs: {
          type: 'button',
          title: NOMES_COR[cor],
          'aria-label': `Cor ${NOMES_COR[cor]}`,
          'aria-pressed': String(cor === atual),
        },
        on: {
          click: () => {
            aoEscolher(cor);
          },
        },
      }),
    ),
  );
}

function adicionarItemDigitado(ed: Editor): void {
  const campo = ed.novoItem;
  const texto = campo?.value.trim() ?? '';
  if (campo === null || texto === '') return;
  campo.value = '';
  const { id } = ed.acesso;
  ed.acesso.aplicar((n) => adicionarItem(n, id, { id: ed.ctx.gerarId(), texto }, ed.ctx.agora()));
}

function adicionarEtiquetaDigitada(ed: Editor): void {
  const campo = ed.novaEtiqueta;
  const texto = campo?.value.trim() ?? '';
  if (campo === null || texto === '') return;
  campo.value = '';
  const { id } = ed.acesso;
  ed.acesso.aplicar((n) => adicionarEtiqueta(n, id, texto, ed.ctx.agora()));
  desenharEtiquetas(ed);
}

function linhaItem(ed: Editor, item: { id: string; texto: string; feito: boolean }): HTMLElement {
  const { id } = ed.acesso;
  const campo = entrada(item.texto, {
    aoMudar: (valor) => {
      ed.acesso.aplicar((n) => editarItem(n, { id, itemId: item.id }, valor, ed.ctx.agora()));
    },
  });
  campo.classList.add('nota-item-texto');
  campo.setAttribute('aria-label', 'Texto do item');
  campo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      ed.novoItem?.focus();
    } else if (evento.key === 'Backspace' && campo.value === '') {
      evento.preventDefault();
      ed.acesso.aplicar((n) => excluirItem(n, { id, itemId: item.id }, ed.ctx.agora()));
      desenharCorpo(ed);
      ed.novoItem?.focus();
    }
  });
  return h(
    'div',
    { class: item.feito ? 'nota-item feito' : 'nota-item' },
    marcador(item.feito, `Marcar "${item.texto}"`, (feito) => {
      ed.acesso.aplicar((n) => marcarItem(n, { id, itemId: item.id }, feito, ed.ctx.agora()));
      desenharCorpo(ed);
    }),
    campo,
    botaoIcone('fechar', 'Remover item', () => {
      ed.acesso.aplicar((n) => excluirItem(n, { id, itemId: item.id }, ed.ctx.agora()));
      desenharCorpo(ed);
    }),
  );
}

function linhaNovoItem(ed: Editor): HTMLElement {
  const campo = entrada('', { placeholder: 'Adicionar item' });
  campo.classList.add('nota-item-texto');
  campo.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Enter') return;
    evento.preventDefault();
    adicionarItemDigitado(ed);
    desenharCorpo(ed);
    ed.novoItem?.focus();
  });
  ed.novoItem = campo;
  return h('div', { class: 'nota-item nota-item-novo' }, icone('mais'), campo);
}

function desenharCorpo(ed: Editor): void {
  const nota = ed.acesso.obter();
  if (nota === undefined) return;
  ed.novoItem = null;
  if (nota.checklist === null) {
    const texto = areaTexto(nota.texto, { linhas: 4, placeholder: 'Escreva uma nota…' });
    texto.classList.add('nota-texto');
    texto.setAttribute('aria-label', 'Texto da nota');
    texto.addEventListener('input', () => {
      ed.acesso.aplicar((n) => editarNota(n, nota.id, { texto: texto.value }, ed.ctx.agora()));
    });
    trocar(ed.corpo, texto);
    return;
  }
  trocar(
    ed.corpo,
    h('div', { class: 'nota-itens' }, ...nota.checklist.map((i) => linhaItem(ed, i)), linhaNovoItem(ed)),
  );
}

// O id da nota (o do Keep tem espaço e dois-pontos) não serve de atributo `id`: a lista de
// sugestões leva um número de série do módulo.
let serieListaEtiquetas = 0;

function desenharEtiquetas(ed: Editor): void {
  const nota = ed.acesso.obter();
  if (nota === undefined) return;
  serieListaEtiquetas += 1;
  const idLista = `nota-etiquetas-${String(serieListaEtiquetas)}`;
  const campo = entrada('', { placeholder: 'Adicionar etiqueta' });
  campo.classList.add('nota-etiqueta-campo');
  campo.setAttribute('list', idLista);
  campo.setAttribute('aria-label', 'Nova etiqueta');
  campo.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Enter') return;
    evento.preventDefault();
    adicionarEtiquetaDigitada(ed);
    ed.novaEtiqueta?.focus();
  });
  ed.novaEtiqueta = campo;
  const sugestoes = listarEtiquetas(loja.web().notas).filter((s) => !nota.etiquetas.includes(s.etiqueta));
  trocar(
    ed.etiquetas,
    ...nota.etiquetas.map((etiqueta) =>
      h(
        'span',
        { class: 'nota-etiqueta' },
        etiqueta,
        botaoIcone('fechar', `Remover etiqueta ${etiqueta}`, () => {
          ed.acesso.aplicar((n) => removerEtiqueta(n, nota.id, etiqueta, ed.ctx.agora()));
          desenharEtiquetas(ed);
        }),
      ),
    ),
    campo,
    h('datalist', { attrs: { id: idLista } }, ...sugestoes.map((s) => h('option', { attrs: { value: s.etiqueta } }))),
  );
}

function desenharBarra(ed: Editor): void {
  const nota = ed.acesso.obter();
  if (nota === undefined) return;
  ed.caixa.className = `nota-editor cor-${nota.cor}`;
  const { id } = ed.acesso;
  trocar(
    ed.barra,
    botao(
      nota.checklist === null ? 'Lista de itens' : 'Texto simples',
      () => {
        ed.acesso.aplicar((n) => alternarChecklist(n, id, ed.ctx.gerarId, ed.ctx.agora()));
        desenharCorpo(ed);
        desenharBarra(ed);
      },
      { variante: 'fantasma', icone: 'tarefas' },
    ),
    paleta(nota.cor, (cor) => {
      ed.acesso.aplicar((n) => definirCor(n, id, cor, ed.ctx.agora()));
      desenharBarra(ed);
    }),
  );
}

function montarEditor(ctx: Contexto, acesso: Acesso): EditorPronto {
  const titulo = entrada(acesso.obter()?.titulo ?? '', { placeholder: 'Título' });
  titulo.classList.add('nota-titulo-campo');
  titulo.setAttribute('aria-label', 'Título da nota');
  titulo.addEventListener('input', () => {
    acesso.aplicar((n) => editarNota(n, acesso.id, { titulo: titulo.value }, ctx.agora()));
  });
  const caixa = h('div', { class: 'nota-editor' });
  const ed: Editor = {
    ctx,
    acesso,
    caixa,
    titulo,
    corpo: h('div', { class: 'nota-editor-corpo' }),
    etiquetas: h('div', { class: 'nota-etiquetas-editor' }),
    barra: h('div', { class: 'nota-editor-barra' }),
    novoItem: null,
    novaEtiqueta: null,
  };
  trocar(caixa, titulo, ed.corpo, ed.etiquetas, ed.barra);
  desenharCorpo(ed);
  desenharEtiquetas(ed);
  desenharBarra(ed);
  return {
    elemento: caixa,
    focar: () => {
      titulo.focus();
    },
    descarregar: () => {
      adicionarItemDigitado(ed);
      adicionarEtiquetaDigitada(ed);
    },
  };
}

// ------------------------------------------------------------ folha de edição

function descartarSeVazia(id: string): void {
  const nota = acharNota(id);
  if (nota === undefined || !notaVazia(nota)) return;
  mudarNotas((n) => excluirNota(n, id));
  aviso('Nota vazia descartada');
}

function acoesDaFolha(id: string, fechar: () => void, redesenhar: () => void, agora: () => number): HTMLElement {
  const nota = acharNota(id);
  if (nota === undefined) return h('div');
  const desfazivel = (mensagem: string, mudanca: Mudanca): void => {
    // A nota de agora, com o que foi digitado na folha, e não a de quando a folha abriu.
    const antes = acharNota(id) ?? nota;
    mudarNotas(mudanca);
    fechar();
    aviso(mensagem, () => {
      mudarNotas((n) => restaurarNota(n, antes));
    });
  };
  return h(
    'div',
    { class: 'nota-folha-acoes' },
    botao(
      nota.fixada ? 'Desafixar' : 'Fixar',
      () => {
        mudarNotas((n) => fixar(n, id, !nota.fixada, agora()));
        redesenhar();
      },
      { variante: 'fantasma', icone: 'estrela' },
    ),
    botao(
      nota.arquivada ? 'Desarquivar' : 'Arquivar',
      () => {
        desfazivel(nota.arquivada ? 'Nota desarquivada' : 'Nota arquivada', (n) =>
          arquivar(n, id, !nota.arquivada, agora()),
        );
      },
      { variante: 'fantasma' },
    ),
    botao(
      'Excluir',
      () => {
        desfazivel('Nota excluída', (n) => excluirNota(n, id));
      },
      { variante: 'perigo', icone: 'lixo' },
    ),
  );
}

function abrirEdicao(ctx: Contexto, id: string): void {
  if (acharNota(id) === undefined) return;
  abrirFolha('Nota', (corpo, fechar) => {
    const editor = montarEditor(ctx, { id, obter: () => acharNota(id), aplicar: mudarNotas });
    const acoes = h('div');
    const desenharAcoes = (): void => {
      trocar(acoes, acoesDaFolha(id, fechar, desenharAcoes, ctx.agora));
    };
    desenharAcoes();
    corpo.closest('dialog')?.addEventListener('close', () => {
      editor.descarregar();
      descartarSeVazia(id);
    });
    trocar(corpo, editor.elemento, acoes);
  });
}

// ------------------------------------------------------------------ compositor

interface Compositor {
  elemento: HTMLElement;
  mostrar: (visivel: boolean) => void;
  destruir: () => void;
}

function compositorFechado(aoExpandir: (checklist: boolean) => void): HTMLElement {
  return h(
    'div',
    { class: 'nota-compositor-fechado' },
    h(
      'button',
      {
        class: 'nota-compositor-entrada',
        attrs: { type: 'button' },
        on: {
          click: () => {
            aoExpandir(false);
          },
        },
      },
      'Criar uma nota…',
    ),
    botaoIcone('tarefas', 'Nova lista', () => {
      aoExpandir(true);
    }),
  );
}

const novoRascunho = (ctx: Contexto, id: string, checklist: boolean): Nota[] =>
  criarNota([], {
    id,
    checklist,
    titulo: '',
    texto: '',
    itens: [],
    cor: 'padrao',
    etiquetas: [],
    agora: ctx.agora(),
  });

function criarCompositor(ctx: Contexto): Compositor {
  const elemento = h('section', { class: 'nota-compositor', attrs: { 'aria-label': 'Criar nota' } });
  let rascunho: Nota[] = [];
  let editor: EditorPronto | null = null;

  const recolher = (): void => {
    editor = null;
    rascunho = [];
    trocar(elemento, compositorFechado(expandir));
  };

  const fechar = (): void => {
    if (editor === null) return;
    editor.descarregar();
    const nota = rascunho[0];
    if (nota !== undefined && !notaVazia(nota)) mudarNotas((n) => restaurarNota(n, nota));
    recolher();
  };

  function expandir(checklist: boolean): void {
    const id = ctx.gerarId();
    rascunho = novoRascunho(ctx, id, checklist);
    const pronto = montarEditor(ctx, {
      id,
      obter: () => rascunho[0],
      aplicar: (mudanca) => {
        rascunho = mudanca(rascunho);
      },
    });
    editor = pronto;
    trocar(
      elemento,
      pronto.elemento,
      h('div', { class: 'linha-acoes' }, botao('Fechar', fechar, { variante: 'primario' })),
    );
    pronto.focar();
  }

  elemento.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') fechar();
  });
  const aoClicarFora = (evento: PointerEvent): void => {
    if (editor !== null && evento.target instanceof Node && !elemento.contains(evento.target)) fechar();
  };
  document.addEventListener('pointerdown', aoClicarFora);
  recolher();

  return {
    elemento,
    mostrar: (visivel) => {
      elemento.hidden = !visivel;
    },
    destruir: () => {
      document.removeEventListener('pointerdown', aoClicarFora);
      fechar();
    },
  };
}

// ----------------------------------------------------------------------- mural

function itensDoCartao(ctx: Contexto, nota: Nota): HTMLElement | null {
  const itens = nota.checklist;
  if (itens === null || itens.length === 0) return null;
  const restantes = itens.length - ITENS_NO_CARTAO;
  return h(
    'ul',
    { class: 'nota-cartao-itens' },
    ...itens.slice(0, ITENS_NO_CARTAO).map((item) =>
      h(
        'li',
        { class: item.feito ? 'nota-item feito' : 'nota-item' },
        marcador(item.feito, `Marcar "${item.texto}"`, (feito) => {
          mudarNotas((n) => marcarItem(n, { id: nota.id, itemId: item.id }, feito, ctx.agora()));
        }),
        h('span', { class: 'nota-item-rotulo' }, item.texto),
      ),
    ),
    restantes > 0
      ? h('li', { class: 'secundario' }, `+ ${String(restantes)} ${restantes === 1 ? 'item' : 'itens'}`)
      : null,
  );
}

function cartaoNota(ctx: Contexto, nota: Nota): HTMLElement {
  const abrir = (): void => {
    abrirEdicao(ctx, nota.id);
  };
  const fixador = nota.arquivada
    ? null
    : h(
        'button',
        {
          class: nota.fixada ? 'nota-fixar ativo' : 'nota-fixar',
          attrs: {
            type: 'button',
            title: nota.fixada ? 'Desafixar' : 'Fixar',
            'aria-label': nota.fixada ? 'Desafixar nota' : 'Fixar nota',
            'aria-pressed': String(nota.fixada),
          },
          on: {
            click: () => {
              mudarNotas((n) => fixar(n, nota.id, !nota.fixada, ctx.agora()));
            },
          },
        },
        icone('estrela'),
      );
  return h(
    'article',
    {
      class: `nota-cartao cor-${nota.cor}`,
      attrs: { tabindex: 0, 'aria-label': nota.titulo === '' ? 'Nota sem título' : nota.titulo },
      on: {
        click: (evento) => {
          if (evento.target instanceof Element && evento.target.closest('input, button') === null) abrir();
        },
        keydown: (evento) => {
          if ((evento.key === 'Enter' || evento.key === ' ') && evento.target === evento.currentTarget) {
            evento.preventDefault();
            abrir();
          }
        },
      },
    },
    fixador,
    nota.titulo === '' ? null : h('h3', { class: 'nota-cartao-titulo' }, nota.titulo),
    nota.texto === '' ? null : h('p', { class: 'nota-cartao-texto' }, nota.texto),
    itensDoCartao(ctx, nota),
    nota.etiquetas.length === 0
      ? null
      : h(
          'div',
          { class: 'nota-cartao-etiquetas' },
          ...nota.etiquetas.map((e) => h('span', { class: 'nota-etiqueta' }, e)),
        ),
  );
}

interface Filtro {
  arquivadas: boolean;
  etiqueta: string | null;
  consulta: string;
}

function mensagemVazia(filtro: Filtro): string {
  if (filtro.consulta.trim() !== '' || filtro.etiqueta !== null) return 'Nada encontrado';
  return filtro.arquivadas ? 'Nenhuma nota arquivada' : 'Nenhuma nota';
}

function desenharMural(destino: HTMLElement, ctx: Contexto, filtro: Filtro): void {
  const { fixadas, outras } = montarSecoes(loja.web().notas, filtro);
  if (fixadas.length === 0 && outras.length === 0) {
    trocar(destino, vazio(mensagemVazia(filtro)));
    return;
  }
  const secao = (titulo: string | null, notas: Nota[]): HTMLElement | null =>
    notas.length === 0
      ? null
      : h(
          'section',
          { class: 'nota-secao' },
          titulo === null ? null : h('h2', { class: 'nota-secao-titulo' }, titulo),
          h('div', { class: 'nota-mural' }, ...notas.map((n) => cartaoNota(ctx, n))),
        );
  trocar(
    destino,
    secao(fixadas.length > 0 ? 'Fixadas' : null, fixadas),
    secao(fixadas.length > 0 ? 'Outras' : null, outras),
  );
}

function desenharFiltros(destino: HTMLElement, filtro: Filtro, aoEscolher: (etiqueta: string | null) => void): void {
  const doModo = loja.web().notas.filter((n) => n.arquivada === filtro.arquivadas);
  const existentes = listarEtiquetas(doModo);
  trocar(
    destino,
    ...existentes.map((e) => {
      const ativa = filtro.etiqueta !== null && e.etiqueta.toLowerCase() === filtro.etiqueta.toLowerCase();
      return h(
        'button',
        {
          class: ativa ? 'nota-filtro ativo' : 'nota-filtro',
          attrs: { type: 'button', 'aria-pressed': String(ativa) },
          on: {
            click: () => {
              aoEscolher(ativa ? null : e.etiqueta);
            },
          },
        },
        e.etiqueta,
        h('span', { class: 'nota-filtro-conta' }, String(e.contagem)),
      );
    }),
  );
}

// ------------------------------------------------------------------------ tela

export const montar: MontarTela = (raiz, ctx) => {
  const filtro: Filtro = { arquivadas: false, etiqueta: null, consulta: '' };
  const filtros = h('div', { class: 'nota-filtros' });
  const mural = h('div', { class: 'nota-area' });
  const alternador = h('div');
  const compositor = criarCompositor(ctx);

  const redesenhar = (): void => {
    const existentes = listarEtiquetas(loja.web().notas.filter((n) => n.arquivada === filtro.arquivadas));
    if (
      filtro.etiqueta !== null &&
      !existentes.some((e) => e.etiqueta.toLowerCase() === filtro.etiqueta?.toLowerCase())
    ) {
      filtro.etiqueta = null;
    }
    desenharFiltros(filtros, filtro, (etiqueta) => {
      filtro.etiqueta = etiqueta;
      redesenhar();
    });
    desenharMural(mural, ctx, filtro);
  };
  const desenharAlternador = (): void => {
    trocar(
      alternador,
      segmentos(
        [
          { valor: 'ativas', rotulo: 'Notas' },
          { valor: 'arquivadas', rotulo: 'Arquivadas' },
        ],
        filtro.arquivadas ? 'arquivadas' : 'ativas',
        (valor) => {
          filtro.arquivadas = valor === 'arquivadas';
          filtro.etiqueta = null;
          compositor.mostrar(!filtro.arquivadas);
          desenharAlternador();
          redesenhar();
        },
      ),
    );
  };
  const busca = entrada('', {
    tipo: 'search',
    placeholder: 'Buscar notas',
    aoMudar: (valor) => {
      filtro.consulta = valor;
      redesenhar();
    },
  });
  busca.classList.add('nota-busca');
  busca.setAttribute('aria-label', 'Buscar notas');

  trocar(raiz, cabecalhoTela('Notas', undefined, busca, alternador), compositor.elemento, filtros, mural);
  desenharAlternador();
  redesenhar();
  const cancelar = loja.assinar(redesenhar);
  return () => {
    cancelar();
    compositor.destruir();
  };
};
