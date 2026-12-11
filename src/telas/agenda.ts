// Tela Agenda: calendário em mês, semana e dia sobre os eventos do site, as tarefas com prazo
// e os itens de rotina com hora. Clicar num dia cria evento; num evento abre a edição; numa
// tarefa ou rotina leva para a tela dela.

import {
  ALARMES_MIN,
  criarEvento,
  editarEvento,
  eventoVazio,
  excluirEvento,
  itensNoIntervalo,
  moverAncora,
  periodoDaVisao,
  tituloDoPeriodo,
  validarEvento,
  type DadosEvento,
  type ItemAgenda,
  type VisaoAgenda,
} from '../nucleo/agenda.ts';
import type { DataIso } from '../nucleo/datas.ts';
import { DIAS_CURTOS, diaDaSemana, formatarLongo, gradeDoMes, mesDe, somarDias } from '../nucleo/datas.ts';
import { CORES_NOTA, REPETICOES, type CorNota, type Evento, type RepeticaoEvento } from '../nucleo/web.ts';
import { loja } from '../dados/loja.ts';
import {
  abrirFolha,
  areaTexto,
  botao,
  campo,
  cabecalhoTela,
  chip,
  confirmar,
  aviso,
  entrada,
  marcador,
  segmentos,
  seletor,
  vazio,
} from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import type { Contexto, MontarTela } from './tipos.ts';
import './agenda.css';

const MAX_ITENS_MES = 3;

const VISOES: readonly { valor: VisaoAgenda; rotulo: string }[] = [
  { valor: 'mes', rotulo: 'Mês' },
  { valor: 'semana', rotulo: 'Semana' },
  { valor: 'dia', rotulo: 'Dia' },
];

const ROTULO_REPETICAO: Record<RepeticaoEvento, string> = {
  nao: 'Não repete',
  diaria: 'Todo dia',
  semanal: 'Toda semana',
  mensal: 'Todo mês',
  anual: 'Todo ano',
};

const ROTULO_COR: Record<CorNota, string> = {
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

interface Acoes {
  novoEvento: (data: DataIso) => void;
  abrir: (item: ItemAgenda) => void;
  irParaDia: (data: DataIso) => void;
}

const textoHora = (item: ItemAgenda): string => {
  if (item.hora === null) return 'Dia inteiro';
  return item.fim === null ? item.hora : `${item.hora} - ${item.fim}`;
};

const classeItem = (item: ItemAgenda): string =>
  `ag-item ag-${item.tipo}${item.cor === null ? '' : ` cor-${item.cor}`}`;

function botaoItem(item: ItemAgenda, acoes: Acoes, detalhado: boolean): HTMLElement {
  const rotuloTipo = item.tipo === 'evento' ? '' : item.tipo === 'tarefa' ? 'Tarefa: ' : 'Rotina: ';
  return h(
    'button',
    {
      class: classeItem(item),
      attrs: { type: 'button', title: `${rotuloTipo}${item.titulo}` },
      on: {
        click: (evento) => {
          evento.stopPropagation();
          acoes.abrir(item);
        },
      },
    },
    item.hora === null ? null : h('span', { class: 'ag-hora' }, item.hora),
    h('span', { class: 'ag-titulo' }, item.titulo),
    detalhado && item.local !== '' ? h('span', { class: 'ag-local' }, item.local) : null,
  );
}

function porDia(itens: readonly ItemAgenda[]): Map<DataIso, ItemAgenda[]> {
  const mapa = new Map<DataIso, ItemAgenda[]>();
  for (const item of itens) mapa.set(item.data, [...(mapa.get(item.data) ?? []), item]);
  return mapa;
}

function celulaDoMes(
  dia: DataIso,
  itens: readonly ItemAgenda[],
  contexto: { mes: number; hoje: DataIso },
  acoes: Acoes,
) {
  const foraDoMes = mesDe(dia).mes !== contexto.mes;
  const classe = ['ag-celula', foraDoMes ? 'fora' : '', dia === contexto.hoje ? 'hoje' : ''].filter(Boolean).join(' ');
  const resto = itens.length - MAX_ITENS_MES;
  return h(
    'div',
    {
      class: classe,
      on: {
        click: () => {
          acoes.novoEvento(dia);
        },
      },
    },
    h(
      'button',
      {
        class: 'ag-num',
        attrs: { type: 'button', 'aria-label': `Novo evento em ${formatarLongo(dia)}` },
        on: {
          click: (evento) => {
            evento.stopPropagation();
            acoes.novoEvento(dia);
          },
        },
      },
      Number(dia.slice(8)),
    ),
    ...itens.slice(0, MAX_ITENS_MES).map((i) => botaoItem(i, acoes, false)),
    resto > 0
      ? h(
          'button',
          {
            class: 'ag-mais',
            attrs: { type: 'button' },
            on: {
              click: (evento) => {
                evento.stopPropagation();
                acoes.irParaDia(dia);
              },
            },
          },
          `+${resto}`,
        )
      : null,
  );
}

function desenharMes(ancora: DataIso, hoje: DataIso, acoes: Acoes): HTMLElement {
  const { ano, mes } = mesDe(ancora);
  const { de, ate } = periodoDaVisao('mes', ancora);
  const mapa = porDia(itensNoIntervalo(loja.app(), loja.web(), de, ate));
  return h(
    'div',
    { class: 'ag-mes' },
    ...[1, 2, 3, 4, 5, 6, 0].map((n) => h('div', { class: 'ag-cabeca' }, DIAS_CURTOS[n])),
    ...gradeDoMes(ano, mes).map((dia) => celulaDoMes(dia, mapa.get(dia) ?? [], { mes, hoje }, acoes)),
  );
}

function desenharSemana(ancora: DataIso, hoje: DataIso, acoes: Acoes): HTMLElement {
  const { de, ate } = periodoDaVisao('semana', ancora);
  const mapa = porDia(itensNoIntervalo(loja.app(), loja.web(), de, ate));
  const dias = [0, 1, 2, 3, 4, 5, 6].map((n) => somarDias(de, n));
  return h(
    'div',
    { class: 'ag-semana' },
    ...dias.map((dia) => {
      const itens = mapa.get(dia) ?? [];
      return h(
        'section',
        {
          class: dia === hoje ? 'ag-coluna hoje' : 'ag-coluna',
          on: {
            click: () => {
              acoes.novoEvento(dia);
            },
          },
        },
        h(
          'header',
          { class: 'ag-coluna-topo' },
          h('span', { class: 'ag-coluna-dia' }, DIAS_CURTOS[diaDaSemana(dia)]),
          h('span', { class: 'ag-coluna-num' }, Number(dia.slice(8))),
        ),
        itens.length === 0
          ? h('p', { class: 'ag-livre' }, 'Livre')
          : h('div', { class: 'ag-coluna-lista' }, ...itens.map((i) => botaoItem(i, acoes, true))),
      );
    }),
  );
}

function linhaDoDia(item: ItemAgenda, acoes: Acoes): HTMLElement {
  const rotuloTipo = item.tipo === 'evento' ? null : chip(item.tipo === 'tarefa' ? 'Tarefa' : 'Rotina');
  return h(
    'button',
    {
      class: classeItem(item).replace('ag-item', 'ag-linha'),
      attrs: { type: 'button' },
      on: {
        click: () => {
          acoes.abrir(item);
        },
      },
    },
    h('span', { class: 'ag-linha-hora' }, textoHora(item)),
    h(
      'span',
      { class: 'ag-linha-texto' },
      h('span', { class: 'ag-titulo' }, item.titulo),
      item.local === '' ? null : h('span', { class: 'ag-local' }, item.local),
    ),
    rotuloTipo,
  );
}

function desenharDia(ancora: DataIso, acoes: Acoes): HTMLElement {
  const itens = itensNoIntervalo(loja.app(), loja.web(), ancora, ancora);
  if (itens.length === 0) {
    return vazio(
      'Nada neste dia.',
      botao(
        'Novo evento',
        () => {
          acoes.novoEvento(ancora);
        },
        { variante: 'primario' },
      ),
    );
  }
  return h('div', { class: 'ag-dia' }, ...itens.map((i) => linhaDoDia(i, acoes)));
}

// ------------------------------------------------------------------ folha

interface Formulario {
  dados: () => DadosEvento;
  erro: HTMLElement;
}

function seletorCor(atual: CorNota, aoEscolher: (cor: CorNota) => void): HTMLElement {
  const grupo = h('div', { class: 'ag-cores', attrs: { role: 'radiogroup', 'aria-label': 'Cor' } });
  const pintar = (cor: CorNota): void => {
    for (const b of grupo.querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset['cor'] === cor));
  };
  for (const cor of CORES_NOTA) {
    grupo.appendChild(
      h('button', {
        class: `ag-cor cor-${cor}`,
        attrs: { type: 'button', role: 'radio', title: ROTULO_COR[cor], 'aria-label': ROTULO_COR[cor] },
        dataset: { cor },
        on: {
          click: () => {
            aoEscolher(cor);
            pintar(cor);
          },
        },
      }),
    );
  }
  pintar(atual);
  return grupo;
}

const seletorRepeticao = (atual: RepeticaoEvento): HTMLSelectElement =>
  seletor(
    REPETICOES.map((r) => ({ valor: r, rotulo: ROTULO_REPETICAO[r] })),
    atual,
    'ag-repete',
  );

const seletorAlarme = (atual: number | null): HTMLSelectElement =>
  seletor(
    [{ valor: '', rotulo: 'Nenhum' }, ...ALARMES_MIN.map((m) => ({ valor: String(m), rotulo: `${m} min antes` }))],
    atual === null ? '' : String(atual),
    'ag-alarme',
  );

function montarFormulario(corpo: HTMLElement, inicial: DadosEvento): Formulario {
  let cor = inicial.cor;
  const titulo = entrada(inicial.titulo, { placeholder: 'O que vai acontecer?', id: 'ag-titulo' });
  const data = entrada(inicial.data, { tipo: 'date', id: 'ag-data' });
  const inicio = entrada(inicial.inicio ?? '09:00', { tipo: 'time', id: 'ag-inicio' });
  const fim = entrada(inicial.fim ?? '', { tipo: 'time', id: 'ag-fim' });
  const local = entrada(inicial.local, { placeholder: 'Onde?', id: 'ag-local' });
  const notas = areaTexto(inicial.notas, { linhas: 3, id: 'ag-notas' });
  const repete = seletorRepeticao(inicial.repete);
  const alarme = seletorAlarme(inicial.alarmeMin);
  const horas = h('div', { class: 'ag-horas' }, campo('Início', inicio), campo('Fim', fim));
  const aplicarDiaInteiro = (diaInteiro: boolean): void => {
    horas.hidden = diaInteiro;
    alarme.disabled = diaInteiro;
  };
  const diaInteiro = marcador(inicial.inicio === null, 'Dia inteiro', aplicarDiaInteiro);
  aplicarDiaInteiro(diaInteiro.checked);
  const erro = h('p', { class: 'ag-erro', attrs: { role: 'alert' } });

  trocar(
    corpo,
    campo('Título', titulo),
    campo('Data', data),
    h('label', { class: 'ag-check' }, diaInteiro, 'Dia inteiro'),
    horas,
    campo('Local', local),
    campo('Notas', notas),
    h('div', { class: 'ag-par' }, campo('Repetição', repete), campo('Alarme', alarme)),
    h(
      'div',
      { class: 'campo' },
      h('span', { class: 'campo-rotulo' }, 'Cor'),
      seletorCor(cor, (c) => {
        cor = c;
      }),
    ),
    erro,
  );
  titulo.focus();
  return {
    erro,
    dados: () => ({
      titulo: titulo.value,
      data: data.value,
      inicio: diaInteiro.checked ? null : inicio.value,
      fim: diaInteiro.checked || fim.value === '' ? null : fim.value,
      local: local.value,
      notas: notas.value,
      repete: REPETICOES.find((r) => r === repete.value) ?? 'nao',
      alarmeMin: alarme.value === '' || diaInteiro.checked ? null : Number(alarme.value),
      cor,
    }),
  };
}

function excluirComDesfazer(evento: Evento, fechar: () => void): void {
  confirmar(`Excluir "${evento.titulo}"?`, 'Excluir', () => {
    fechar();
    loja.mudarWeb((w) => excluirEvento(w, evento.id));
    const { id, ...dados } = evento;
    aviso('Evento excluído.', () => {
      loja.mudarWeb((w) => criarEvento(w, dados, id));
    });
  });
}

// Abre a folha para criar (existente = null) ou editar um evento.
function abrirFolhaEvento(existente: Evento | null, dataInicial: DataIso, gerarId: () => string): void {
  const inicial: DadosEvento = existente ?? eventoVazio(dataInicial);
  abrirFolha(existente ? 'Editar evento' : 'Novo evento', (corpo, fechar) => {
    const form = montarFormulario(corpo, inicial);
    const salvar = (): void => {
      const dados = form.dados();
      const problema = validarEvento(dados);
      form.erro.textContent = problema ?? '';
      if (problema !== null) return;
      loja.mudarWeb((w) => (existente ? editarEvento(w, existente.id, dados) : criarEvento(w, dados, gerarId())));
      fechar();
    };
    corpo.appendChild(
      h(
        'div',
        { class: 'linha-acoes' },
        existente
          ? botao(
              'Excluir',
              () => {
                excluirComDesfazer(existente, fechar);
              },
              { variante: 'perigo', icone: 'lixo' },
            )
          : null,
        h('span', { class: 'ag-espaco' }),
        botao('Cancelar', fechar, { variante: 'fantasma' }),
        botao('Salvar', salvar, { variante: 'primario' }),
      ),
    );
    if (existente && existente.repete !== 'nao') {
      corpo.appendChild(
        h('p', { class: 'secundario' }, 'Este evento se repete: a edição vale para todas as repetições.'),
      );
    }
  });
}

// ------------------------------------------------------------------- tela

interface Estado {
  visao: VisaoAgenda;
  ancora: DataIso;
}

function barraDePeriodo(estado: Estado, ctx: Contexto, redesenhar: () => void): HTMLElement {
  const mover = (passo: number) => (): void => {
    estado.ancora = moverAncora(estado.visao, estado.ancora, passo);
    redesenhar();
  };
  return h(
    'div',
    { class: 'ag-barra' },
    segmentos(VISOES, estado.visao, (valor) => {
      estado.visao = VISOES.find((v) => v.valor === valor)?.valor ?? 'mes';
      redesenhar();
    }),
    h(
      'div',
      { class: 'ag-nav' },
      botao('Anterior', mover(-1), { variante: 'fantasma', titulo: 'Período anterior' }),
      botao(
        'Hoje',
        () => {
          estado.ancora = ctx.hoje();
          redesenhar();
        },
        { titulo: 'Voltar para hoje' },
      ),
      botao('Próximo', mover(1), { variante: 'fantasma', titulo: 'Próximo período' }),
    ),
    h('h2', { class: 'ag-periodo', attrs: { 'aria-live': 'polite' } }, tituloDoPeriodo(estado.visao, estado.ancora)),
  );
}

export const montar: MontarTela = (raiz, ctx) => {
  const estado: Estado = { visao: 'mes', ancora: ctx.hoje() };
  const barra = h('div');
  const corpo = h('div', { class: 'ag-corpo' });
  const acoes: Acoes = {
    novoEvento: (data) => {
      abrirFolhaEvento(null, data, ctx.gerarId);
    },
    abrir: (item) => {
      if (item.tipo === 'tarefa') ctx.navegar('tarefas');
      else if (item.tipo === 'rotina') ctx.navegar('rotinas');
      else abrirFolhaEvento(loja.web().eventos.find((e) => e.id === item.id) ?? null, item.data, ctx.gerarId);
    },
    irParaDia: (data) => {
      estado.visao = 'dia';
      estado.ancora = data;
      redesenhar();
    },
  };

  function redesenharCorpo(): void {
    const hoje = ctx.hoje();
    if (estado.visao === 'mes') trocar(corpo, desenharMes(estado.ancora, hoje, acoes));
    else if (estado.visao === 'semana') trocar(corpo, desenharSemana(estado.ancora, hoje, acoes));
    else trocar(corpo, desenharDia(estado.ancora, acoes));
  }
  function redesenhar(): void {
    trocar(barra, barraDePeriodo(estado, ctx, redesenhar));
    redesenharCorpo();
  }

  trocar(
    raiz,
    cabecalhoTela(
      'Agenda',
      'Eventos, tarefas com prazo e itens de rotina com hora.',
      botao(
        'Novo evento',
        () => {
          acoes.novoEvento(estado.visao === 'dia' ? estado.ancora : ctx.hoje());
        },
        { variante: 'primario', icone: 'mais' },
      ),
    ),
    barra,
    corpo,
  );
  redesenhar();
  return loja.assinar(redesenharCorpo);
};
