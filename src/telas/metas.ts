// Tela Metas: quatro colunas (ano, trimestre, mês, semana) com navegação de período,
// progresso por controle deslizante e a revisão semanal com salvamento automático.

import './metas.css';
import {
  concluirMeta,
  criarMeta,
  definirProgresso,
  editarMeta,
  excluirMeta,
  metasDoPeriodo,
  periodoAnterior,
  periodoAtual,
  periodoSeguinte,
  progressoMedio,
  rotuloPeriodo,
  salvarRevisao,
} from '../nucleo/metas.ts';
import { HORIZONTES, type Horizonte, type Meta } from '../nucleo/web.ts';
import { loja } from '../dados/loja.ts';
import {
  abrirFolha,
  botao,
  botaoIcone,
  cabecalhoTela,
  campo,
  cartao,
  chip,
  confirmar,
  entrada,
  marcador,
  vazio,
} from '../ui/componentes.ts';
import { comLargura, h, trocar } from '../ui/dom.ts';
import type { Contexto, MontarTela } from './tipos.ts';

const ESPERA_MS = 600;
const TITULOS: Record<Horizonte, string> = { ano: 'Ano', trimestre: 'Trimestre', mes: 'Mês', semana: 'Semana' };

const horaDe = (ms: number): string => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function botaoPasso(texto: string, titulo: string, aoClicar: () => void): HTMLButtonElement {
  return h(
    'button',
    { class: 'botao-icone', attrs: { type: 'button', title: titulo, 'aria-label': titulo }, on: { click: aoClicar } },
    texto,
  );
}

function editarEmFolha(meta: Meta): void {
  abrirFolha('Editar meta', (corpo, fechar) => {
    const titulo = entrada(meta.titulo);
    const notas = h('textarea', { class: 'entrada', attrs: { rows: 4, placeholder: 'Detalhes, critério de pronto' } });
    notas.value = meta.notas;
    trocar(
      corpo,
      campo('Título', titulo),
      campo('Notas', notas),
      h(
        'div',
        { class: 'linha-acoes' },
        botao('Cancelar', fechar, { variante: 'fantasma' }),
        botao(
          'Salvar',
          () => {
            loja.mudarWeb((e) => editarMeta(e, meta.id, { titulo: titulo.value, notas: notas.value }));
            fechar();
          },
          { variante: 'primario' },
        ),
      ),
    );
    titulo.focus();
  });
}

function linhaDaMeta(meta: Meta): HTMLElement {
  const rotuloPct = h('span', { class: 'meta-pct' }, `${String(meta.progresso)}%`);
  const li = h('li', { class: meta.feita ? 'linha meta feita' : 'linha meta' });
  const caixa = marcador(meta.feita, `Concluir "${meta.titulo}"`, (feita) => {
    loja.mudarWeb((e) => concluirMeta(e, meta.id, feita));
  });
  const controle = h('input', {
    class: 'meta-controle',
    attrs: { type: 'range', min: 0, max: 100, step: 5, 'aria-label': `Progresso de "${meta.titulo}"` },
    on: {
      input: () => {
        const valor = Number(controle.value);
        rotuloPct.textContent = `${String(valor)}%`;
        li.classList.toggle('feita', valor === 100);
        caixa.checked = valor === 100;
        loja.mudarWeb((e) => definirProgresso(e, meta.id, valor));
      },
    },
  });
  controle.value = String(meta.progresso);
  trocar(
    li,
    caixa,
    h(
      'div',
      { class: 'meta-corpo' },
      h('span', { class: 'linha-texto' }, meta.titulo),
      meta.notas === '' ? null : h('span', { class: 'secundario meta-notas' }, meta.notas),
      h('div', { class: 'meta-progresso' }, controle, rotuloPct),
    ),
    botaoIcone('notas', 'Editar meta', () => {
      editarEmFolha(meta);
    }),
    botaoIcone('lixo', 'Excluir meta', () => {
      confirmar(`Excluir a meta "${meta.titulo}"?`, 'Excluir', () => {
        loja.mudarWeb((e) => excluirMeta(e, meta.id));
      });
    }),
  );
  return li;
}

interface Coluna {
  el: HTMLElement;
  cabeca: HTMLElement;
  resumo: HTMLElement;
  lista: HTMLElement;
}

class TelaMetas {
  private readonly ctx: Contexto;
  private readonly raiz: HTMLElement;
  private readonly periodos: Record<Horizonte, string>;
  private readonly colunas: Record<Horizonte, Coluna>;
  private readonly slotRevisao = h('div');
  private pararRevisao: () => void = () => undefined;

  constructor(raiz: HTMLElement, ctx: Contexto) {
    this.raiz = raiz;
    this.ctx = ctx;
    const hoje = ctx.hoje();
    this.periodos = {
      ano: periodoAtual('ano', hoje),
      trimestre: periodoAtual('trimestre', hoje),
      mes: periodoAtual('mes', hoje),
      semana: periodoAtual('semana', hoje),
    };
    this.colunas = {
      ano: this.novaColuna('ano'),
      trimestre: this.novaColuna('trimestre'),
      mes: this.novaColuna('mes'),
      semana: this.novaColuna('semana'),
    };
  }

  private novaColuna(horizonte: Horizonte): Coluna {
    const cabeca = h('div');
    const resumo = h('div', { class: 'metas-resumo' });
    const lista = h('div', { class: 'metas-lista' });
    const el = h('section', { class: 'cartao metas-coluna' }, cabeca, resumo, this.formularioNova(horizonte), lista);
    return { el, cabeca, resumo, lista };
  }

  private mudarPeriodo(horizonte: Horizonte, novo: string): void {
    this.periodos[horizonte] = novo;
    this.desenharCabeca(horizonte);
    this.desenharResumo(horizonte);
    this.desenharLista(horizonte, true);
    if (horizonte === 'semana') this.desenharRevisao();
  }

  private desenharCabeca(horizonte: Horizonte): void {
    const periodo = this.periodos[horizonte];
    const atual = periodoAtual(horizonte, this.ctx.hoje());
    trocar(
      this.colunas[horizonte].cabeca,
      h(
        'div',
        { class: 'metas-topo' },
        h('h2', { class: 'cartao-titulo' }, TITULOS[horizonte]),
        periodo === atual
          ? chip('Atual', 'acento')
          : botao(
              'Ir para o atual',
              () => {
                this.mudarPeriodo(horizonte, atual);
              },
              { variante: 'fantasma' },
            ),
      ),
      h(
        'div',
        { class: 'metas-periodo' },
        botaoPasso('‹', `${TITULOS[horizonte]} anterior`, () => {
          this.mudarPeriodo(horizonte, periodoAnterior(horizonte, periodo));
        }),
        h('strong', {}, rotuloPeriodo(horizonte, periodo)),
        botaoPasso('›', `${TITULOS[horizonte]} seguinte`, () => {
          this.mudarPeriodo(horizonte, periodoSeguinte(horizonte, periodo));
        }),
      ),
    );
  }

  private desenharResumo(horizonte: Horizonte): void {
    const web = loja.web();
    const periodo = this.periodos[horizonte];
    const metas = metasDoPeriodo(web, horizonte, periodo);
    const media = progressoMedio(web, horizonte, periodo);
    const feitas = metas.filter((m) => m.feita).length;
    trocar(
      this.colunas[horizonte].resumo,
      h(
        'div',
        { class: 'metas-media' },
        h('span', { class: 'numero-grande' }, `${String(media)}%`),
        h(
          'span',
          { class: 'secundario' },
          metas.length === 0 ? 'sem metas' : `${String(feitas)} de ${String(metas.length)} concluídas`,
        ),
      ),
      h('div', { class: 'barra-progresso' }, comLargura(h('span'), media)),
    );
  }

  // Não reconstrói a lista enquanto um controle deslizante está em uso (perderia o foco).
  private desenharLista(horizonte: Horizonte, forcar = false): void {
    const lista = this.colunas[horizonte].lista;
    const ativo = document.activeElement;
    if (!forcar && ativo instanceof HTMLInputElement && ativo.type === 'range' && lista.contains(ativo)) return;
    const metas = metasDoPeriodo(loja.web(), horizonte, this.periodos[horizonte]);
    trocar(
      lista,
      metas.length === 0
        ? vazio('Nenhuma meta neste período.')
        : h('ul', { class: 'lista' }, ...metas.map((m) => linhaDaMeta(m))),
    );
  }

  private formularioNova(horizonte: Horizonte): HTMLElement {
    const campoTitulo = entrada('', { placeholder: `Nova meta de ${TITULOS[horizonte].toLowerCase()}` });
    campoTitulo.setAttribute('aria-label', `Nova meta de ${TITULOS[horizonte].toLowerCase()}`);
    return h(
      'form',
      {
        class: 'metas-nova',
        on: {
          submit: (evento) => {
            evento.preventDefault();
            const titulo = campoTitulo.value;
            const periodo = this.periodos[horizonte];
            loja.mudarWeb((e) =>
              criarMeta(e, { id: this.ctx.gerarId(), titulo, horizonte, periodo }, this.ctx.agora()),
            );
            campoTitulo.value = '';
            campoTitulo.focus();
          },
        },
      },
      campoTitulo,
      botao('Adicionar', () => undefined, { variante: 'primario', tipo: 'submit' }),
    );
  }

  private montarColuna(horizonte: Horizonte): HTMLElement {
    this.desenharCabeca(horizonte);
    this.desenharResumo(horizonte);
    this.desenharLista(horizonte, true);
    return this.colunas[horizonte].el;
  }

  // Revisão da semana escolhida na coluna Semana, com salvamento 600 ms depois de parar.
  private desenharRevisao(): void {
    this.pararRevisao();
    const semana = this.periodos.semana;
    const guardada = loja.web().revisoes[semana];
    const area = (rotulo: string, dica: string, valor: string): HTMLTextAreaElement => {
      const el = h('textarea', { class: 'entrada', attrs: { rows: 4, placeholder: dica, 'aria-label': rotulo } });
      el.value = valor;
      return el;
    };
    const bem = area('O que foi bem', 'O que deu certo nesta semana', guardada?.bem ?? '');
    const melhorar = area('O que melhorar', 'O que travou ou pode ser melhor', guardada?.melhorar ?? '');
    const foco = area('Foco da próxima semana', 'O que importa mais na próxima semana', guardada?.foco ?? '');
    const status = h('span', { class: 'secundario', attrs: { 'aria-live': 'polite' } });
    if (guardada) status.textContent = `Salvo às ${horaDe(guardada.editadaEm)}`;
    let espera: ReturnType<typeof setTimeout> | null = null;
    const gravar = (): void => {
      if (espera !== null) clearTimeout(espera);
      espera = null;
      const dados = { bem: bem.value, melhorar: melhorar.value, foco: foco.value };
      loja.mudarWeb((e) => salvarRevisao(e, semana, dados, this.ctx.agora()));
      status.textContent = `Salvo às ${horaDe(this.ctx.agora())}`;
    };
    const agendar = (): void => {
      if (espera !== null) clearTimeout(espera);
      status.textContent = 'Salvando...';
      espera = setTimeout(gravar, ESPERA_MS);
    };
    for (const a of [bem, melhorar, foco]) a.addEventListener('input', agendar);
    this.pararRevisao = () => {
      if (espera !== null) gravar();
    };
    trocar(
      this.slotRevisao,
      cartao(
        `Revisão da semana: ${rotuloPeriodo('semana', semana)}`,
        h(
          'div',
          { class: 'metas-revisao' },
          campo('O que foi bem', bem),
          campo('O que melhorar', melhorar),
          campo('Foco da próxima semana', foco),
        ),
        status,
      ),
    );
  }

  montar(): () => void {
    trocar(
      this.raiz,
      cabecalhoTela('Metas', 'Do ano à semana: o que importa em cada horizonte.'),
      h('div', { class: 'metas-grade' }, ...HORIZONTES.map((hz) => this.montarColuna(hz))),
      this.slotRevisao,
    );
    this.desenharRevisao();
    const cancelar = loja.assinar(() => {
      for (const hz of HORIZONTES) {
        this.desenharResumo(hz);
        this.desenharLista(hz);
      }
    });
    return () => {
      cancelar();
      this.pararRevisao();
    };
  }
}

export const montar: MontarTela = (raiz, ctx) => new TelaMetas(raiz, ctx).montar();
