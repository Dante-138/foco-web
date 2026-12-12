import { describe, expect, test } from 'vitest';
import {
  converterNotaKeep,
  idDaNotaKeep,
  juntarNotasKeep,
  lerArquivoKeep,
  LIMITE_BYTES_KEEP,
  textoResumoKeep,
  type ArquivoKeep,
} from '../../src/nucleo/importar-keep.ts';
import type { Nota } from '../../src/nucleo/web.ts';

const AGORA = 1_900_000_000_000;
const arq = (nome: string, dado: unknown): ArquivoKeep => ({ nome, conteudo: JSON.stringify(dado) });
const nota = (id: string, extra: Partial<Nota> = {}): Nota => ({
  id,
  titulo: 'x',
  texto: '',
  checklist: null,
  cor: 'padrao',
  fixada: false,
  arquivada: false,
  etiquetas: [],
  criadaEm: 1,
  editadaEm: 1,
  ...extra,
});

describe('idDaNotaKeep', () => {
  test('junta nome e criação', () => {
    expect(idDaNotaKeep('a.json', 5000)).toBe('keep:a.json:5000');
  });
  test('sem criação válida usa sem-data', () => {
    expect(idDaNotaKeep('a.json', undefined)).toBe('keep:a.json:sem-data');
    expect(idDaNotaKeep('a.json', Number.NaN)).toBe('keep:a.json:sem-data');
  });
});

describe('converterNotaKeep', () => {
  test('nota de texto completa', () => {
    const r = converterNotaKeep(
      'Ideia.json',
      {
        title: '  Ideia ',
        textContent: ' corpo\nlinha ',
        color: 'BLUE',
        isPinned: true,
        isArchived: true,
        labels: [{ name: ' Casa ' }, { name: 'casa' }, { name: '' }, { name: 3 }, 'x'],
        createdTimestampUsec: 1_700_000_000_123_456,
        userEditedTimestampUsec: 1_700_000_500_000_999,
      },
      AGORA,
    );
    expect(r).toEqual({
      tipo: 'nota',
      nota: {
        id: 'keep:Ideia.json:1700000000123456',
        titulo: 'Ideia',
        texto: 'corpo\nlinha',
        checklist: null,
        cor: 'azul',
        fixada: true,
        arquivada: true,
        etiquetas: ['Casa'],
        criadaEm: 1_700_000_000_123,
        editadaEm: 1_700_000_500_000,
      },
    });
  });

  test('checklist com ids por posição, ignora itens vazios e inválidos', () => {
    const r = converterNotaKeep(
      'L.json',
      {
        title: 'Compras',
        textContent: 'ignorado quando há lista',
        listContent: [
          { text: 'leite', isChecked: true },
          { text: '  ' },
          7,
          { text: 'pão' },
          { text: 'ovo', isChecked: 'sim' },
        ],
        createdTimestampUsec: 2000,
      },
      AGORA,
    );
    expect(r.tipo).toBe('nota');
    if (r.tipo !== 'nota') return;
    expect(r.nota.texto).toBe('');
    expect(r.nota.checklist).toEqual([
      { id: 'keep:L.json:2000:0', texto: 'leite', feito: true },
      { id: 'keep:L.json:2000:1', texto: 'pão', feito: false },
      { id: 'keep:L.json:2000:2', texto: 'ovo', feito: false },
    ]);
  });

  test.each([
    ['DEFAULT', 'padrao'],
    ['RED', 'vermelho'],
    ['ORANGE', 'laranja'],
    ['YELLOW', 'amarelo'],
    ['GREEN', 'verde'],
    ['TEAL', 'ciano'],
    ['BLUE', 'azul'],
    ['CERULEAN', 'azul'],
    ['PURPLE', 'roxo'],
    ['PINK', 'rosa'],
    ['BROWN', 'padrao'],
    ['GRAY', 'padrao'],
    ['OUTRA', 'padrao'],
    ['toString', 'padrao'],
    [42, 'padrao'],
    [undefined, 'padrao'],
  ])('cor %s vira %s', (cor, esperada) => {
    const r = converterNotaKeep('c.json', { title: 't', color: cor }, AGORA);
    expect(r.tipo === 'nota' && r.nota.cor).toBe(esperada);
  });

  test('sem datas: criação vira agora, edição acompanha a criação', () => {
    const r = converterNotaKeep('d.json', { title: 't', userEditedTimestampUsec: -1 }, AGORA);
    expect(r).toMatchObject({ tipo: 'nota', nota: { id: 'keep:d.json:sem-data', criadaEm: AGORA, editadaEm: AGORA } });
  });

  test('data zero é válida: vira 0 ms e entra no id', () => {
    const r = converterNotaKeep('z.json', { title: 't', createdTimestampUsec: 0, userEditedTimestampUsec: 0 }, AGORA);
    expect(r).toMatchObject({ tipo: 'nota', nota: { id: 'keep:z.json:0', criadaEm: 0, editadaEm: 0 } });
  });

  test.each([
    ['texto numérico', '5000'],
    ['nulo', null],
    ['booleano', true],
    ['infinito', Number.POSITIVE_INFINITY],
    ['NaN', Number.NaN],
  ])('data %s não vale: usa agora e id sem-data', (_nome, valor) => {
    const r = converterNotaKeep(
      'i.json',
      { title: 't', createdTimestampUsec: valor, userEditedTimestampUsec: valor },
      AGORA,
    );
    expect(r).toMatchObject({
      tipo: 'nota',
      nota: { id: 'keep:i.json:sem-data', criadaEm: AGORA, editadaEm: AGORA },
    });
  });

  test('data negativa não vira milissegundos, mas continua no id', () => {
    const r = converterNotaKeep(
      'n.json',
      { title: 't', createdTimestampUsec: -5000, userEditedTimestampUsec: -5000 },
      AGORA,
    );
    expect(r).toMatchObject({
      tipo: 'nota',
      nota: { id: 'keep:n.json:-5000', criadaEm: AGORA, editadaEm: AGORA },
    });
  });

  test('data de edição inválida acompanha a criação válida', () => {
    const r = converterNotaKeep(
      'e.json',
      { title: 't', createdTimestampUsec: 7000, userEditedTimestampUsec: '9' },
      AGORA,
    );
    expect(r).toMatchObject({ tipo: 'nota', nota: { criadaEm: 7, editadaEm: 7 } });
  });

  test('título vazio com lista de itens ainda é uma nota', () => {
    const r = converterNotaKeep('l.json', { listContent: [{ text: 'a' }] }, AGORA);
    expect(r).toMatchObject({ tipo: 'nota', nota: { titulo: '', texto: '', checklist: [{ texto: 'a' }] } });
  });

  test('etiqueta com espaços repetidos vira um espaço só', () => {
    const r = converterNotaKeep('t.json', { title: 't', labels: [{ name: '  Casa \t  grande  ' }] }, AGORA);
    expect(r).toMatchObject({ tipo: 'nota', nota: { etiquetas: ['Casa grande'] } });
  });

  test('campos de tipo errado caem nos padrões', () => {
    const r = converterNotaKeep(
      'e.json',
      { title: 5, textContent: 'ok', isPinned: 'true', isArchived: 1, labels: 'x', listContent: 'x' },
      AGORA,
    );
    expect(r).toMatchObject({
      tipo: 'nota',
      nota: { titulo: '', texto: 'ok', fixada: false, arquivada: false, etiquetas: [], checklist: null },
    });
  });

  test('lixeira e nota vazia são ignoradas', () => {
    expect(converterNotaKeep('t.json', { title: 'a', isTrashed: true }, AGORA)).toEqual({ tipo: 'ignorada' });
    expect(converterNotaKeep('v.json', { title: ' ', textContent: '', listContent: [{ text: '' }] }, AGORA)).toEqual({
      tipo: 'ignorada',
    });
  });

  test.each([[null], [[]], ['texto'], [3], [undefined]])('valor %j que não é objeto é erro', (valor) => {
    expect(converterNotaKeep('z.json', valor, AGORA)).toEqual({ tipo: 'erro' });
  });
});

describe('juntarNotasKeep', () => {
  test('nota nova entra no fim sem mexer nas atuais', () => {
    const atuais = [nota('a'), nota('b')];
    const r = juntarNotasKeep(atuais, [arq('n.json', { title: 'N', createdTimestampUsec: 1000 })], AGORA);
    expect(r.resumo).toEqual({ novas: 1, atualizadas: 0, mantidas: 0, ignoradas: 0, erros: 0 });
    expect(r.notas.map((n) => n.id)).toEqual(['a', 'b', 'keep:n.json:1000']);
    expect(atuais).toHaveLength(2);
  });

  test('importar de novo atualiza no lugar e não duplica', () => {
    const primeira = juntarNotasKeep([nota('a')], [arq('n.json', { title: 'V1', createdTimestampUsec: 1000 })], AGORA);
    const segunda = juntarNotasKeep(
      [...primeira.notas, nota('z')],
      [arq('n.json', { title: 'V2', createdTimestampUsec: 1000 })],
      AGORA,
    );
    expect(segunda.resumo).toEqual({ novas: 0, atualizadas: 1, mantidas: 0, ignoradas: 0, erros: 0 });
    expect(segunda.notas.map((n) => [n.id, n.titulo])).toEqual([
      ['a', 'x'],
      ['keep:n.json:1000', 'V2'],
      ['z', 'x'],
    ]);
  });

  test('conta ignoradas, repetidas no lote e erros sem lançar exceção', () => {
    const r = juntarNotasKeep(
      [],
      [
        arq('ok.json', { title: 'ok', createdTimestampUsec: 1 }),
        arq('ok.json', { title: 'outra', createdTimestampUsec: 1 }),
        arq('lixo.json', { title: 'l', isTrashed: true }),
        { nome: 'quebrado.json', conteudo: '{nao e json' },
        arq('lista.json', [1, 2]),
        arq('nulo.json', null),
      ],
      AGORA,
    );
    expect(r.resumo).toEqual({ novas: 1, atualizadas: 0, mantidas: 0, ignoradas: 2, erros: 3 });
    expect(r.notas).toHaveLength(1);
    expect(r.notas[0]?.titulo).toBe('ok');
  });

  describe('nota editada no site depois da importação', () => {
    const importar = (editadaLocal: number, editadaKeep: number) => {
      const atual = nota('keep:n.json:1000', { titulo: 'Editada aqui', editadaEm: editadaLocal });
      const arquivo = arq('n.json', {
        title: 'Do Keep',
        createdTimestampUsec: 1000,
        userEditedTimestampUsec: editadaKeep * 1000,
      });
      return juntarNotasKeep([nota('a'), atual, nota('z')], [arquivo], AGORA);
    };

    test('edição local mais recente fica como está e conta como mantida', () => {
      const r = importar(5000, 4999);
      expect(r.resumo).toEqual({ novas: 0, atualizadas: 0, mantidas: 1, ignoradas: 0, erros: 0 });
      expect(r.notas.map((n) => [n.id, n.titulo, n.editadaEm])).toEqual([
        ['a', 'x', 1],
        ['keep:n.json:1000', 'Editada aqui', 5000],
        ['z', 'x', 1],
      ]);
    });

    test('no mesmo instante a nota é atualizada (não houve edição local)', () => {
      const r = importar(5000, 5000);
      expect(r.resumo).toEqual({ novas: 0, atualizadas: 1, mantidas: 0, ignoradas: 0, erros: 0 });
      expect(r.notas.map((n) => [n.id, n.titulo])).toEqual([
        ['a', 'x'],
        ['keep:n.json:1000', 'Do Keep'],
        ['z', 'x'],
      ]);
    });

    test('Keep mais recente que o site atualiza a nota', () => {
      const r = importar(5000, 5001);
      expect(r.resumo).toEqual({ novas: 0, atualizadas: 1, mantidas: 0, ignoradas: 0, erros: 0 });
      expect(r.notas[1]).toMatchObject({ titulo: 'Do Keep', editadaEm: 5001 });
    });

    test('num lote misto cada nota segue a sua regra e as novas entram no fim', () => {
      const atuais = [
        nota('keep:a.json:1000', { titulo: 'A local', editadaEm: 9000 }),
        nota('keep:b.json:2000', { titulo: 'B velha', editadaEm: 2 }),
      ];
      const r = juntarNotasKeep(
        atuais,
        [
          arq('a.json', { title: 'A keep', createdTimestampUsec: 1000, userEditedTimestampUsec: 3000 }),
          arq('b.json', { title: 'B keep', createdTimestampUsec: 2000, userEditedTimestampUsec: 3000 }),
          arq('c.json', { title: 'C keep', createdTimestampUsec: 3000 }),
        ],
        AGORA,
      );
      expect(r.resumo).toEqual({ novas: 1, atualizadas: 1, mantidas: 1, ignoradas: 0, erros: 0 });
      expect(r.notas.map((n) => n.titulo)).toEqual(['A local', 'B keep', 'C keep']);
      expect(atuais.map((n) => n.titulo)).toEqual(['A local', 'B velha']);
    });
  });

  test('conteúdo vazio (arquivo recusado ou ilegível) conta como erro', () => {
    const r = juntarNotasKeep([], [{ nome: 'grande.json', conteudo: '' }], AGORA);
    expect(r.resumo).toEqual({ novas: 0, atualizadas: 0, mantidas: 0, ignoradas: 0, erros: 1 });
    expect(r.notas).toEqual([]);
  });

  test('lote vazio devolve as atuais', () => {
    const atuais = [nota('a')];
    const r = juntarNotasKeep(atuais, [], AGORA);
    expect(r.notas).toEqual(atuais);
    expect(r.resumo).toEqual({ novas: 0, atualizadas: 0, mantidas: 0, ignoradas: 0, erros: 0 });
  });
});

describe('lerArquivoKeep', () => {
  test('lê o conteúdo de arquivo dentro do teto, inclusive no limite exato', async () => {
    await expect(lerArquivoKeep('a.json', 10, () => Promise.resolve('{"a":1}'))).resolves.toEqual({
      nome: 'a.json',
      conteudo: '{"a":1}',
    });
    await expect(lerArquivoKeep('b.json', LIMITE_BYTES_KEEP, () => Promise.resolve('{}'))).resolves.toEqual({
      nome: 'b.json',
      conteudo: '{}',
    });
  });

  test('acima do teto nem lê o arquivo e devolve conteúdo vazio', async () => {
    let leituras = 0;
    const r = await lerArquivoKeep('enorme.json', LIMITE_BYTES_KEEP + 1, () => {
      leituras += 1;
      return Promise.resolve('{}');
    });
    expect(r).toEqual({ nome: 'enorme.json', conteudo: '' });
    expect(leituras).toBe(0);
  });

  test('falha na leitura não lança: devolve conteúdo vazio', async () => {
    await expect(lerArquivoKeep('x.json', 5, () => Promise.reject(new Error('sem acesso')))).resolves.toEqual({
      nome: 'x.json',
      conteudo: '',
    });
  });

  test('o teto é de 1 MiB', () => {
    expect(LIMITE_BYTES_KEEP).toBe(1024 * 1024);
  });
});

describe('textoResumoKeep', () => {
  test('com mantidas mostra o trecho entre atualizadas e ignoradas', () => {
    expect(textoResumoKeep({ novas: 1, atualizadas: 2, mantidas: 3, ignoradas: 4, erros: 5 })).toBe(
      '1 novas, 2 atualizadas, 3 mantidas, 4 ignoradas, 5 com erro',
    );
  });
  test('sem erros omite o trecho de erro', () => {
    expect(textoResumoKeep({ novas: 3, atualizadas: 1, mantidas: 0, ignoradas: 2, erros: 0 })).toBe(
      '3 novas, 1 atualizadas, 2 ignoradas',
    );
  });
  test('com erros acrescenta', () => {
    expect(textoResumoKeep({ novas: 0, atualizadas: 0, mantidas: 0, ignoradas: 0, erros: 4 })).toBe(
      '0 novas, 0 atualizadas, 0 ignoradas, 4 com erro',
    );
  });
});
