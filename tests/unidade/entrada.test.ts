import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { sanearApp, type EstadoApp } from '../../src/nucleo/app-foco.ts';
import { CAMPOS_DE_ENTRADA, lerEntrada, separarEntrada } from '../../src/nucleo/entrada.ts';
import { LISTA_IDEIAS, capturar } from '../../src/nucleo/fluxo.ts';
import { LIMITE_NOTAS } from '../../src/nucleo/tarefas.ts';

const pares = (busca: string): [string, string][] => [...new URLSearchParams(busca)];
const texto = (bruto: unknown): string | undefined => lerEntrada(bruto)?.texto;
const URL_A = 'https://exemplo.test/a';

describe('CAMPOS_DE_ENTRADA', () => {
  test('são os quatro nomes do contrato com o app', () => {
    expect([...CAMPOS_DE_ENTRADA]).toEqual(['nova', 'titulo', 'texto', 'url']);
  });
});

describe('separarEntrada', () => {
  test('busca vazia: nada', () => {
    expect(separarEntrada([])).toEqual({ bruto: null, resto: '' });
    expect(separarEntrada(pares(''))).toEqual({ bruto: null, resto: '' });
    expect(separarEntrada(pares('?'))).toEqual({ bruto: null, resto: '' });
  });

  test('só campos conhecidos: tudo vai para o bruto e o resto fica vazio', () => {
    expect(separarEntrada(pares('?nova=ideia&titulo=T&texto=X&url=U'))).toEqual({
      bruto: { nova: 'ideia', titulo: 'T', texto: 'X', url: 'U' },
      resto: '',
    });
  });

  test('só os campos presentes entram no bruto', () => {
    expect(separarEntrada(pares('?url=U')).bruto).toStrictEqual({ url: 'U' });
    expect(separarEntrada(pares('?texto=')).bruto).toStrictEqual({ texto: '' });
  });

  test('misturado com chaves desconhecidas: elas ficam no resto, na ordem', () => {
    expect(separarEntrada(pares('?a=1&texto=oi&b=2&nova=tarefa&c=3'))).toEqual({
      bruto: { nova: 'tarefa', texto: 'oi' },
      resto: '?a=1&b=2&c=3',
    });
  });

  test('só chaves desconhecidas: bruto nulo e resto igual', () => {
    expect(separarEntrada(pares('?a=1&b=2'))).toEqual({ bruto: null, resto: '?a=1&b=2' });
  });

  test('campo repetido: vale a primeira ocorrência e todas saem do resto', () => {
    expect(separarEntrada(pares('?texto=um&x=1&texto=dois&texto=tres'))).toEqual({
      bruto: { texto: 'um' },
      resto: '?x=1',
    });
  });

  test('o nome do campo é exato: maiúscula e prefixo são outras chaves', () => {
    expect(separarEntrada(pares('?Texto=a&textos=b&texto2=c'))).toEqual({
      bruto: null,
      resto: '?Texto=a&textos=b&texto2=c',
    });
  });

  test('valor com %20, + e acento chega decodificado', () => {
    const { bruto } = separarEntrada(pares('?titulo=Ler%20o+cap%C3%ADtulo&texto=a%2Bb%26c%3Dd'));
    expect(bruto).toEqual({ titulo: 'Ler o capítulo', texto: 'a+b&c=d' });
  });

  test('o resto leva chaves e valores que precisam de escape de volta ao endereço', () => {
    const { resto } = separarEntrada(pares('?a%20b=c+d%26e&x=%C3%A9'));
    expect(resto).toBe('?a%20b=c%20d%26e&x=%C3%A9');
    expect(pares(resto)).toEqual([
      ['a b', 'c d&e'],
      ['x', 'é'],
    ]);
  });

  test('chave sem valor fica como chave com valor vazio', () => {
    expect(separarEntrada(pares('?flag&texto=x'))).toEqual({ bruto: { texto: 'x' }, resto: '?flag=' });
  });
});

describe('lerEntrada: o que não é entrada', () => {
  test.each([
    ['nova inválida', { nova: 'x' }],
    ['objeto vazio', {}],
    ['nulo', null],
    ['indefinido', undefined],
    ['lista', []],
    ['lista com campos', [{ texto: 'a' }]],
    ['texto', 'a'],
    ['número', 7],
    ['booleano', true],
    ['função', () => ({ texto: 'a' })],
    ['campo que não é texto', { texto: 7 }],
    ['campos de outros tipos', { titulo: null, texto: ['a'], url: { a: 1 }, nova: 1 }],
    ['campo desconhecido', { outro: 'a' }],
    ['só espaços e controle', { texto: ' \n\t\u0000 ', titulo: '\r', url: '\u007f' }],
    ['só espaços sem nova', { titulo: '  ', texto: '\t' }],
    ['nova com maiúscula', { nova: 'Ideia', texto: '' }],
    ['nova com texto em volta', { nova: ' ideia', texto: '' }],
    ['nova que não é texto', { nova: ['ideia'] }],
  ])('%s: nulo', (_nome, bruto) => {
    expect(lerEntrada(bruto)).toBeNull();
  });

  test('objeto que não é simples: nulo, mesmo com os campos', () => {
    expect(lerEntrada(new Date())).toBeNull();
    expect(lerEntrada(new Map([['texto', 'a']]))).toBeNull();
    class Entrada {
      texto = 'a';
    }
    expect(lerEntrada(new Entrada())).toBeNull();
  });

  test('objeto sem protótipo conta como simples', () => {
    expect(lerEntrada(Object.assign(Object.create(null) as object, { texto: 'a' }))).toEqual({
      texto: 'a',
      cortado: false,
    });
  });

  test('campo herdado não conta', () => {
    expect(lerEntrada(Object.create({ texto: 'a' }) as object)).toBeNull();
  });
});

describe('lerEntrada: só nova', () => {
  test.each(['tarefa', 'ideia', 'problema'])('nova=%s com texto vazio: só o foco', (nova) => {
    expect(lerEntrada({ nova })).toStrictEqual({ texto: '', cortado: false });
    expect(lerEntrada({ nova, texto: '', titulo: '', url: '' })).toStrictEqual({ texto: '', cortado: false });
    expect(lerEntrada({ nova, texto: ' \n ' })).toStrictEqual({ texto: '', cortado: false });
  });

  test('com texto, o texto vale e nova não muda nada', () => {
    expect(lerEntrada({ nova: 'tarefa', texto: 'Comprar pão' })).toStrictEqual({
      texto: 'Comprar pão',
      cortado: false,
    });
    expect(lerEntrada({ nova: 'xyz', texto: 'Comprar pão' })).toStrictEqual({ texto: 'Comprar pão', cortado: false });
  });
});

describe('lerEntrada: montagem', () => {
  test('texto sozinho', () => {
    expect(lerEntrada({ texto: 'Ler o capítulo 3' })).toStrictEqual({ texto: 'Ler o capítulo 3', cortado: false });
  });

  test('título e texto, nessa ordem', () => {
    expect(texto({ titulo: 'Artigo', texto: URL_A })).toBe(`Artigo ${URL_A}`);
    expect(texto({ titulo: 'Artigo', texto: 'resumo' })).toBe('Artigo resumo');
  });

  test('título, texto e endereço, nessa ordem', () => {
    expect(texto({ titulo: 'Artigo', texto: 'resumo', url: URL_A })).toBe(`Artigo resumo ${URL_A}`);
    expect(texto({ url: URL_A, texto: 'resumo', titulo: 'Artigo' })).toBe(`Artigo resumo ${URL_A}`);
  });

  test('título igual à primeira linha do texto não repete', () => {
    expect(texto({ titulo: 'Artigo', texto: 'Artigo\nresumo', url: URL_A })).toBe(`Artigo resumo ${URL_A}`);
    expect(texto({ titulo: 'Artigo', texto: 'Artigo' })).toBe('Artigo');
  });

  test('título igual a outra linha do texto, ou só ao começo da primeira, repete', () => {
    expect(texto({ titulo: 'resumo', texto: 'Artigo\nresumo' })).toBe('resumo Artigo resumo');
    expect(texto({ titulo: 'Art', texto: 'Artigo' })).toBe('Art Artigo');
  });

  test('título sem texto', () => {
    expect(texto({ titulo: 'Artigo' })).toBe('Artigo');
    expect(texto({ titulo: 'Artigo', texto: '', url: URL_A })).toBe(`Artigo ${URL_A}`);
  });

  test('endereço dentro do texto não repete', () => {
    expect(texto({ texto: `veja ${URL_A}`, url: URL_A })).toBe(`veja ${URL_A}`);
    expect(texto({ texto: `veja ${URL_A} agora`, url: URL_A, titulo: 'T' })).toBe(`T veja ${URL_A} agora`);
  });

  test('endereço igual ao título não repete', () => {
    expect(texto({ titulo: URL_A, url: URL_A })).toBe(URL_A);
    expect(texto({ titulo: URL_A, texto: 'resumo', url: URL_A })).toBe(`${URL_A} resumo`);
  });

  test('endereço sozinho ou com texto que não o tem', () => {
    expect(texto({ url: URL_A })).toBe(URL_A);
    expect(texto({ texto: 'resumo', url: URL_A })).toBe(`resumo ${URL_A}`);
  });

  test('o endereço dentro do texto só vale depois da limpeza do texto', () => {
    expect(texto({ texto: `veja ${URL_A}\r\n`, url: URL_A })).toBe(`veja ${URL_A}`);
  });
});

describe('lerEntrada: limpeza e uma linha só', () => {
  test('controle sai, quebra e tab viram um espaço', () => {
    expect(texto({ texto: 'a\u0000b\r\n\tc' })).toBe('ab c');
  });

  test('\\r\\n e \\r valem uma quebra cada, e \\r sozinho não é controle a tirar', () => {
    expect(texto({ texto: 'a\r\nb' })).toBe('a b');
    expect(texto({ texto: 'a\rb' })).toBe('a b');
    expect(texto({ texto: 'a\r\rb' })).toBe('a b');
    expect(texto({ texto: 'a\n\nb' })).toBe('a b');
  });

  test('cada fronteira dos caracteres de controle', () => {
    expect(texto({ texto: 'a\u0000b' })).toBe('ab');
    expect(texto({ texto: 'a\u0008b' })).toBe('ab');
    expect(texto({ texto: 'a\u000bb' })).toBe('ab');
    expect(texto({ texto: 'a\u000cb' })).toBe('ab');
    expect(texto({ texto: 'a\u001fb' })).toBe('ab');
    expect(texto({ texto: 'a b' })).toBe('a b');
    expect(texto({ texto: 'a\u007fb' })).toBe('ab');
    expect(texto({ texto: 'a\u0080b' })).toBe('a\u0080b');
    expect(texto({ texto: 'a\u009fb' })).toBe('a\u009fb');
    expect(texto({ texto: 'a b' })).toBe('a b');
    expect(texto({ texto: 'a\t\tb' })).toBe('a b');
    expect(texto({ texto: 'a\tb' })).toBe('a b');
    expect(texto({ texto: 'a\nb' })).toBe('a b');
  });

  test('cada campo é limpo e aparado antes da montagem', () => {
    expect(texto({ titulo: '\u0000 T \u0001', texto: ' \n x \r\n', url: ' \u007f' + URL_A + '\t ' })).toBe(
      `T x ${URL_A}`,
    );
  });

  test('espaços em volta da quebra somem junto com ela; os de dentro da linha ficam', () => {
    expect(texto({ texto: 'a   \n   b' })).toBe('a b');
    expect(texto({ texto: 'a \t b' })).toBe('a b');
    expect(texto({ texto: 'a   b' })).toBe('a   b');
    expect(texto({ texto: 'a\n\n \n b' })).toBe('a b');
  });

  test('o texto pode ter acento, emoji e caractere fora do plano básico', () => {
    expect(texto({ texto: 'ação 😀 \u{1F600}' })).toBe('ação 😀 \u{1F600}');
  });

  test('metade de emoji solta não derruba nada', () => {
    expect(texto({ texto: 'a\uD83Db' })).toBe('a\uD83Db');
  });

  test('o título e o endereço também viram uma linha só', () => {
    expect(texto({ titulo: 'a\nb', url: 'u\tv' })).toBe('a b u v');
  });
});

describe('lerEntrada: o teto', () => {
  const palavras = (tamanho: number): string => 'palavra '.repeat(Math.ceil(tamanho / 8)).slice(0, tamanho);

  test('3000 caracteres: corta, termina em … e avisa', () => {
    const lido = lerEntrada({ texto: palavras(3000) });
    expect(lido?.cortado).toBe(true);
    expect(lido?.texto.endsWith('…')).toBe(true);
    expect(lido?.texto.length).toBeLessThanOrEqual(LIMITE_NOTAS);
  });

  test('corta em fim de palavra e deixa o … colado na última palavra', () => {
    const lido = lerEntrada({ texto: palavras(3000) });
    // 'palavra ' tem 8 caracteres: 249 palavras com espaço (1992) e a 250a sem ele (1999) + o ….
    expect(lido?.texto).toBe(`${'palavra '.repeat(249)}palavra…`);
    expect(lido?.texto.length).toBe(LIMITE_NOTAS);
  });

  test('no limite exato: não corta', () => {
    const exato = 'a'.repeat(LIMITE_NOTAS);
    expect(lerEntrada({ texto: exato })).toStrictEqual({ texto: exato, cortado: false });
  });

  test('um caractere acima do limite: corta e cabe no limite com o …', () => {
    const lido = lerEntrada({ texto: 'a'.repeat(LIMITE_NOTAS + 1) });
    expect(lido).toStrictEqual({ texto: `${'a'.repeat(LIMITE_NOTAS - 1)}…`, cortado: true });
    expect(lido?.texto.length).toBe(LIMITE_NOTAS);
  });

  test('palavra única maior que o limite é cortada no limite', () => {
    const lido = lerEntrada({ texto: 'x'.repeat(5000) });
    expect(lido?.texto).toBe(`${'x'.repeat(LIMITE_NOTAS - 1)}…`);
  });

  test('o limite cai dentro de uma palavra: ela sai inteira', () => {
    const corpo = `${'a '.repeat(997)}${'b'.repeat(20)}`;
    const lido = lerEntrada({ texto: corpo });
    expect(lido?.cortado).toBe(true);
    expect(lido?.texto).toBe(`${'a '.repeat(997).trimEnd()}…`);
  });

  test('nunca deixa metade de um emoji antes do …', () => {
    const lido = lerEntrada({ texto: `${'x'.repeat(LIMITE_NOTAS - 2)}😀😀😀` });
    expect(lido?.cortado).toBe(true);
    expect(lido?.texto).toBe(`${'x'.repeat(LIMITE_NOTAS - 2)}…`);
    expect(lido?.texto).not.toMatch(/[\uD800-\uDBFF]…$/);
  });

  test('o teto vale para a soma de título, texto e endereço', () => {
    const lido = lerEntrada({ titulo: 'T', texto: 'b '.repeat(900), url: URL_A.repeat(40) });
    expect(lido?.cortado).toBe(true);
    expect(lido?.texto.length).toBeLessThanOrEqual(LIMITE_NOTAS);
    expect(lido?.texto.startsWith('T b b ')).toBe(true);
  });

  test('o teto vale para o texto já em uma linha, não para o bruto', () => {
    const comQuebra = `${'a'.repeat(1000)}\n\n\n\n${'b'.repeat(997)}`;
    expect(comQuebra.length).toBeGreaterThan(LIMITE_NOTAS);
    expect(lerEntrada({ texto: comQuebra })).toStrictEqual({
      texto: `${'a'.repeat(1000)} ${'b'.repeat(997)}`,
      cortado: false,
    });
  });
});

describe('lerEntrada: propriedades', () => {
  const app = (): EstadoApp => sanearApp({ listas: [{ id: 'l1', nome: 'Casa' }] }, () => 'novo').estado;
  const campo = fc.oneof(fc.string({ unit: 'binary' }), fc.string(), fc.constantFrom('tarefa', 'ideia', 'problema'));
  const bruto = fc.record(
    { nova: campo, titulo: campo, texto: campo, url: campo },
    { requiredKeys: [] },
  ) as fc.Arbitrary<Record<string, string>>;

  test('para qualquer valor, não lança', () => {
    fc.assert(
      fc.property(fc.anything(), (valor) => {
        lerEntrada(valor);
      }),
    );
    fc.assert(
      fc.property(
        fc.anything({ withNullPrototype: true, withBigInt: true, withDate: true, withMap: true }),
        (valor) => {
          lerEntrada(valor);
        },
      ),
    );
    fc.assert(
      fc.property(fc.dictionary(fc.constantFrom(...CAMPOS_DE_ENTRADA), fc.anything()), (valor) => {
        lerEntrada(valor);
      }),
    );
  });

  test('o texto nunca passa de LIMITE_NOTAS, não tem quebra de linha nem controle e vem aparado', () => {
    fc.assert(
      fc.property(bruto, (valor) => {
        const lido = lerEntrada(valor);
        if (lido === null) return;
        expect(lido.texto.length).toBeLessThanOrEqual(LIMITE_NOTAS);
        expect(lido.texto).not.toMatch(/[\n\r\t]/);
        const codigos = Array.from({ length: lido.texto.length }, (_, i) => lido.texto.charCodeAt(i));
        expect(codigos.filter((c) => c < 32 || c === 127)).toEqual([]);
        expect(lido.texto).toBe(lido.texto.trim());
      }),
      { numRuns: 300 },
    );
  });

  test('texto longo: corta, termina em … e cabe no limite', () => {
    fc.assert(
      fc.property(fc.string({ minLength: LIMITE_NOTAS + 1, maxLength: 4000, unit: 'grapheme-ascii' }), (longo) => {
        const lido = lerEntrada({ texto: `x${longo}x` });
        expect(lido?.cortado).toBe(true);
        expect(lido?.texto.endsWith('…')).toBe(true);
        expect(lido?.texto.length).toBeLessThanOrEqual(LIMITE_NOTAS);
      }),
      { numRuns: 100 },
    );
  });

  test('com texto não vazio, o capturar de verdade aceita o texto numa lista reservada', () => {
    fc.assert(
      fc.property(bruto, (valor) => {
        const lido = lerEntrada(valor);
        if (lido === null || lido.texto === '') return;
        const antes = app();
        const depois = capturar(antes, { lista: LISTA_IDEIAS, id: 'id1', texto: lido.texto, agora: 1 });
        expect(depois).not.toBe(antes);
        expect(depois.tarefas).toHaveLength(1);
      }),
      { numRuns: 300 },
    );
  });

  test('texto vazio só sai com nova válida; nova inválida dá nulo', () => {
    fc.assert(
      fc.property(bruto, (valor) => {
        const lido = lerEntrada(valor);
        if (lido?.texto !== '') return;
        expect(['tarefa', 'ideia', 'problema']).toContain(valor['nova']);
        expect(lido.cortado).toBe(false);
      }),
      { numRuns: 300 },
    );
  });

  test('separarEntrada: o que sai do bruto não volta no resto e o resto relido não tem campo conhecido', () => {
    const chave = fc.oneof(fc.constantFrom(...CAMPOS_DE_ENTRADA, 'a', 'b'), fc.string({ maxLength: 6 }));
    fc.assert(
      fc.property(fc.array(fc.tuple(chave, fc.string({ unit: 'grapheme' })), { maxLength: 8 }), (lista) => {
        const { bruto: achado, resto } = separarEntrada(lista);
        const sobra = pares(resto).map(([k]) => k);
        for (const c of CAMPOS_DE_ENTRADA) expect(sobra).not.toContain(c);
        expect(resto === '' || resto.startsWith('?')).toBe(true);
        expect(achado === null).toBe(!lista.some(([k]) => (CAMPOS_DE_ENTRADA as readonly string[]).includes(k)));
      }),
      { numRuns: 200 },
    );
  });
});
