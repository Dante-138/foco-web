// Tela Hábitos: grade com os últimos dias, sequência e taxa por hábito, e a folha de cada
// hábito (edição, mapa de calor das últimas 16 semanas e notas do dia). Toda regra está em
// src/nucleo/habitos.ts; aqui só se desenha e se liga clique a função do núcleo.

import './habitos.css';
import { loja } from '../dados/loja.ts';
import { CORES_APP } from '../nucleo/app-foco.ts';
import type { EstadoApp, Habito, Rotina } from '../nucleo/app-foco.ts';
import { DIAS_CURTOS, diaDaSemana, formatarCurto, formatarLongo } from '../nucleo/datas.ts';
import type { DataIso } from '../nucleo/datas.ts';
import {
  acharHabito,
  alternarMarca,
  arquivarHabito,
  camposDoHabito,
  camposPadrao,
  criarHabito,
  cumprido,
  definirNota,
  definirValor,
  desarquivarHabito,
  editarHabito,
  excluirHabito,
  habitosVisiveis,
  pontuacao,
  resumoDoDia,
  semanasDoMapa,
  sequencias,
  situacaoDoDia,
  taxaRecente,
  ultimosDias,
} from '../nucleo/habitos.ts';
import type { CamposHabito, SituacaoDia } from '../nucleo/habitos.ts';
import { habitoParaRotina, tirarDaRotina } from '../nucleo/fluxo.ts';
import { LIMITES_ROTINA } from '../nucleo/rotinas.ts';
import {
  abrirFolha,
  areaTexto,
  aviso,
  botao,
  cabecalhoTela,
  campo,
  chip,
  confirmar,
  entrada,
  seletor,
  vazio,
} from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import type { Contexto, MontarTela } from './tipos.ts';

const SEMANAS_DO_MAPA = 16;
const DIAS_NA_TELA = 7;
const DIAS_NA_TELA_LARGA = 14;
const ORDEM_DOS_DIAS = [1, 2, 3, 4, 5, 6, 0];
const ROTULO_MARCA = { feito: 'Feito', pulado: 'Pulado' };

const corDe = (cor: string): string => `var(--cor-${cor})`;
const numeroTexto = (n: number): string => String(Math.round(n * 100) / 100).replace('.', ',');
const diaDoMes = (dia: DataIso): string => String(Number(dia.slice(8)));

const ROTULO_SITUACAO: Record<SituacaoDia, string> = {
  feito: 'feito',
  parcial: 'abaixo da meta',
  pulado: 'pulado',
  folga: 'folga',
  vazio: 'em branco',
  futuro: 'ainda não chegou',
};

interface Ambiente {
  ctx: Contexto;
  mostrarArquivados: boolean;
  quantosDias: number;
  editando: { id: string; dia: DataIso } | null;
  // Grava o editor numérico aberto, se houver. As células não tiram o foco do editor no
  // mousedown (senão o blur redesenha a grade antes do clique e o clique se perde): o
  // clique chama esta função antes de agir.
  concluirEdicao: (() => void) | null;
  redesenhar: () => void;
}

const contextoDoDia = (amb: Ambiente, app: EstadoApp): { hoje: DataIso; pausas: EstadoApp['pausas'] } => ({
  hoje: amb.ctx.hoje(),
  pausas: app.pausas,
});

// "feito", "5 de 8 copos"... para a dica e o rótulo de acessibilidade.
function descreverDia(habito: Habito, situacao: SituacaoDia, valor: unknown): string {
  if (habito.tipo === 'numero' && typeof valor === 'number') {
    const unidade = habito.unidade ? ` ${habito.unidade}` : '';
    return `${numeroTexto(valor)} de ${numeroTexto(habito.meta ?? 1)}${unidade}`;
  }
  return ROTULO_SITUACAO[situacao];
}

// Valor digitado: '' limpa o dia; texto que não é número é ignorado (undefined).
function lerValor(texto: string): number | null | undefined {
  const limpo = texto.trim().replace(',', '.');
  if (limpo === '') return null;
  return Number.isFinite(Number(limpo)) ? Number(limpo) : undefined;
}

// ------------------------------------------------------------------ grade

function editorNumerico(amb: Ambiente, habito: Habito, dia: DataIso, valor: unknown): HTMLElement {
  const campoValor = entrada(typeof valor === 'number' ? String(valor) : '', { tipo: 'number' });
  campoValor.className = 'hab-celula-entrada';
  campoValor.step = 'any';
  campoValor.min = '0';
  campoValor.setAttribute('aria-label', `${habito.nome}, ${formatarCurto(dia)}: valor`);
  const concluir = (salvar: boolean): void => {
    if (amb.editando === null) return;
    amb.editando = null;
    amb.concluirEdicao = null;
    const lido = lerValor(campoValor.value);
    if (salvar && lido !== undefined) loja.mudarApp((e) => definirValor(e, habito.id, dia, lido));
    amb.redesenhar();
  };
  campoValor.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') concluir(true);
    if (evento.key === 'Escape') concluir(false);
  });
  campoValor.addEventListener('blur', () => {
    concluir(true);
  });
  amb.concluirEdicao = () => {
    concluir(true);
  };
  queueMicrotask(() => {
    campoValor.focus();
    campoValor.select();
  });
  return campoValor;
}

function aoClicarNaCelula(amb: Ambiente, habito: Habito, dia: DataIso): void {
  if (habito.tipo === 'numero') {
    amb.editando = { id: habito.id, dia };
    amb.redesenhar();
    return;
  }
  loja.mudarApp((e) => alternarMarca(e, habito.id, dia));
}

function celula(amb: Ambiente, habito: Habito, dia: DataIso, app: EstadoApp): HTMLElement {
  const registro = app.registros[habito.id];
  const valor = registro?.[dia];
  if (amb.editando?.id === habito.id && amb.editando.dia === dia) return editorNumerico(amb, habito, dia, valor);
  const situacao = situacaoDoDia(habito, registro, dia, contextoDoDia(amb, app));
  const descricao = `${formatarCurto(dia)}: ${descreverDia(habito, situacao, valor)}`;
  let texto = '';
  if (situacao === 'pulado') texto = '–';
  else if (typeof valor === 'number') texto = numeroTexto(valor);
  return h(
    'button',
    {
      class: `hab-celula ${situacao}${dia === amb.ctx.hoje() ? ' hoje' : ''}`,
      attrs: { type: 'button', title: descricao, 'aria-label': `${habito.nome}, ${descricao}` },
      on: {
        mousedown: (evento) => {
          evento.preventDefault();
        },
        click: () => {
          amb.concluirEdicao?.();
          aoClicarNaCelula(amb, habito, dia);
        },
      },
    },
    texto,
  );
}

function estatisticas(amb: Ambiente, habito: Habito, app: EstadoApp): HTMLElement[] {
  const registro = app.registros[habito.id];
  const { atual } = sequencias(habito, registro, amb.ctx.hoje(), app.pausas);
  const taxa = taxaRecente(habito, registro, contextoDoDia(amb, app));
  return [
    h(
      'div',
      { class: 'hab-stat', attrs: { title: 'Sequência atual' } },
      h('strong', {}, atual),
      h('small', {}, atual === 1 ? 'dia' : 'dias'),
    ),
    h(
      'div',
      { class: 'hab-stat', attrs: { title: 'Dias cumpridos nos últimos 30 dias' } },
      h('strong', {}, taxa === null ? '-' : `${taxa}%`),
      h('small', {}, '30 dias'),
    ),
  ];
}

function linha(amb: Ambiente, habito: Habito, dias: DataIso[], app: EstadoApp): HTMLElement {
  const unidade = habito.unidade ? ` ${habito.unidade}` : '';
  const meta = habito.tipo === 'numero' ? `Meta ${numeroTexto(habito.meta ?? 1)}${unidade}` : null;
  const nome = h(
    'button',
    {
      class: 'hab-nome',
      attrs: { type: 'button', title: 'Abrir hábito' },
      on: {
        click: () => {
          abrirHabito(amb, habito.id);
        },
      },
    },
    h('span', { class: 'hab-ponto' }),
    h('span', { class: 'hab-nome-texto' }, habito.nome, meta ? h('small', {}, meta) : null),
    habito.arquivado ? chip('Arquivado') : null,
  );
  const el = h(
    'div',
    { class: `hab-linha${habito.arquivado ? ' arquivado' : ''}` },
    nome,
    ...dias.map((dia) => celula(amb, habito, dia, app)),
    ...estatisticas(amb, habito, app),
  );
  el.style.setProperty('--cor', corDe(habito.cor));
  return el;
}

function cabecalhoDaGrade(amb: Ambiente, dias: DataIso[]): HTMLElement {
  return h(
    'div',
    { class: 'hab-linha hab-titulos' },
    h('span', {}),
    ...dias.map((dia) =>
      h(
        'span',
        { class: `hab-dia${dia === amb.ctx.hoje() ? ' hoje' : ''}` },
        h('small', {}, DIAS_CURTOS[diaDaSemana(dia)] ?? ''),
        h('strong', {}, diaDoMes(dia)),
      ),
    ),
    h('span', { class: 'hab-titulo-stat' }, 'Sequência'),
    h('span', { class: 'hab-titulo-stat' }, 'Taxa'),
  );
}

function grade(amb: Ambiente, app: EstadoApp): HTMLElement {
  const habitos = habitosVisiveis(app, amb.mostrarArquivados);
  if (habitos.length === 0) {
    return vazio(
      'Nenhum hábito ainda. Crie o primeiro e marque os dias na grade.',
      botao(
        'Novo hábito',
        () => {
          abrirHabito(amb, null);
        },
        { variante: 'primario', icone: 'mais' },
      ),
    );
  }
  const dias = ultimosDias(amb.ctx.hoje(), amb.quantosDias);
  const corpo = h(
    'div',
    { class: 'hab-grade' },
    cabecalhoDaGrade(amb, dias),
    ...habitos.map((hab) => linha(amb, hab, dias, app)),
  );
  corpo.style.setProperty('--n', String(dias.length));
  return h('div', { class: 'hab-rolagem' }, corpo);
}

function subtitulo(amb: Ambiente, app: EstadoApp): string {
  const longo = formatarLongo(amb.ctx.hoje());
  const { feitos, devidos } = resumoDoDia(app, amb.ctx.hoje());
  return devidos === 0 ? longo : `${longo} · ${feitos} de ${devidos} feitos hoje`;
}

export const montar: MontarTela = (raiz, ctx) => {
  const largas = window.matchMedia('(min-width: 1101px)');
  const amb: Ambiente = {
    ctx,
    mostrarArquivados: false,
    quantosDias: largas.matches ? DIAS_NA_TELA_LARGA : DIAS_NA_TELA,
    editando: null,
    concluirEdicao: null,
    redesenhar: () => {
      desenhar();
    },
  };
  function desenhar(): void {
    const app = loja.app();
    const acoes: HTMLElement[] = [];
    if (app.habitos.some((hab) => hab.arquivado)) {
      const alternar = (): void => {
        amb.mostrarArquivados = !amb.mostrarArquivados;
        desenhar();
      };
      acoes.push(
        botao(amb.mostrarArquivados ? 'Ocultar arquivados' : 'Mostrar arquivados', alternar, { variante: 'fantasma' }),
      );
    }
    const novo = (): void => {
      abrirHabito(amb, null);
    };
    acoes.push(botao('Novo hábito', novo, { variante: 'primario', icone: 'mais' }));
    trocar(raiz, cabecalhoTela('Hábitos', subtitulo(amb, app), ...acoes), grade(amb, app));
  }
  const aoMudarLargura = (): void => {
    amb.quantosDias = largas.matches ? DIAS_NA_TELA_LARGA : DIAS_NA_TELA;
    desenhar();
  };
  largas.addEventListener('change', aoMudarLargura);
  const parar = loja.assinar(desenhar);
  desenhar();
  return () => {
    parar();
    largas.removeEventListener('change', aoMudarLargura);
  };
};

// ------------------------------------------------------- folha do hábito

function seletorDeCores(valores: CamposHabito): HTMLElement {
  const botoes = CORES_APP.map((cor) => {
    const el = h('button', { class: 'hab-cor', attrs: { type: 'button', title: cor, 'aria-label': `Cor ${cor}` } });
    el.style.setProperty('--cor', corDe(cor));
    el.setAttribute('aria-pressed', String(valores.cor === cor));
    el.addEventListener('click', () => {
      valores.cor = cor;
      botoes.forEach((b, i) => {
        b.setAttribute('aria-pressed', String(CORES_APP[i] === cor));
      });
    });
    return el;
  });
  return h('div', { class: 'hab-cores' }, ...botoes);
}

function seletorDeDias(valores: CamposHabito): HTMLElement {
  const botoes = ORDEM_DOS_DIAS.map((dia) => {
    const nome = DIAS_CURTOS[dia] ?? '';
    const el = h('button', { class: 'hab-dia-semana', attrs: { type: 'button', 'aria-label': nome } }, nome);
    el.setAttribute('aria-pressed', String(valores.diasDaSemana.includes(dia)));
    el.addEventListener('click', () => {
      const ativo = !valores.diasDaSemana.includes(dia);
      valores.diasDaSemana = ativo ? [...valores.diasDaSemana, dia] : valores.diasDaSemana.filter((d) => d !== dia);
      el.setAttribute('aria-pressed', String(ativo));
    });
    return el;
  });
  return h('div', { class: 'hab-dias-semana' }, ...botoes);
}

function blocoNumerico(valores: CamposHabito): HTMLElement {
  const meta = entrada(String(valores.meta), {
    tipo: 'number',
    aoMudar: (v) => {
      valores.meta = Number(v.replace(',', '.'));
    },
  });
  meta.min = '0';
  meta.step = 'any';
  const unidade = entrada(valores.unidade, {
    placeholder: 'ex.: copos, km, páginas',
    aoMudar: (v) => {
      valores.unidade = v;
    },
  });
  const bloco = h('div', { class: 'hab-duas-colunas' }, campo('Meta por dia', meta), campo('Unidade', unidade));
  bloco.hidden = valores.tipo !== 'numero';
  return bloco;
}

// Rótulo + controle composto (não é um único input, então não usa campo()).
const grupo = (rotulo: string, controle: HTMLElement): HTMLElement =>
  h(
    'div',
    { class: 'campo', attrs: { role: 'group', 'aria-label': rotulo } },
    h('span', { class: 'campo-rotulo' }, rotulo),
    controle,
  );

function formulario(amb: Ambiente, id: string | null, valores: CamposHabito, fechar: () => void): HTMLFormElement {
  const nome = entrada(valores.nome, {
    placeholder: 'ex.: Ler 20 minutos',
    aoMudar: (v) => {
      valores.nome = v;
    },
  });
  const numerico = blocoNumerico(valores);
  const tipo = seletor(
    [
      { valor: 'simnao', rotulo: 'Sim ou não' },
      { valor: 'numero', rotulo: 'Numérico (com meta)' },
    ],
    valores.tipo,
  );
  tipo.addEventListener('change', () => {
    valores.tipo = tipo.value === 'numero' ? 'numero' : 'simnao';
    numerico.hidden = valores.tipo !== 'numero';
  });
  const lembrete = entrada(valores.lembrete, {
    tipo: 'time',
    aoMudar: (v) => {
      valores.lembrete = v;
    },
  });
  const salvar = (): void => {
    if (valores.nome.trim() === '') {
      aviso('Dê um nome ao hábito.');
      nome.focus();
      return;
    }
    if (id === null) loja.mudarApp((e) => criarHabito(e, amb.ctx.gerarId(), valores));
    else loja.mudarApp((e) => editarHabito(e, id, valores));
    fechar();
  };
  return h(
    'form',
    {
      class: 'hab-formulario',
      on: {
        submit: (evento) => {
          evento.preventDefault();
          salvar();
        },
      },
    },
    campo('Nome', nome),
    grupo('Cor', seletorDeCores(valores)),
    campo('Tipo', tipo),
    numerico,
    grupo('Dias da semana', seletorDeDias(valores)),
    campo('Lembrete', lembrete, 'Opcional. O aviso toca no app do celular.'),
    h(
      'div',
      { class: 'linha-acoes' },
      botao('Salvar', () => undefined, { variante: 'primario', tipo: 'submit' }),
    ),
  );
}

// "Pôr na rotina": a folha do hábito já está fechada, o aviso fica no corpo da página.
function poeNaRotina(habito: Habito, rotina: Rotina, ctx: Contexto): void {
  const itemId = ctx.gerarId();
  const antes = loja.app();
  loja.mudarApp((e) => habitoParaRotina(e, { habitoId: habito.id, rotinaId: rotina.id, itemId }));
  if (loja.app() === antes) {
    aviso(`Uma rotina pode ter até ${String(LIMITES_ROTINA.itens)} linhas.`);
    return;
  }
  aviso('Posto na rotina', () => {
    loja.mudarApp((e) => tirarDaRotina(e, { rotinaId: rotina.id, itemId }));
  });
}

// Com uma rotina só, põe nela; com mais de uma, pergunta qual. As duas folhas fecham antes do aviso.
function escolherRotina(habito: Habito, fechar: () => void, ctx: Contexto): void {
  const rotinas = loja.app().rotinas;
  const [unica] = rotinas;
  if (unica && rotinas.length === 1) {
    fechar();
    poeNaRotina(habito, unica, ctx);
    return;
  }
  abrirFolha('Pôr na rotina', (corpo, fecharEscolha) => {
    trocar(
      corpo,
      h(
        'div',
        { class: 'hab-rotinas' },
        ...rotinas.map((rotina) =>
          botao(rotina.nome, () => {
            fecharEscolha();
            fechar();
            poeNaRotina(habito, rotina, ctx);
          }),
        ),
      ),
    );
  });
}

function acoesDoHabito(habito: Habito, fechar: () => void, ctx: Contexto): HTMLElement {
  const alternarArquivo = (): void => {
    if (habito.arquivado) {
      loja.mudarApp((e) => desarquivarHabito(e, habito.id));
      aviso('Hábito desarquivado.');
    } else {
      loja.mudarApp((e) => arquivarHabito(e, habito.id));
      aviso('Hábito arquivado.', () => {
        loja.mudarApp((e) => desarquivarHabito(e, habito.id));
      });
    }
    fechar();
  };
  const excluir = (): void => {
    confirmar(`Excluir "${habito.nome}"? Os registros e as notas dele também são apagados.`, 'Excluir', () => {
      loja.mudarApp((e) => excluirHabito(e, habito.id));
      aviso('Hábito excluído.');
      fechar();
    });
  };
  return h(
    'div',
    { class: 'linha-acoes hab-acoes-habito' },
    botao(habito.arquivado ? 'Desarquivar' : 'Arquivar', alternarArquivo, { variante: 'fantasma' }),
    loja.app().rotinas.length > 0
      ? botao(
          'Pôr na rotina',
          () => {
            escolherRotina(habito, fechar, ctx);
          },
          { variante: 'fantasma' },
        )
      : null,
    botao('Excluir', excluir, { variante: 'perigo', icone: 'lixo' }),
  );
}

// ------------------------------------------------- mapa de calor e notas

const plural = (n: number): string => `${n} ${n === 1 ? 'dia' : 'dias'}`;

function resumoDoHabito(habito: Habito, app: EstadoApp, hoje: DataIso): HTMLElement {
  const registro = app.registros[habito.id];
  const { atual, melhor } = sequencias(habito, registro, hoje, app.pausas);
  const taxa = taxaRecente(habito, registro, { hoje, pausas: app.pausas });
  const feitos = Object.values(registro ?? {}).filter((v) => cumprido(habito, v)).length;
  const itens: [string, string][] = [
    ['Sequência atual', plural(atual)],
    ['Recorde', plural(melhor)],
    ['Últimos 30 dias', taxa === null ? '-' : `${taxa}%`],
    ['Pontuação', `${Math.round(pontuacao(habito, registro, hoje, app.pausas) * 100)}%`],
    ['Dias cumpridos', String(feitos)],
  ];
  return h(
    'div',
    { class: 'hab-resumo' },
    ...itens.map(([rotulo, valor]) =>
      h('div', { class: 'hab-resumo-item' }, h('strong', {}, valor), h('small', {}, rotulo)),
    ),
  );
}

interface DiasDoMapa {
  hoje: DataIso;
  selecionado: DataIso;
}

function mapaDeCalor(habito: Habito, app: EstadoApp, dias: DiasDoMapa, escolher: (dia: DataIso) => void): HTMLElement {
  const registro = app.registros[habito.id];
  const celulaDoMapa = (dia: DataIso): HTMLElement => {
    const situacao = situacaoDoDia(habito, registro, dia, { hoje: dias.hoje, pausas: app.pausas });
    const descricao = `${formatarCurto(dia)}: ${descreverDia(habito, situacao, registro?.[dia])}`;
    return h('button', {
      class: `hab-mapa-dia ${situacao}${dia === dias.selecionado ? ' selecionado' : ''}`,
      attrs: { type: 'button', disabled: situacao === 'futuro', title: descricao, 'aria-label': descricao },
      on: {
        click: () => {
          escolher(dia);
        },
      },
    });
  };
  const colunas = semanasDoMapa(dias.hoje, SEMANAS_DO_MAPA).map((semana) =>
    h('div', { class: 'hab-mapa-coluna' }, ...semana.map(celulaDoMapa)),
  );
  return h('div', { class: 'hab-mapa', attrs: { role: 'group', 'aria-label': 'Últimas 16 semanas' } }, ...colunas);
}

function controleDoDia(habito: Habito, app: EstadoApp, dia: DataIso): HTMLElement {
  const valor = app.registros[habito.id]?.[dia];
  if (habito.tipo === 'simnao') {
    const rotulo = typeof valor === 'string' ? ROTULO_MARCA[valor] : 'Em branco';
    return h(
      'div',
      { class: 'linha-acoes hab-marca-dia' },
      h('span', { class: 'secundario' }, `Marcação: ${rotulo}`),
      botao('Mudar marca', () => {
        loja.mudarApp((e) => alternarMarca(e, habito.id, dia));
      }),
    );
  }
  const campoValor = entrada(typeof valor === 'number' ? String(valor) : '', { tipo: 'number' });
  campoValor.step = 'any';
  campoValor.min = '0';
  campoValor.addEventListener('change', () => {
    const lido = lerValor(campoValor.value);
    if (lido !== undefined) loja.mudarApp((e) => definirValor(e, habito.id, dia, lido));
  });
  const unidade = habito.unidade ? ` (${habito.unidade})` : '';
  return h('div', { class: 'hab-marca-dia' }, campo(`Valor do dia${unidade}`, campoValor));
}

function listaDeNotas(app: EstadoApp, id: string, escolher: (dia: DataIso) => void): HTMLElement {
  const notas = Object.entries(app.notasHabito[id] ?? {})
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 8);
  if (notas.length === 0) return h('p', { class: 'secundario' }, 'Nenhuma nota ainda.');
  return h(
    'ul',
    { class: 'lista hab-notas' },
    ...notas.map(([dia, texto]) =>
      h(
        'li',
        { class: 'linha' },
        h(
          'button',
          {
            class: 'hab-nota-data',
            attrs: { type: 'button' },
            on: {
              click: () => {
                escolher(dia);
              },
            },
          },
          formatarCurto(dia),
        ),
        h('span', { class: 'linha-texto' }, texto),
      ),
    ),
  );
}

function painelDoHabito(amb: Ambiente, id: string): HTMLElement {
  const hoje = amb.ctx.hoje();
  let selecionado: DataIso = hoje;
  const resumo = h('div', {});
  const mapa = h('div', {});
  const marca = h('div', {});
  const notas = h('div', {});
  const rotuloDia = h('h3', { class: 'hab-subtitulo' });
  const notaCampo = areaTexto(loja.app().notasHabito[id]?.[hoje] ?? '', { linhas: 3, placeholder: 'Como foi o dia?' });
  notaCampo.maxLength = 300;
  const atualizar = (): void => {
    const app = loja.app();
    const habito = acharHabito(app, id);
    if (!habito) return;
    rotuloDia.textContent = `Dia: ${formatarLongo(selecionado)}`;
    trocar(resumo, resumoDoHabito(habito, app, hoje));
    trocar(mapa, mapaDeCalor(habito, app, { hoje, selecionado }, escolher));
    trocar(marca, controleDoDia(habito, app, selecionado));
    trocar(notas, listaDeNotas(app, id, escolher));
  };
  function escolher(dia: DataIso): void {
    selecionado = dia;
    notaCampo.value = loja.app().notasHabito[id]?.[dia] ?? '';
    atualizar();
  }
  const salvarNota = (): void => {
    loja.mudarApp((e) => definirNota(e, id, selecionado, notaCampo.value));
    aviso('Nota salva.');
  };
  const painel = h(
    'div',
    { class: 'hab-painel' },
    resumo,
    h('h3', { class: 'hab-subtitulo' }, 'Últimas 16 semanas'),
    mapa,
    h('p', { class: 'secundario' }, 'Toque num dia para marcar ou escrever a nota dele.'),
    rotuloDia,
    marca,
    campo('Nota do dia', notaCampo),
    h('div', { class: 'linha-acoes' }, botao('Salvar nota', salvarNota)),
    h('h3', { class: 'hab-subtitulo' }, 'Notas recentes'),
    notas,
  );
  // A folha se desfaz sozinha ao fechar: quando o painel sai do documento, para de assinar.
  const parar = loja.assinar(() => {
    if (painel.isConnected) atualizar();
    else parar();
  });
  atualizar();
  return painel;
}

function abrirHabito(amb: Ambiente, id: string | null): void {
  const habito = id === null ? undefined : acharHabito(loja.app(), id);
  if (id !== null && !habito) return;
  abrirFolha(habito ? habito.nome : 'Novo hábito', (corpo, fechar) => {
    const valores = habito ? camposDoHabito(habito) : camposPadrao();
    trocar(
      corpo,
      formulario(amb, id, valores, fechar),
      habito ? acoesDoHabito(habito, fechar, amb.ctx) : null,
      habito ? painelDoHabito(amb, habito.id) : null,
    );
  });
}
