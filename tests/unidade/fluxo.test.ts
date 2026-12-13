import { describe, expect, it } from 'vitest';
import { sanearApp, type EstadoApp } from '../../src/nucleo/app-foco.ts';
import {
  LISTA_IDEIAS,
  LISTA_PROBLEMAS,
  SEM_LISTA_DE_TAREFAS,
  abertasDaLista,
  capturar,
  capturarNaListaAberta,
  criarTarefaComum,
  dividirTexto,
  desfazerHabito,
  habitoParaRotina,
  listaAberta,
  listaDeTarefas,
  tarefaParaHabito,
  tirarDaRotina,
  virarTarefa,
} from '../../src/nucleo/fluxo.ts';
import { ESQUEMA_APP, carimbar, mesclar, pedacos, remontar, type Copia } from '../../src/nucleo/sincronia.ts';
import { excluirLista, renomearLista } from '../../src/nucleo/tarefas.ts';

const gerarId = (): string => 'novo';
const app = (dados: Record<string, unknown>): EstadoApp =>
  sanearApp({ listas: [{ id: 'l1', nome: 'Casa' }], ...dados }, gerarId).estado;

// Frase de palavras de 5 letras ("abcde") separadas por um espaço, sem espaço no fim.
// O caractere 201 cai dentro da 34a palavra: o corte do título fica nas 33 primeiras.
const frase = (tamanho: number): string =>
  'abcde '
    .repeat(Math.ceil(tamanho / 6))
    .slice(0, tamanho)
    .trimEnd();
const TITULO_DA_FRASE = 'abcde '.repeat(33).trimEnd();

describe('listaDeTarefas', () => {
  const listas = [
    { id: LISTA_IDEIAS, nome: 'Ideias' },
    { id: 'l1', nome: 'Casa' },
    { id: 'l2', nome: 'Trabalho' },
    { id: LISTA_PROBLEMAS, nome: 'Problemas' },
  ];

  it('usa a lista aberta quando ela é comum', () => {
    expect(listaDeTarefas(app({ listas, listaAtiva: 'l2' }))?.id).toBe('l2');
  });

  it('com uma reservada aberta, usa a primeira comum', () => {
    expect(listaDeTarefas(app({ listas, listaAtiva: LISTA_IDEIAS }))?.id).toBe('l1');
    expect(listaDeTarefas(app({ listas, listaAtiva: 'estrela' }))?.id).toBe('l1');
  });

  it('sem lista comum devolve nada', () => {
    expect(listaDeTarefas(app({ listas: listas.filter((l) => l.id === LISTA_PROBLEMAS) }))).toBeUndefined();
  });
});

describe('criarTarefaComum', () => {
  const listas = [
    { id: LISTA_IDEIAS, nome: 'Ideias' },
    { id: 'l1', nome: 'Casa' },
    { id: 'l2', nome: 'Trabalho' },
    { id: LISTA_PROBLEMAS, nome: 'Problemas' },
  ];

  it('com uma lista comum aberta, a tarefa nasce nela', () => {
    const r = criarTarefaComum(app({ listas, listaAtiva: 'l2' }), { id: 't1', titulo: 'Pagar a conta' }, 50);
    expect(r.tarefas).toHaveLength(1);
    expect(r.tarefas[0]).toMatchObject({ id: 't1', listaId: 'l2', titulo: 'Pagar a conta', criadaEm: 50 });
  });

  it('com uma lista reservada aberta, a tarefa vai para a primeira comum', () => {
    for (const aberta of [LISTA_IDEIAS, LISTA_PROBLEMAS]) {
      const r = criarTarefaComum(app({ listas, listaAtiva: aberta }), { id: 't1', titulo: 'Pagar a conta' }, 50);
      expect(r.tarefas[0]?.listaId).toBe('l1');
    }
  });

  it('com a visão de estrela aberta, a tarefa vai para a primeira comum', () => {
    const r = criarTarefaComum(app({ listas, listaAtiva: 'estrela' }), { id: 't1', titulo: 'Pagar a conta' }, 50);
    expect(r.tarefas[0]?.listaId).toBe('l1');
  });

  it('sem lista comum nada é criado e o estado volta igual', () => {
    const base = app({ listas: listas.filter((l) => l.id === LISTA_IDEIAS || l.id === LISTA_PROBLEMAS) });
    expect(criarTarefaComum(base, { id: 't1', titulo: 'Pagar a conta' }, 50)).toBe(base);
  });

  it('id repetido e título vazio não criam nada e o estado volta igual', () => {
    const base = app({ listas, tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Já existe', criadaEm: 1 }] });
    expect(criarTarefaComum(base, { id: 't1', titulo: 'Pagar a conta' }, 50)).toBe(base);
    expect(criarTarefaComum(base, { id: 't2', titulo: '   ' }, 50)).toBe(base);
  });

  it('prazo, estrela e notas chegam na tarefa criada', () => {
    const nova = { id: 't1', titulo: 'Pagar a conta', prazo: '2026-12-11', estrela: true, notas: 'boleto' } as const;
    const r = criarTarefaComum(app({ listas, listaAtiva: LISTA_IDEIAS }), nova, 50);
    expect(r.tarefas[0]).toMatchObject({ prazo: '2026-12-11', estrela: true, notas: 'boleto', listaId: 'l1' });
  });
});

describe('dividirTexto', () => {
  it('texto de uma linha curta é o título e não tem notas', () => {
    expect(dividirTexto('  Ligar para o banco  ')).toEqual({ titulo: 'Ligar para o banco', notas: '' });
  });

  it('com mais de uma linha, o título é a primeira e as notas levam o texto inteiro', () => {
    expect(dividirTexto('Ligar para o banco \n\ncom o número da conta\n')).toEqual({
      titulo: 'Ligar para o banco',
      notas: 'Ligar para o banco \n\ncom o número da conta',
    });
  });

  it('linha de exatamente 200 caracteres cabe no título', () => {
    const exata = `${'a'.repeat(100)} ${'b'.repeat(99)}`;
    expect(exata).toHaveLength(200);
    expect(dividirTexto(exata)).toEqual({ titulo: exata, notas: '' });
  });

  it('linha maior que o limite é cortada no fim de uma palavra e o texto inteiro vai para as notas', () => {
    const texto = frase(450);
    expect(dividirTexto(texto)).toEqual({ titulo: TITULO_DA_FRASE, notas: texto });
  });

  it('o limite caindo logo depois de uma palavra mantém a palavra inteira', () => {
    // 199 letras + espaço no índice 199 + "fim": a palavra de 199 letras termina antes do limite
    const palavra = 'a'.repeat(199);
    expect(dividirTexto(`${palavra} fim`)).toEqual({ titulo: palavra, notas: `${palavra} fim` });
    // espaço exatamente no índice 200: o título tem 200 caracteres
    const maior = 'b'.repeat(200);
    expect(dividirTexto(`${maior} fim`)).toEqual({ titulo: maior, notas: `${maior} fim` });
  });

  it('espaços repetidos antes do corte não ficam no título', () => {
    const texto = `${'a'.repeat(100)}     ${'b'.repeat(150)}`;
    expect(dividirTexto(texto).titulo).toBe('a'.repeat(100));
  });

  it('palavra única maior que o limite é cortada no limite', () => {
    const texto = 'z'.repeat(350);
    expect(dividirTexto(texto)).toEqual({ titulo: 'z'.repeat(200), notas: texto });
  });

  it('o corte no meio de um emoji não deixa meio emoji no título; o texto inteiro vai para as notas', () => {
    // O emoji ocupa dois códigos: o substituto alto fica no índice 199 e o baixo no 200.
    const texto = `${'a'.repeat(199)}\u{1F600}${'b'.repeat(50)}`;
    const { titulo, notas } = dividirTexto(texto);
    expect(titulo).toBe('a'.repeat(199));
    expect(titulo).toHaveLength(199);
    expect(notas).toBe(texto);
  });

  it('o emoji inteiro antes do limite fica no título, em qualquer lugar da palavra', () => {
    const fim = `${'a'.repeat(198)}\u{1F600}${'b'.repeat(50)}`;
    expect(dividirTexto(fim).titulo).toBe(`${'a'.repeat(198)}\u{1F600}`);
    const meio = `${'a'.repeat(10)}\u{1F600}${'b'.repeat(300)}`;
    expect(dividirTexto(meio).titulo).toBe(`${'a'.repeat(10)}\u{1F600}${'b'.repeat(188)}`);
  });

  it('uma palavra curta no começo e uma enorme depois: corta depois da curta', () => {
    const texto = `oi ${'z'.repeat(350)}`;
    expect(dividirTexto(texto)).toEqual({ titulo: 'oi', notas: texto });
  });

  it('texto vazio ou só espaço não tem título', () => {
    expect(dividirTexto(' \n ')).toEqual({ titulo: '', notas: '' });
  });
});

describe('capturar', () => {
  it('cria a lista reservada com o id fixo e o nome, e a tarefa nela', () => {
    const r = capturar(app({}), { id: 't1', texto: ' Ideia boa ', agora: 5, lista: LISTA_IDEIAS });
    expect(r.listas).toEqual([
      { id: 'l1', nome: 'Casa' },
      { id: LISTA_IDEIAS, nome: 'Ideias' },
    ]);
    expect(r.tarefas).toHaveLength(1);
    expect(r.tarefas[0]).toMatchObject({
      id: 't1',
      listaId: LISTA_IDEIAS,
      titulo: 'Ideia boa',
      notas: '',
      criadaEm: 5,
      feita: false,
    });
  });

  it('problema cria a lista Problemas', () => {
    const r = capturar(app({}), { id: 't1', texto: 'Alarme não toca', agora: 5, lista: LISTA_PROBLEMAS });
    expect(r.listas.at(-1)).toEqual({ id: LISTA_PROBLEMAS, nome: 'Problemas' });
    expect(r.tarefas[0]?.listaId).toBe(LISTA_PROBLEMAS);
  });

  it('lista que já existe, mesmo renomeada, é usada como está', () => {
    const inicial = capturar(app({}), { id: 't1', texto: 'a', agora: 1, lista: LISTA_IDEIAS });
    const renomeada = renomearLista(inicial, LISTA_IDEIAS, 'Caixa de ideias');
    const r = capturar(renomeada, { id: 't2', texto: 'b', agora: 2, lista: LISTA_IDEIAS });
    expect(r.listas).toEqual([
      { id: 'l1', nome: 'Casa' },
      { id: LISTA_IDEIAS, nome: 'Caixa de ideias' },
    ]);
    expect(r.tarefas.map((t) => t.id)).toEqual(['t1', 't2']);
  });

  it('lista apagada pelo usuário nasce de novo na próxima captura', () => {
    const inicial = capturar(app({}), { id: 't1', texto: 'a', agora: 1, lista: LISTA_IDEIAS });
    const apagada = excluirLista(inicial, LISTA_IDEIAS);
    expect(apagada.listas.map((l) => l.id)).toEqual(['l1']);
    const r = capturar(apagada, { id: 't2', texto: 'b', agora: 2, lista: LISTA_IDEIAS });
    expect(r.listas.map((l) => l.id)).toEqual(['l1', LISTA_IDEIAS]);
    expect(r.tarefas.map((t) => t.id)).toEqual(['t2']);
  });

  it('o mesmo texto duas vezes, com ids diferentes, vira duas tarefas', () => {
    const um = capturar(app({}), { id: 't1', texto: 'Repetida', agora: 1, lista: LISTA_IDEIAS });
    const dois = capturar(um, { id: 't2', texto: 'Repetida', agora: 2, lista: LISTA_IDEIAS });
    expect(dois.tarefas.map((t) => [t.id, t.titulo])).toEqual([
      ['t1', 'Repetida'],
      ['t2', 'Repetida'],
    ]);
  });

  it('id de tarefa repetido não cria nada, nem a lista', () => {
    const base = app({ tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Antiga' }] });
    expect(capturar(base, { id: 't1', texto: 'Nova', agora: 1, lista: LISTA_IDEIAS })).toBe(base);
    expect(base.listas.map((l) => l.id)).toEqual(['l1']);
  });

  it('texto vazio ou só espaço não cria nada', () => {
    const base = app({});
    expect(capturar(base, { id: 't1', texto: '', agora: 1, lista: LISTA_IDEIAS })).toBe(base);
    expect(capturar(base, { id: 't1', texto: ' \n  ', agora: 1 })).toBe(base);
  });

  it('texto longo: título cortado em fim de palavra e o texto inteiro nas notas', () => {
    const texto = frase(900);
    const r = capturar(app({}), { id: 't1', texto, agora: 1, lista: LISTA_IDEIAS });
    expect(r.tarefas[0]?.titulo).toBe(TITULO_DA_FRASE);
    expect(r.tarefas[0]?.notas).toBe(texto);
  });

  it('o limite das notas é aceito inteiro e passando dele nada é criado', () => {
    const base = app({});
    const justo = 'a'.repeat(2000);
    expect(capturar(base, { id: 't1', texto: justo, agora: 1, lista: LISTA_IDEIAS }).tarefas[0]?.notas).toBe(justo);
    expect(capturar(base, { id: 't1', texto: `${justo}y`, agora: 1, lista: LISTA_IDEIAS })).toBe(base);
  });

  it('sem lista reservada, vai para a lista das tarefas comuns', () => {
    const base = app({
      listas: [
        { id: LISTA_IDEIAS, nome: 'Ideias' },
        { id: 'l1', nome: 'Casa' },
      ],
    });
    const r = capturar(base, { id: 't1', texto: 'Comprar café', agora: 1 });
    expect(r.tarefas[0]).toMatchObject({ id: 't1', listaId: 'l1', titulo: 'Comprar café' });
    expect(r.listas).toBe(base.listas);
  });

  it('sem lista reservada e sem lista comum, não cria nada', () => {
    const base = app({ listas: [{ id: LISTA_IDEIAS, nome: 'Ideias' }] });
    expect(capturar(base, { id: 't1', texto: 'Comprar café', agora: 1 })).toBe(base);
  });
});

describe('SEM_LISTA_DE_TAREFAS', () => {
  it('é o aviso de quando falta uma lista de tarefas', () => {
    expect(SEM_LISTA_DE_TAREFAS).toBe('Falta uma lista de tarefas');
  });
});

describe('capturar com prazo e estrela', () => {
  it('chegam na tarefa da lista comum e da reservada', () => {
    const comum = capturar(app({}), { id: 't1', texto: 'Pagar', agora: 1, prazo: '2026-12-14', estrela: true });
    expect(comum.tarefas[0]).toMatchObject({ listaId: 'l1', prazo: '2026-12-14', estrela: true });
    const reservada = capturar(app({}), {
      id: 't1',
      texto: 'Ideia',
      agora: 1,
      lista: LISTA_IDEIAS,
      prazo: '2026-12-14',
      estrela: true,
    });
    expect(reservada.tarefas[0]).toMatchObject({ listaId: LISTA_IDEIAS, prazo: '2026-12-14', estrela: true });
  });

  it('sem eles, a tarefa nasce sem prazo e sem estrela', () => {
    const comum = capturar(app({}), { id: 't1', texto: 'Pagar', agora: 1 });
    expect(comum.tarefas[0]).toMatchObject({ prazo: null, estrela: false });
    const reservada = capturar(app({}), { id: 't1', texto: 'Ideia', agora: 1, lista: LISTA_IDEIAS });
    expect(reservada.tarefas[0]).toMatchObject({ prazo: null, estrela: false });
  });
});

describe('listaAberta', () => {
  const listas = [
    { id: LISTA_IDEIAS, nome: 'Ideias' },
    { id: 'l1', nome: 'Casa' },
  ];

  it('a lista comum aberta', () => {
    expect(listaAberta(app({ listas: [...listas, { id: 'l2', nome: 'Trabalho' }], listaAtiva: 'l2' }))?.id).toBe('l2');
  });

  it('a lista reservada aberta', () => {
    expect(listaAberta(app({ listas, listaAtiva: LISTA_IDEIAS }))?.id).toBe(LISTA_IDEIAS);
  });

  it('na visão de estrela, a lista das tarefas comuns', () => {
    expect(listaAberta(app({ listas, listaAtiva: 'estrela' }))?.id).toBe('l1');
  });

  it('na visão de estrela só com reservadas, nada', () => {
    expect(listaAberta(app({ listas: listas.slice(0, 1), listaAtiva: 'estrela' }))).toBeUndefined();
  });

  it('com uma lista ativa que não existe mais, a primeira comum', () => {
    expect(listaAberta({ ...app({ listas }), listaAtiva: 'apagada' })?.id).toBe('l1');
  });

  it('sem lista nenhuma, nada', () => {
    expect(listaAberta({ ...app({}), listas: [] })).toBeUndefined();
  });
});

describe('capturarNaListaAberta', () => {
  const listas = [
    { id: LISTA_IDEIAS, nome: 'Ideias' },
    { id: 'l1', nome: 'Casa' },
  ];
  const dados = { id: 't1', texto: 'Ligar para o banco', agora: 7 };

  it('com uma lista comum aberta, a tarefa nasce nela e sem estrela', () => {
    const r = capturarNaListaAberta(app({ listas, listaAtiva: 'l1' }), dados);
    expect(r.tarefas).toHaveLength(1);
    expect(r.tarefas[0]).toMatchObject({ id: 't1', listaId: 'l1', titulo: dados.texto, criadaEm: 7, estrela: false });
  });

  it('com Ideias aberta, nasce em Ideias e nenhuma lista é criada', () => {
    const base = app({ listas, listaAtiva: LISTA_IDEIAS });
    const r = capturarNaListaAberta(base, dados);
    expect(r.tarefas[0]?.listaId).toBe(LISTA_IDEIAS);
    expect(r.listas).toBe(base.listas);
  });

  it('na visão de estrela, nasce na lista comum e com estrela', () => {
    const r = capturarNaListaAberta(app({ listas, listaAtiva: 'estrela' }), dados);
    expect(r.tarefas[0]).toMatchObject({ listaId: 'l1', estrela: true });
  });

  it('na visão de estrela só com reservadas, nada é criado', () => {
    const base = app({ listas: listas.slice(0, 1), listaAtiva: 'estrela' });
    expect(capturarNaListaAberta(base, dados)).toBe(base);
  });

  it('sem lista nenhuma, nada é criado e nenhuma tarefa fica sem lista', () => {
    const base: EstadoApp = { ...app({}), listas: [] };
    const r = capturarNaListaAberta(base, dados);
    expect(r).toBe(base);
    expect(r.tarefas).toHaveLength(0);
  });

  it('texto longo: título cortado em fim de palavra e o texto inteiro nas notas', () => {
    const texto = frase(900);
    const r = capturarNaListaAberta(app({}), { ...dados, texto });
    expect(r.tarefas[0]?.titulo).toBe(TITULO_DA_FRASE);
    expect(r.tarefas[0]?.notas).toBe(texto);
  });

  it('notas acima do limite não criam nada', () => {
    const base = app({});
    expect(capturarNaListaAberta(base, { ...dados, texto: 'a'.repeat(2001) })).toBe(base);
    expect(capturarNaListaAberta(base, { ...dados, texto: 'a'.repeat(2000) }).tarefas).toHaveLength(1);
  });

  it('texto vazio e id repetido não criam nada', () => {
    const base = app({ tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Antiga' }] });
    expect(capturarNaListaAberta(base, { ...dados, texto: '  ' })).toBe(base);
    expect(capturarNaListaAberta(base, dados)).toBe(base);
  });

  it('o prazo chega na tarefa', () => {
    const r = capturarNaListaAberta(app({}), { ...dados, prazo: '2026-12-20' });
    expect(r.tarefas[0]?.prazo).toBe('2026-12-20');
    expect(capturarNaListaAberta(app({}), { ...dados, prazo: null }).tarefas[0]?.prazo).toBeNull();
  });
});

describe('abertasDaLista', () => {
  it('lista só as abertas da lista pedida, da mais nova para a mais antiga', () => {
    const base = app({
      listas: [
        { id: LISTA_IDEIAS, nome: 'Ideias' },
        { id: LISTA_PROBLEMAS, nome: 'Problemas' },
        { id: 'l1', nome: 'Casa' },
      ],
      tarefas: [
        { id: 'a', listaId: LISTA_IDEIAS, titulo: 'a', criadaEm: 1 },
        { id: 'b', listaId: LISTA_IDEIAS, titulo: 'b', criadaEm: 3 },
        { id: 'c', listaId: LISTA_IDEIAS, titulo: 'c', criadaEm: 9, feita: true, feitaEm: 10 },
        { id: 'd', listaId: LISTA_PROBLEMAS, titulo: 'd', criadaEm: 7 },
        { id: 'e', listaId: 'l1', titulo: 'e', criadaEm: 8 },
        { id: 'f', listaId: LISTA_IDEIAS, titulo: 'f', criadaEm: 2 },
      ],
    });
    expect(abertasDaLista(base, LISTA_IDEIAS).map((t) => t.id)).toEqual(['b', 'f', 'a']);
    expect(abertasDaLista(base, LISTA_PROBLEMAS).map((t) => t.id)).toEqual(['d']);
  });
});

describe('virarTarefa', () => {
  const listas = [
    { id: LISTA_IDEIAS, nome: 'Ideias' },
    { id: LISTA_PROBLEMAS, nome: 'Problemas' },
    { id: 'l1', nome: 'Casa' },
    { id: 'l2', nome: 'Trabalho' },
  ];
  const tarefas = [
    { id: 'i1', listaId: LISTA_IDEIAS, titulo: 'Ideia', notas: 'detalhe', criadaEm: 4 },
    { id: 'p1', listaId: LISTA_PROBLEMAS, titulo: 'Problema', criadaEm: 5 },
    { id: 'c1', listaId: 'l1', titulo: 'Comum', criadaEm: 6 },
  ];

  it('move a mesma tarefa da lista Ideias para a lista das comuns, sem mudar o resto', () => {
    const base = app({ listas, tarefas, listaAtiva: 'l2' });
    const r = virarTarefa(base, 'i1');
    expect(r.tarefas.find((t) => t.id === 'i1')).toEqual({
      ...base.tarefas.find((t) => t.id === 'i1'),
      listaId: 'l2',
    });
    expect(r.tarefas.map((t) => t.id)).toEqual(['i1', 'p1', 'c1']);
    expect(r.tarefas.slice(1)).toEqual(base.tarefas.slice(1));
  });

  it('com a lista Ideias aberta, vai para a primeira comum', () => {
    expect(virarTarefa(app({ listas, tarefas, listaAtiva: LISTA_IDEIAS }), 'i1').tarefas[0]?.listaId).toBe('l1');
  });

  it('um problema também vira tarefa', () => {
    const r = virarTarefa(app({ listas, tarefas, listaAtiva: 'l2' }), 'p1');
    expect(r.tarefas.find((t) => t.id === 'p1')?.listaId).toBe('l2');
  });

  it('só vale para tarefa que está numa lista reservada', () => {
    const base = app({ listas, tarefas });
    expect(virarTarefa(base, 'c1')).toBe(base);
    expect(virarTarefa(base, 'nao-existe')).toBe(base);
  });

  it('sem lista comum de destino, a ideia continua onde está', () => {
    const base = app({ listas: listas.slice(0, 2), tarefas: tarefas.slice(0, 2) });
    expect(virarTarefa(base, 'i1')).toBe(base);
    expect(virarTarefa(base, 'p1')).toBe(base);
  });
});

describe('tarefaParaHabito', () => {
  const habito = { id: 'h0', nome: 'Existente' };
  const ids = { tarefaId: 't1', habitoId: 'h1' };

  it('cria o hábito diário de sim ou não e conclui a tarefa aberta', () => {
    const base = app({
      tarefas: [
        { id: 't0', listaId: 'l1', titulo: 'Outra' },
        { id: 't1', listaId: 'l1', titulo: 'Ler 10 páginas' },
      ],
    });
    const r = tarefaParaHabito(base, ids, 1000);
    expect(r.habitos).toEqual([
      {
        id: 'h1',
        nome: 'Ler 10 páginas',
        cor: 'azul',
        tipo: 'simnao',
        unidade: null,
        meta: null,
        arquivado: false,
        diasDaSemana: [0, 1, 2, 3, 4, 5, 6],
        lembrete: null,
      },
    ]);
    expect(r.tarefas[0]).toBe(base.tarefas[0]);
    expect(r.tarefas[1]).toEqual({ ...base.tarefas[1], feita: true, feitaEm: 1000, repeticao: null });
  });

  it('tarefa repetida acaba a repetição e não ganha a próxima ocorrência', () => {
    const base = app({
      tarefas: [
        { id: 't1', listaId: 'l1', titulo: 'Beber água', prazo: '2026-12-11', repeticao: { cada: 1, unidade: 'dia' } },
      ],
    });
    const r = tarefaParaHabito(base, ids, 1000);
    expect(r.tarefas).toHaveLength(1);
    expect(r.tarefas[0]).toMatchObject({ id: 't1', feita: true, feitaEm: 1000, repeticao: null, prazo: '2026-12-11' });
    expect(r.habitos).toHaveLength(1);
  });

  it('tarefa já feita só ganha o hábito e continua como estava', () => {
    const base = app({ tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Ler', feita: true, feitaEm: 5 }] });
    const r = tarefaParaHabito(base, ids, 1000);
    expect(r.habitos.map((x) => x.id)).toEqual(['h1']);
    expect(r.tarefas[0]).toBe(base.tarefas[0]);
    expect(r.tarefas[0]?.feitaEm).toBe(5);
  });

  it('tarefa que não existe: nada muda', () => {
    const base = app({ tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Ler' }] });
    expect(tarefaParaHabito(base, { tarefaId: 'x', habitoId: 'h1' }, 1000)).toBe(base);
  });

  it('id de hábito repetido: o hábito não é criado e a tarefa continua aberta', () => {
    const base = app({ habitos: [habito], tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Ler' }] });
    const r = tarefaParaHabito(base, { tarefaId: 't1', habitoId: 'h0' }, 1000);
    expect(r).toBe(base);
    expect(r.tarefas[0]?.feita).toBe(false);
  });

  it('título sem nome para dar ao hábito: nada muda', () => {
    const base = app({ tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Ler' }] });
    const semNome = { ...base, tarefas: base.tarefas.map((t) => ({ ...t, titulo: '  ' })) };
    expect(tarefaParaHabito(semNome, ids, 1000)).toBe(semNome);
  });

  it('o nome do hábito cabe no limite, cortado em fim de palavra, e o título da tarefa fica inteiro', () => {
    const titulo = 'abcdefg '.repeat(25).trimEnd();
    const base = app({ tarefas: [{ id: 't1', listaId: 'l1', titulo }] });
    const r = tarefaParaHabito(base, ids, 1000);
    expect(r.habitos[0]?.nome).toBe('abcdefg '.repeat(7).trimEnd());
    expect(r.tarefas[0]?.titulo).toBe(titulo);
  });

  it('nome com exatamente o limite fica inteiro, sem espaço de sobra nas pontas', () => {
    const sessenta = `${'a'.repeat(59)}b`;
    const base = app({ tarefas: [{ id: 't1', listaId: 'l1', titulo: sessenta }] });
    expect(tarefaParaHabito(base, ids, 1000).habitos[0]?.nome).toBe(sessenta);
    const comEspacos = { ...base, tarefas: base.tarefas.map((t) => ({ ...t, titulo: `  ${sessenta}  ` })) };
    expect(tarefaParaHabito(comEspacos, ids, 1000).habitos[0]?.nome).toBe(sessenta);
  });
});

describe('desfazerHabito', () => {
  const tarefas = [
    { id: 't0', listaId: 'l1', titulo: 'Outra' },
    { id: 't1', listaId: 'l1', titulo: 'Beber água', prazo: '2026-12-11', repeticao: { cada: 1, unidade: 'dia' } },
  ];
  const base = app({ tarefas });

  it('devolve o estado de antes: sem hábito e com a tarefa aberta, com a repetição', () => {
    const feito = tarefaParaHabito(base, { tarefaId: 't1', habitoId: 'h1' }, 1000);
    const antes = base.tarefas[1];
    if (!antes) throw new Error('tarefa de apoio ausente');
    expect(feito).not.toEqual(base);
    expect(desfazerHabito(feito, { habitoId: 'h1', antes })).toEqual(base);
  });

  it('tira o hábito com os registros, as notas e as ligações, e deixa o resto', () => {
    const feito = tarefaParaHabito(
      app({
        tarefas,
        habitos: [{ id: 'h2', nome: 'Outro' }],
        registros: { h2: { '2026-12-10': 'feito' } },
        notasHabito: { h2: { '2026-12-10': 'nota do outro' } },
        rotinas: [
          {
            id: 'r1',
            nome: 'Manhã',
            itens: [
              { id: 'i2', tipo: 'item', texto: 'Outro', habitoId: 'h2' },
              { id: 'i0', tipo: 'item', texto: 'Solto' },
            ],
          },
        ],
      }),
      { tarefaId: 't1', habitoId: 'h1' },
      1000,
    );
    const ganho = {
      ...feito,
      registros: { ...feito.registros, h1: { '2026-12-11': 'feito' as const } },
      notasHabito: { ...feito.notasHabito, h1: { '2026-12-11': 'minha nota' } },
      rotinas: feito.rotinas.map((r) => ({
        ...r,
        itens: [...r.itens, { id: 'i1', tipo: 'item' as const, texto: 'Beber água', hora: null, habitoId: 'h1' }],
      })),
    };
    const antes = base.tarefas[1];
    if (!antes) throw new Error('tarefa de apoio ausente');
    const r = desfazerHabito(ganho, { habitoId: 'h1', antes });
    expect(r.habitos.map((x) => x.id)).toEqual(['h2']);
    expect(r.registros).toEqual({ h2: { '2026-12-10': 'feito' } });
    expect(r.notasHabito).toEqual({ h2: { '2026-12-10': 'nota do outro' } });
    expect(r.rotinas[0]?.itens.map((i) => [i.id, i.habitoId])).toEqual([
      ['i2', 'h2'],
      ['i0', null],
      ['i1', null],
    ]);
    expect(r.tarefas).toEqual(base.tarefas);
  });

  it('hábito que já saiu: a tarefa volta mesmo assim', () => {
    const feito = tarefaParaHabito(base, { tarefaId: 't1', habitoId: 'h1' }, 1000);
    const antes = base.tarefas[1];
    if (!antes) throw new Error('tarefa de apoio ausente');
    const semHabito = { ...feito, habitos: [] };
    const r = desfazerHabito(semHabito, { habitoId: 'h1', antes });
    expect(r.tarefas).toEqual(base.tarefas);
  });
});

describe('habitoParaRotina', () => {
  const habitos = [
    { id: 'h1', nome: 'Beber água' },
    { id: 'h2', nome: 'Outro' },
  ];
  const ids = { habitoId: 'h1', rotinaId: 'r2', itemId: 'i1' };
  const rotinas = [
    { id: 'r1', nome: 'Fim de semana', diasDaSemana: [6] },
    { id: 'r2', nome: 'Semana', diasDaSemana: [5], itens: [{ id: 'i0', tipo: 'item', texto: 'Antes' }] },
  ];

  it('põe no fim da rotina escolhida, com o nome do hábito e ligado a ele', () => {
    // A rotina de sexta é a r2, mas a escolha é da tela: a r1 também recebe o item.
    const base = app({ habitos, rotinas });
    const r = habitoParaRotina(base, { ...ids, rotinaId: 'r1' });
    expect(r.rotinas[0]?.itens).toEqual([{ id: 'i1', tipo: 'item', texto: 'Beber água', hora: null, habitoId: 'h1' }]);
    expect(r.rotinas[1]).toBe(base.rotinas[1]);
    const noFim = habitoParaRotina(base, ids);
    expect(noFim.rotinas[1]?.itens.map((i) => i.id)).toEqual(['i0', 'i1']);
    expect(noFim.rotinas[1]?.itens[1]).toEqual({
      id: 'i1',
      tipo: 'item',
      texto: 'Beber água',
      hora: null,
      habitoId: 'h1',
    });
    expect(noFim.rotinas[0]).toBe(base.rotinas[0]);
    expect(noFim.habitos).toBe(base.habitos);
  });

  it('o hábito continua existindo e outros itens não ganham ligação', () => {
    const base = app({ habitos, rotinas });
    const r = habitoParaRotina(base, ids);
    expect(r.habitos.map((x) => x.id)).toEqual(['h1', 'h2']);
    expect(r.rotinas[1]?.itens[0]?.habitoId).toBeNull();
  });

  it('hábito que não existe: nada muda', () => {
    const base = app({ habitos, rotinas });
    expect(habitoParaRotina(base, { ...ids, habitoId: 'x' })).toBe(base);
  });

  it('rotina que não existe, ou nenhuma rotina: nada muda', () => {
    const base = app({ habitos, rotinas });
    expect(habitoParaRotina(base, { ...ids, rotinaId: 'x' })).toBe(base);
    const semRotina = app({ habitos });
    expect(habitoParaRotina(semRotina, ids)).toBe(semRotina);
  });

  it('id de item repetido: nada é criado e o item que já existe não ganha a ligação', () => {
    const base = app({ habitos, rotinas });
    const r = habitoParaRotina(base, { ...ids, itemId: 'i0' });
    expect(r).toBe(base);
    expect(r.rotinas[1]?.itens[0]?.habitoId).toBeNull();
  });

  it('rotina cheia (500 linhas): nada muda; com 499 ainda cabe', () => {
    const linhas = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `x${String(i)}`, tipo: 'item', texto: `Item ${String(i)}` }));
    const cheia = app({ habitos, rotinas: [{ id: 'r2', nome: 'Semana', itens: linhas(500) }] });
    expect(habitoParaRotina(cheia, ids)).toBe(cheia);
    const quaseCheia = app({ habitos, rotinas: [{ id: 'r2', nome: 'Semana', itens: linhas(499) }] });
    expect(habitoParaRotina(quaseCheia, ids).rotinas[0]?.itens).toHaveLength(500);
  });
});

describe('tirarDaRotina', () => {
  it('tira o item criado e devolve o estado de antes', () => {
    const base = app({
      habitos: [{ id: 'h1', nome: 'Beber água' }],
      rotinas: [{ id: 'r1', nome: 'Manhã', itens: [{ id: 'i0', tipo: 'item', texto: 'Antes' }] }],
    });
    const feito = habitoParaRotina(base, { habitoId: 'h1', rotinaId: 'r1', itemId: 'i1' });
    expect(feito).not.toEqual(base);
    expect(tirarDaRotina(feito, { rotinaId: 'r1', itemId: 'i1' })).toEqual(base);
  });

  it('item que não existe: nada muda', () => {
    const base = app({ rotinas: [{ id: 'r1', nome: 'Manhã' }] });
    expect(tirarDaRotina(base, { rotinaId: 'r1', itemId: 'x' })).toBe(base);
  });
});

describe('a lista reservada na sincronia', () => {
  it('duas cópias que criaram a lista cada uma do seu lado juntam numa lista só, com as tarefas das duas', () => {
    const base = app({});
    const copiaDe = (id: string, agora: number): Copia => {
      const estado = capturar(base, { id, texto: `Ideia ${id}`, agora, lista: LISTA_IDEIAS });
      const depois = pedacos({ ...estado }, ESQUEMA_APP);
      return { pedacos: depois, carimbos: carimbar({}, pedacos({ ...base }, ESQUEMA_APP), depois, agora) };
    };
    const juntos = mesclar(copiaDe('a', 10), copiaDe('b', 20), ESQUEMA_APP);
    const estado = sanearApp(remontar(juntos.pedacos, {}, ESQUEMA_APP), gerarId).estado;
    expect(estado.listas.map((l) => l.id)).toEqual(['l1', LISTA_IDEIAS]);
    expect(estado.tarefas.map((t) => [t.id, t.listaId]).sort()).toEqual([
      ['a', LISTA_IDEIAS],
      ['b', LISTA_IDEIAS],
    ]);
  });
});
