// Tela Diário: entrada do dia (entreguei, otimizei, texto livre, humor), salvamento
// automático, histórico com busca e a sequência de dias seguidos.

import './diario.css';
import { formatarCurto, formatarLongo, rotuloRelativo, somarDias, type DataIso } from '../nucleo/datas.ts';
import {
  buscarEntradas,
  diaCompleto,
  entradasRecentes,
  salvarEntrada,
  sequencia,
  temConteudo,
  type DadosEntrada,
} from '../nucleo/diario.ts';
import type { EntradaDiario } from '../nucleo/web.ts';
import { loja } from '../dados/loja.ts';
import { botao, cabecalhoTela, campo, cartao, chip, entrada, vazio } from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import type { Contexto, MontarTela } from './tipos.ts';

const ESPERA_MS = 600;
const LIMITE_HISTORICO = 40;
const HUMORES = [
  { valor: 1, rotulo: 'Muito ruim' },
  { valor: 2, rotulo: 'Ruim' },
  { valor: 3, rotulo: 'Neutro' },
  { valor: 4, rotulo: 'Bom' },
  { valor: 5, rotulo: 'Ótimo' },
] as const;

const horaDe = (ms: number): string => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const dadosDe = (e: EntradaDiario | undefined): DadosEntrada => ({
  entregue: e?.entregue ?? '',
  otimizado: e?.otimizado ?? '',
  texto: e?.texto ?? '',
  humor: e?.humor ?? null,
});

const previa = (e: EntradaDiario): string => {
  const base = [e.entregue, e.otimizado, e.texto].find((t) => t.trim() !== '') ?? '';
  const linha = base.trim().split('\n')[0] ?? '';
  return linha.length > 110 ? `${linha.slice(0, 107)}...` : linha;
};

interface Editor {
  el: HTMLElement;
  lerDados: () => DadosEntrada;
  gravar: () => void; // grava já o que está no formulário
  descartar: () => void; // cancela o salvamento pendente
  haPendente: () => boolean;
  temFoco: () => boolean;
}

function criarAreas(inicial: DadosEntrada): Record<'entregue' | 'otimizado' | 'texto', HTMLTextAreaElement> {
  const area = (linhas: number, rotulo: string, dica: string, valor: string): HTMLTextAreaElement => {
    const el = h('textarea', { class: 'entrada', attrs: { rows: linhas, placeholder: dica, 'aria-label': rotulo } });
    el.value = valor;
    return el;
  };
  return {
    entregue: area(3, 'Entreguei', 'O que você concluiu hoje?', inicial.entregue),
    otimizado: area(3, 'Otimizei', 'O que ficou melhor, mais rápido ou mais simples?', inicial.otimizado),
    texto: area(6, 'Texto livre', 'Como foi o dia, o que aprendeu, o que ficou na cabeça', inicial.texto),
  };
}

// Cinco botões de 1 a 5; clicar de novo no escolhido tira o humor.
function criarHumor(inicial: number | null, aoMudar: () => void): { el: HTMLElement; valor: () => number | null } {
  let humor = inicial;
  const botoes = HUMORES.map((o) =>
    h(
      'button',
      {
        class: 'humor-opcao',
        attrs: { type: 'button', title: o.rotulo, 'aria-label': `Humor ${String(o.valor)}: ${o.rotulo}` },
        on: {
          click: () => {
            humor = humor === o.valor ? null : o.valor;
            marcar();
            aoMudar();
          },
        },
      },
      String(o.valor),
    ),
  );
  function marcar(): void {
    botoes.forEach((b, i) => {
      const ativo = HUMORES[i]?.valor === humor;
      b.classList.toggle('ativo', ativo);
      b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
  }
  marcar();
  return { el: h('div', { class: 'humor' }, ...botoes), valor: () => humor };
}

function montarEditor(dia: DataIso, ctx: Contexto, aoSalvar: () => void): Editor {
  const guardada = loja.web().diario[dia];
  const inicial = dadosDe(guardada);
  let espera: ReturnType<typeof setTimeout> | null = null;
  const status = h('span', { class: 'diario-status secundario', attrs: { 'aria-live': 'polite' } });
  if (guardada) status.textContent = `Salvo às ${horaDe(guardada.editadaEm)}`;
  const areas = criarAreas(inicial);
  const humor = criarHumor(inicial.humor, () => {
    agendar();
  });

  const lerDados = (): DadosEntrada => ({
    entregue: areas.entregue.value,
    otimizado: areas.otimizado.value,
    texto: areas.texto.value,
    humor: humor.valor(),
  });
  const descartar = (): void => {
    if (espera !== null) clearTimeout(espera);
    espera = null;
  };
  const gravar = (): void => {
    descartar();
    const dados = lerDados();
    loja.mudarWeb((e) => salvarEntrada(e, dia, dados, ctx.agora()));
    status.textContent = temConteudo({ dia, ...dados, editadaEm: 0 })
      ? `Salvo às ${horaDe(ctx.agora())}`
      : 'Nada anotado neste dia';
    aoSalvar();
  };
  function agendar(): void {
    descartar();
    status.textContent = 'Salvando...';
    espera = setTimeout(gravar, ESPERA_MS);
  }
  for (const area of Object.values(areas)) area.addEventListener('input', agendar);

  const el = h(
    'div',
    { class: 'diario-editor' },
    campo('Entreguei', areas.entregue),
    campo('Otimizei', areas.otimizado),
    campo('Texto livre', areas.texto),
    h('div', { class: 'campo' }, h('span', { class: 'campo-rotulo' }, 'Humor'), humor.el),
    status,
  );
  return {
    el,
    lerDados,
    gravar,
    descartar,
    haPendente: () => espera !== null,
    temFoco: () => el.contains(document.activeElement),
  };
}

class TelaDiario {
  private dia: DataIso;
  private busca = '';
  private editor: Editor;
  private readonly slotEditor = h('div');
  private readonly resumo = h('div', { class: 'diario-resumo' });
  private readonly rotuloDia = h('p', { class: 'diario-dia' });
  private readonly seletorData: HTMLInputElement;
  private readonly historico = h('div', { class: 'diario-historico' });

  private readonly raiz: HTMLElement;
  private readonly ctx: Contexto;

  constructor(raiz: HTMLElement, ctx: Contexto) {
    this.raiz = raiz;
    this.ctx = ctx;
    this.dia = ctx.hoje();
    this.editor = this.novoEditor();
    this.seletorData = entrada(this.dia, { tipo: 'date', id: 'diario-data' });
    this.seletorData.setAttribute('aria-label', 'Escolher o dia');
    this.seletorData.addEventListener('change', () => {
      this.irPara(this.seletorData.value);
    });
  }

  private novoEditor(): Editor {
    return montarEditor(this.dia, this.ctx, () => {
      this.desenharResumo();
      this.desenharHistorico();
    });
  }

  private irPara(novo: DataIso): void {
    if (novo === '' || novo === this.dia) return;
    this.editor.gravar();
    this.dia = novo;
    this.editor = this.novoEditor();
    trocar(this.slotEditor, this.editor.el);
    this.desenharResumo();
    this.desenharHistorico();
  }

  private desenharResumo(): void {
    const web = loja.web();
    const seq = sequencia(web, this.ctx.hoje());
    const atual = web.diario[this.dia];
    trocar(
      this.resumo,
      seq > 0
        ? chip(`${String(seq)} ${seq === 1 ? 'dia seguido' : 'dias seguidos'}`, 'acento')
        : chip('Sem sequência', 'neutro'),
      atual !== undefined && diaCompleto(atual) ? chip('Dia completo', 'ok') : null,
    );
    this.rotuloDia.textContent = `${rotuloRelativo(this.dia, this.ctx.hoje())} · ${formatarLongo(this.dia)}`;
    this.seletorData.value = this.dia;
  }

  private itemHistorico(e: EntradaDiario): HTMLElement {
    const ativa = e.dia === this.dia;
    return h(
      'button',
      {
        class: ativa ? 'diario-item ativo' : 'diario-item',
        attrs: { type: 'button', 'aria-current': ativa ? 'true' : null },
        on: {
          click: () => {
            this.irPara(e.dia);
          },
        },
      },
      h(
        'span',
        { class: 'diario-item-topo' },
        h('strong', {}, `${rotuloRelativo(e.dia, this.ctx.hoje())} · ${formatarCurto(e.dia)}`),
        e.humor === null ? null : chip(`Humor ${String(e.humor)}`),
        diaCompleto(e) ? chip('Dia completo', 'ok') : null,
      ),
      h('span', { class: 'secundario diario-previa' }, previa(e)),
    );
  }

  private desenharHistorico(): void {
    const web = loja.web();
    const sem = this.busca.trim() === '';
    const lista = sem ? entradasRecentes(web, LIMITE_HISTORICO) : buscarEntradas(web, this.busca, 100);
    trocar(
      this.historico,
      lista.length === 0
        ? vazio(sem ? 'Nenhuma entrada ainda. Escreva a de hoje.' : 'Nada encontrado para essa busca.')
        : lista.map((e) => this.itemHistorico(e)),
    );
  }

  private navegacao(): HTMLElement {
    const passo = (rotulo: string, titulo: string, delta: number): HTMLElement =>
      botao(
        rotulo,
        () => {
          this.irPara(somarDias(this.dia, delta));
        },
        { variante: 'fantasma', titulo },
      );
    return h(
      'div',
      { class: 'diario-nav' },
      passo('Anterior', 'Dia anterior', -1),
      this.seletorData,
      passo('Seguinte', 'Dia seguinte', 1),
      botao('Hoje', () => {
        this.irPara(this.ctx.hoje());
      }),
    );
  }

  // Dado mudou por fora (backup importado): atualiza o formulário só se não está em uso.
  private aoMudarLoja(): void {
    this.desenharHistorico();
    this.desenharResumo();
    if (this.editor.haPendente() || this.editor.temFoco()) return;
    const guardado = dadosDe(loja.web().diario[this.dia]);
    if (JSON.stringify(guardado) === JSON.stringify(this.editor.lerDados())) return;
    this.editor = this.novoEditor();
    trocar(this.slotEditor, this.editor.el);
  }

  montar(): () => void {
    const campoBusca = entrada('', {
      tipo: 'search',
      placeholder: 'Buscar no diário',
      aoMudar: (valor) => {
        this.busca = valor;
        this.desenharHistorico();
      },
    });
    campoBusca.setAttribute('aria-label', 'Buscar no diário');
    trocar(
      this.raiz,
      cabecalhoTela('Diário', 'O que você entregou e otimizou, dia a dia.'),
      h(
        'div',
        { class: 'diario-grade' },
        cartao(null, this.navegacao(), this.rotuloDia, this.resumo, this.slotEditor),
        cartao('Histórico', campoBusca, this.historico),
      ),
    );
    trocar(this.slotEditor, this.editor.el);
    this.desenharResumo();
    this.desenharHistorico();
    const cancelar = loja.assinar(() => {
      this.aoMudarLoja();
    });
    return () => {
      cancelar();
      if (this.editor.haPendente()) this.editor.gravar();
      this.editor.descartar();
    };
  }
}

export const montar: MontarTela = (raiz, ctx) => new TelaDiario(raiz, ctx).montar();
