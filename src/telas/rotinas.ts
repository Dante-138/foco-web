// Tela Rotinas: checklists do dia. À esquerda a lista das rotinas (a do dia em destaque); à
// direita a rotina aberta, em modo de execução (marcar os itens) ou de edição (itens, seções,
// horas, ordem, vínculo com hábito e dias da semana).

import './rotinas.css';
import { loja } from '../dados/loja.ts';
import { DIAS_CURTOS, type DataIso, type Hora } from '../nucleo/datas.ts';
import type { EstadoApp, ItemRotina, Rotina } from '../nucleo/app-foco.ts';
import {
  abrirRotinaDoDia,
  adicionarItem,
  alternarDiaRotina,
  buscarRotina,
  criarRotina,
  descreverDias,
  editarItem,
  emAreas,
  emQuanto,
  excluirItem,
  excluirRotina,
  horarioDaRotina,
  ligarItem,
  marcadosNoFim,
  marcarItem,
  marcasDoDia,
  moverItem,
  progressoDoDia,
  renomearRotina,
  rotinaDoDia,
  selecionarRotina,
  type Bloco,
} from '../nucleo/rotinas.ts';
import {
  abrirFolha,
  botao,
  cabecalhoTela,
  campo,
  chip,
  confirmar,
  entrada,
  marcador,
  seletor,
  vazio,
} from '../ui/componentes.ts';
import { comLargura, h, trocar } from '../ui/dom.ts';
import type { Contexto, MontarTela } from './tipos.ts';

interface Tela {
  ctx: Contexto;
  edicao: boolean;
  // Mudança que já está na tela (texto digitado): só a lista da esquerda é redesenhada.
  quieto: boolean;
  focarNovo: boolean;
  redesenhar: () => void;
}

const doisDigitos = (n: number): string => String(n).padStart(2, '0');
const horaLocal = (ms: number): Hora => {
  const data = new Date(ms);
  return `${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`;
};

function aplicar(tela: Tela, mudanca: (estado: EstadoApp) => EstadoApp, quieto = false): void {
  tela.quieto = quieto;
  loja.mudarApp(mudanca);
  tela.quieto = false;
}

// A rotina aberta: a escolhida, ou a primeira se a escolhida não existe mais.
const rotinaAberta = (estado: EstadoApp): Rotina | null =>
  buscarRotina(estado, estado.rotinaAtiva) ?? estado.rotinas[0] ?? null;

// ------------------------------------------------------------ lista (esquerda)

function resumoDaRotina(estado: EstadoApp, rotina: Rotina, hoje: DataIso): string {
  const { total, feitos } = progressoDoDia(estado, rotina.id, hoje);
  return total === 0 ? 'Sem itens' : `${String(feitos)} de ${String(total)}`;
}

function linhaDaLista(tela: Tela, rotina: Rotina, aberta: boolean, doDia: boolean): HTMLElement {
  const dias = descreverDias(rotina.diasDaSemana);
  const escolher = (): void => {
    tela.edicao = false;
    if (rotina.id === rotinaAberta(loja.app())?.id) tela.redesenhar();
    else aplicar(tela, (e) => selecionarRotina(e, rotina.id));
  };
  return h(
    'li',
    {},
    h(
      'button',
      {
        class: aberta ? 'rot-escolha ativa' : 'rot-escolha',
        attrs: { type: 'button', 'aria-current': aberta ? 'true' : null },
        on: { click: escolher },
      },
      h(
        'span',
        { class: 'rot-escolha-topo' },
        h('span', { class: 'rot-escolha-nome' }, rotina.nome),
        doDia ? chip('Hoje', 'acento') : null,
      ),
      h(
        'span',
        { class: 'secundario' },
        dias === '' ? 'Sem dias' : dias,
        ' · ',
        resumoDaRotina(loja.app(), rotina, tela.ctx.hoje()),
      ),
    ),
  );
}

function listaDeRotinas(tela: Tela): HTMLElement {
  const estado = loja.app();
  const aberta = rotinaAberta(estado);
  const doDia = rotinaDoDia(estado, tela.ctx.hoje());
  if (estado.rotinas.length === 0) return h('div', { class: 'rot-lista' }, vazio('Nenhuma rotina ainda.'));
  return h(
    'ul',
    { class: 'rot-lista lista', attrs: { 'aria-label': 'Rotinas' } },
    ...estado.rotinas.map((r) => linhaDaLista(tela, r, r.id === aberta?.id, r.id === doDia?.id)),
  );
}

function novaRotina(tela: Tela): void {
  abrirFolha('Nova rotina', (corpo, fechar) => {
    const nome = entrada('', { placeholder: 'Ex.: Manhã, Fechamento do dia' });
    const criar = (): void => {
      fechar();
      tela.edicao = true;
      aplicar(tela, (e) => criarRotina(e, { id: tela.ctx.gerarId(), nome: nome.value }));
    };
    nome.addEventListener('keydown', (evento) => {
      if (evento.key === 'Enter') criar();
    });
    trocar(
      corpo,
      campo('Nome da rotina', nome),
      h(
        'div',
        { class: 'linha-acoes' },
        botao('Cancelar', fechar, { variante: 'fantasma' }),
        botao('Criar', criar, { variante: 'primario' }),
      ),
    );
    nome.focus();
  });
}

// ------------------------------------------------------------ execução (direita)

function faixaDeHorario(estado: EstadoApp, rotina: Rotina, tela: Tela): HTMLElement | null {
  const marcadas = marcasDoDia(estado, rotina.id, tela.ctx.hoje());
  const horario = horarioDaRotina(rotina.itens, marcadas, horaLocal(tela.ctx.agora()));
  const { atual, proximo, faltam, atrasados } = horario;
  if (!atual && !proximo) return null;
  return h(
    'p',
    { class: 'rot-faixa' },
    atual && !horario.atualFeito
      ? h('span', {}, 'Agora: ', h('strong', {}, atual.texto), ` (${atual.hora ?? ''})`)
      : null,
    proximo && faltam !== null
      ? h('span', {}, 'Próximo: ', h('strong', {}, proximo.texto), ` ${emQuanto(faltam)}`)
      : null,
    atrasados > 0 ? chip(atrasados === 1 ? '1 atrasado' : `${String(atrasados)} atrasados`, 'perigo') : null,
  );
}

function linhaDeExecucao(tela: Tela, rotina: Rotina, item: ItemRotina, marcada: boolean): HTMLElement {
  const habito = loja.app().habitos.find((x) => x.id === item.habitoId);
  const caixa = marcador(marcada, item.texto, (marcado) => {
    aplicar(tela, (e) => marcarItem(e, { rotinaId: rotina.id, itemId: item.id, marcado, hoje: tela.ctx.hoje() }));
  });
  return h(
    'li',
    { class: marcada ? 'linha feita' : 'linha' },
    caixa,
    item.hora ? h('span', { class: 'rot-hora' }, item.hora) : null,
    h('span', { class: 'linha-texto' }, item.texto),
    habito ? chip(habito.nome, 'neutro') : null,
  );
}

function blocoDeExecucao(tela: Tela, rotina: Rotina, bloco: Bloco, marcada: boolean): HTMLElement {
  return h(
    'div',
    { class: 'rot-bloco' },
    bloco.secao ? h('h3', { class: 'rot-secao' }, bloco.secao.texto) : null,
    bloco.itens.length > 0
      ? h('ul', { class: 'lista' }, ...bloco.itens.map((i) => linhaDeExecucao(tela, rotina, i, marcada)))
      : null,
  );
}

function execucao(tela: Tela, rotina: Rotina): HTMLElement {
  const estado = loja.app();
  const marcadas = marcasDoDia(estado, rotina.id, tela.ctx.hoje());
  const { total, feitos, percentual } = progressoDoDia(estado, rotina.id, tela.ctx.hoje());
  if (rotina.itens.length === 0) {
    return vazio(
      'Esta rotina ainda não tem itens.',
      botao(
        'Adicionar itens',
        () => {
          tela.edicao = true;
          tela.redesenhar();
        },
        { variante: 'primario' },
      ),
    );
  }
  const areas = emAreas(rotina.itens, marcadas, marcadosNoFim(estado));
  return h(
    'div',
    {},
    h(
      'div',
      { class: 'rot-progresso' },
      h(
        'div',
        {
          class: 'barra-progresso',
          attrs: { role: 'progressbar', 'aria-valuenow': percentual, 'aria-valuemin': 0, 'aria-valuemax': 100 },
        },
        comLargura(h('span'), percentual),
      ),
      h('span', { class: 'secundario' }, `${String(feitos)} de ${String(total)} · ${String(percentual)}%`),
    ),
    faixaDeHorario(estado, rotina, tela),
    ...areas.pendentes.map((b) => blocoDeExecucao(tela, rotina, b, false)),
    areas.marcados.length > 0 ? h('h3', { class: 'rot-titulo-marcados' }, 'Marcados') : null,
    ...areas.marcados.map((b) => blocoDeExecucao(tela, rotina, b, true)),
  );
}

// ---------------------------------------------------------------------- edição

const ref = (rotina: Rotina, item: ItemRotina): { rotinaId: string; itemId: string } => ({
  rotinaId: rotina.id,
  itemId: item.id,
});

function botaoDeLinha(rotulo: string, texto: string, aoClicar: () => void, desligado: boolean): HTMLButtonElement {
  return h(
    'button',
    {
      class: 'botao-icone rot-seta',
      attrs: { type: 'button', title: rotulo, 'aria-label': rotulo, disabled: desligado },
      on: { click: aoClicar },
    },
    texto,
  );
}

function campoHora(tela: Tela, rotina: Rotina, item: ItemRotina): HTMLElement {
  const el = h('input', {
    class: 'entrada rot-hora-campo',
    attrs: { type: 'time', 'aria-label': `Hora de ${item.texto}` },
  });
  el.value = item.hora ?? '';
  el.addEventListener('change', () => {
    aplicar(tela, (e) => editarItem(e, ref(rotina, item), { hora: el.value === '' ? null : el.value }), true);
  });
  return el;
}

function campoTexto(tela: Tela, rotina: Rotina, item: ItemRotina): HTMLInputElement {
  const rotulo = item.tipo === 'secao' ? 'Nome da seção' : 'Texto do item';
  const el = entrada(item.texto, { placeholder: rotulo });
  el.setAttribute('aria-label', rotulo);
  el.addEventListener('change', () => {
    aplicar(tela, (e) => editarItem(e, ref(rotina, item), { texto: el.value }), true);
    if (el.value.trim() === '') el.value = item.texto;
  });
  return el;
}

function campoHabito(tela: Tela, rotina: Rotina, item: ItemRotina): HTMLElement {
  const habitos = loja.app().habitos.filter((x) => !x.arquivado || x.id === item.habitoId);
  const el = seletor(
    [{ valor: '', rotulo: 'Sem hábito' }, ...habitos.map((x) => ({ valor: x.id, rotulo: x.nome }))],
    item.habitoId ?? '',
  );
  el.classList.add('rot-habito');
  el.setAttribute('aria-label', `Hábito ligado a ${item.texto}`);
  el.addEventListener('change', () => {
    aplicar(tela, (e) => ligarItem(e, ref(rotina, item), el.value === '' ? null : el.value));
  });
  return el;
}

function linhaDeEdicao(tela: Tela, rotina: Rotina, item: ItemRotina, posicao: number): HTMLElement {
  const ehSecao = item.tipo === 'secao';
  const mover = (direcao: -1 | 1) => (): void => {
    aplicar(tela, (e) => moverItem(e, ref(rotina, item), direcao));
  };
  const excluir = (): void => {
    aplicar(tela, (e) => excluirItem(e, ref(rotina, item)));
  };
  return h(
    'li',
    { class: ehSecao ? 'rot-edicao rot-edicao-secao' : 'rot-edicao' },
    h(
      'div',
      { class: 'rot-edicao-ordem' },
      botaoDeLinha('Subir', '↑', mover(-1), posicao === 0),
      botaoDeLinha('Descer', '↓', mover(1), posicao === rotina.itens.length - 1),
    ),
    ehSecao ? null : campoHora(tela, rotina, item),
    campoTexto(tela, rotina, item),
    ehSecao ? null : campoHabito(tela, rotina, item),
    botaoDeLinha('Excluir', '×', excluir, false),
  );
}

function formularioDeNovoItem(tela: Tela, rotina: Rotina): HTMLElement {
  const texto = entrada('', { placeholder: 'Novo item ou seção', id: 'rot-novo-texto' });
  const hora = h('input', {
    class: 'entrada rot-hora-campo',
    attrs: { type: 'time', 'aria-label': 'Hora do novo item' },
  });
  const adicionar = (tipo: 'item' | 'secao'): void => {
    if (texto.value.trim() === '') {
      texto.focus();
      return;
    }
    const novo = { rotinaId: rotina.id, id: tela.ctx.gerarId(), tipo, texto: texto.value };
    tela.focarNovo = true;
    aplicar(tela, (e) => adicionarItem(e, { ...novo, hora: hora.value === '' ? null : hora.value }));
  };
  texto.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') adicionar('item');
  });
  return h(
    'div',
    { class: 'rot-novo' },
    hora,
    texto,
    botao(
      'Item',
      () => {
        adicionar('item');
      },
      { variante: 'primario', icone: 'mais' },
    ),
    botao(
      'Seção',
      () => {
        adicionar('secao');
      },
      { icone: 'mais' },
    ),
  );
}

function seletorDeDias(tela: Tela, rotina: Rotina): HTMLElement {
  return h(
    'div',
    { class: 'rot-dias', attrs: { role: 'group', 'aria-label': 'Dias da semana' } },
    ...DIAS_CURTOS.map((nome, dia) => {
      const ligado = rotina.diasDaSemana.includes(dia);
      return h(
        'button',
        {
          class: ligado ? 'rot-dia ativo' : 'rot-dia',
          attrs: { type: 'button', 'aria-pressed': ligado ? 'true' : 'false' },
          on: {
            click: () => {
              aplicar(tela, (e) => alternarDiaRotina(e, rotina.id, dia));
            },
          },
        },
        nome,
      );
    }),
  );
}

function edicao(tela: Tela, rotina: Rotina): HTMLElement {
  const nome = entrada(rotina.nome);
  nome.setAttribute('aria-label', 'Nome da rotina');
  nome.addEventListener('change', () => {
    aplicar(tela, (e) => renomearRotina(e, rotina.id, nome.value), true);
    if (nome.value.trim() === '') nome.value = rotina.nome;
  });
  const excluir = (): void => {
    confirmar(`Excluir a rotina "${rotina.nome}" e todos os itens dela?`, 'Excluir', () => {
      tela.edicao = false;
      aplicar(tela, (e) => excluirRotina(e, rotina.id));
    });
  };
  return h(
    'div',
    {},
    campo('Nome da rotina', nome),
    h(
      'div',
      { class: 'campo' },
      h('span', { class: 'campo-rotulo' }, 'Abre sozinha em'),
      seletorDeDias(tela, rotina),
      h('small', { class: 'campo-dica' }, 'Cada dia da semana fica com uma rotina só.'),
    ),
    h('h3', { class: 'rot-secao' }, 'Itens'),
    rotina.itens.length === 0
      ? h('p', { class: 'secundario' }, 'Sem itens. Escreva abaixo e tecle Enter.')
      : h('ul', { class: 'lista rot-edicao-lista' }, ...rotina.itens.map((i, n) => linhaDeEdicao(tela, rotina, i, n))),
    formularioDeNovoItem(tela, rotina),
    h('div', { class: 'linha-acoes' }, botao('Excluir rotina', excluir, { variante: 'perigo', icone: 'lixo' })),
  );
}

// ---------------------------------------------------------------------- painel

function painel(tela: Tela): HTMLElement {
  const estado = loja.app();
  const rotina = rotinaAberta(estado);
  if (!rotina) {
    return vazio(
      'Crie a primeira rotina para montar o seu checklist do dia.',
      botao(
        'Nova rotina',
        () => {
          novaRotina(tela);
        },
        { variante: 'primario', icone: 'mais' },
      ),
    );
  }
  const dias = descreverDias(rotina.diasDaSemana);
  const doDia = rotinaDoDia(estado, tela.ctx.hoje())?.id === rotina.id;
  const alternar = (): void => {
    tela.edicao = !tela.edicao;
    tela.redesenhar();
  };
  return h(
    'section',
    { class: 'cartao rot-painel' },
    h(
      'header',
      { class: 'rot-painel-topo' },
      h(
        'div',
        {},
        h('h2', { class: 'rot-painel-nome' }, rotina.nome),
        h(
          'p',
          { class: 'secundario' },
          dias === '' ? 'Não abre sozinha' : `Abre ${dias}`,
          doDia ? ' · é a rotina de hoje' : '',
        ),
      ),
      botao(tela.edicao ? 'Concluir edição' : 'Editar', alternar, {
        variante: tela.edicao ? 'primario' : 'secundario',
      }),
    ),
    tela.edicao ? edicao(tela, rotina) : execucao(tela, rotina),
  );
}

export const montar: MontarTela = (raiz, ctx) => {
  const lateral = h('div', { class: 'rot-lateral' });
  const principal = h('div', { class: 'rot-principal' });
  const tela: Tela = { ctx, edicao: false, quieto: false, focarNovo: false, redesenhar: () => undefined };

  tela.redesenhar = (): void => {
    trocar(lateral, listaDeRotinas(tela));
    if (tela.quieto) return;
    trocar(principal, painel(tela));
    if (tela.focarNovo) {
      tela.focarNovo = false;
      principal.querySelector<HTMLInputElement>('#rot-novo-texto')?.focus();
    }
  };

  trocar(
    raiz,
    cabecalhoTela(
      'Rotinas',
      'Checklists do dia, com horários, seções e vínculo com os hábitos',
      botao(
        'Nova rotina',
        () => {
          novaRotina(tela);
        },
        { variante: 'primario', icone: 'mais' },
      ),
    ),
    h('div', { class: 'rot-layout' }, lateral, principal),
  );
  loja.mudarApp((e) => abrirRotinaDoDia(e, ctx.hoje()));
  tela.redesenhar();
  const parar = loja.assinar(tela.redesenhar);
  // O "agora" e o "próximo" andam com o relógio: redesenha a cada minuto fora da edição.
  const relogio = setInterval(() => {
    if (!tela.edicao) tela.redesenhar();
  }, 60_000);
  return () => {
    parar();
    clearInterval(relogio);
  };
};
