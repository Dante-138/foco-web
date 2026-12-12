import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import {
  DIAS_CURTOS,
  NOMES_DIAS,
  NOMES_MESES,
  diaDaSemana,
  diasDaSemanaDe,
  diferencaDias,
  ehDataIso,
  ehHora,
  formatarCurto,
  formatarLongo,
  gradeDoMes,
  horaDeMinutos,
  inicioDaSemana,
  mesDe,
  minutosDoDia,
  paraIso,
  rotuloRelativo,
  semanaIso,
  somarDias,
} from '../../src/nucleo/datas.ts';

describe('constantes', () => {
  test('nomes de dias e meses', () => {
    expect(NOMES_DIAS).toHaveLength(7);
    expect(NOMES_DIAS[0]).toBe('domingo');
    expect(NOMES_DIAS[6]).toBe('sábado');
    expect(DIAS_CURTOS).toEqual(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']);
    expect(NOMES_MESES).toHaveLength(12);
    expect(NOMES_MESES[0]).toBe('janeiro');
    expect(NOMES_MESES[11]).toBe('dezembro');
  });
});

describe('paraIso', () => {
  test('completa com zeros', () => {
    expect(paraIso(2026, 3, 7)).toBe('2026-03-07');
    expect(paraIso(999, 12, 31)).toBe('0999-12-31');
    expect(paraIso(2026, 12, 10)).toBe('2026-12-10');
  });
});

describe('ehDataIso', () => {
  test.each(['2026-12-10', '2024-02-29', '2000-02-29', '2026-01-31', '2026-12-31'])('aceita %s', (v) => {
    expect(ehDataIso(v)).toBe(true);
  });

  test.each([
    '2026-02-30',
    '2026-02-29',
    '1900-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-12-00',
    '2026-12-32',
    '2026-04-31',
    '2026-1-01',
    '2026-12-1',
    '26-12-10',
    '2026/12/10',
    ' 2026-12-10',
    '2026-12-10 ',
    '2026-12-10T00:00',
    'abcd-ef-gh',
    '',
  ])('recusa %j', (v) => {
    expect(ehDataIso(v)).toBe(false);
  });

  test.each([20261210, null, undefined, {}, [], true, new Date(0), ['2026-12-10']])('recusa não texto %j', (v) => {
    expect(ehDataIso(v)).toBe(false);
  });
});

describe('ehHora', () => {
  test.each(['00:00', '09:05', '12:30', '23:59', '19:00', '00:59', '23:00'])('aceita %s', (v) => {
    expect(ehHora(v)).toBe(true);
  });

  test.each(['24:00', '23:60', '9:00', '09:5', '0900', '09:00:00', ' 09:00', '09:00 ', '99:99', 'ab:cd', '', '24:59'])(
    'recusa %j',
    (v) => {
      expect(ehHora(v)).toBe(false);
    },
  );

  test.each([900, null, undefined, {}, [], false, ['09:00']])('recusa não texto %j', (v) => {
    expect(ehHora(v)).toBe(false);
  });
});

describe('somarDias e diferencaDias', () => {
  test('soma, vira mês, ano e bissexto', () => {
    expect(somarDias('2026-12-10', 0)).toBe('2026-12-10');
    expect(somarDias('2026-12-10', 1)).toBe('2026-12-11');
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(somarDias('2027-01-01', -1)).toBe('2026-12-31');
    expect(somarDias('2024-02-28', 1)).toBe('2024-02-29');
    expect(somarDias('2024-02-29', 1)).toBe('2024-03-01');
    expect(somarDias('2026-02-28', 1)).toBe('2026-03-01');
    expect(somarDias('2026-12-10', 365)).toBe('2027-12-10');
    expect(somarDias('2026-12-10', -10)).toBe('2026-11-30');
  });

  test('diferença com sinal', () => {
    expect(diferencaDias('2026-12-10', '2026-12-10')).toBe(0);
    expect(diferencaDias('2026-12-10', '2026-12-13')).toBe(3);
    expect(diferencaDias('2026-12-13', '2026-12-10')).toBe(-3);
    expect(diferencaDias('2026-12-31', '2027-01-01')).toBe(1);
    expect(diferencaDias('2024-01-01', '2025-01-01')).toBe(366);
    expect(diferencaDias('2026-01-01', '2027-01-01')).toBe(365);
  });

  test('não sofre com horário de verão (UTC)', () => {
    expect(diferencaDias('2018-11-03', '2018-11-05')).toBe(2);
    expect(diferencaDias('2018-02-15', '2018-02-20')).toBe(5);
    expect(somarDias('2018-11-03', 1)).toBe('2018-11-04');
    expect(somarDias('2018-02-17', 1)).toBe('2018-02-18');
  });

  const diaArb = fc
    .date({ min: new Date('1990-01-01T00:00:00Z'), max: new Date('2060-12-31T00:00:00Z'), noInvalidDate: true })
    .map((d) => paraIso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()));

  test('propriedade: diferencaDias(d, somarDias(d, n)) === n', () => {
    fc.assert(
      fc.property(diaArb, fc.integer({ min: -20000, max: 20000 }), (d, n) => {
        const r = somarDias(d, n);
        expect(ehDataIso(r)).toBe(true);
        expect(diferencaDias(d, r)).toBe(n);
        expect(somarDias(r, -n)).toBe(d);
      }),
    );
  });
});

describe('diaDaSemana', () => {
  test('0 = domingo ... 6 = sábado', () => {
    expect(diaDaSemana('2026-12-06')).toBe(0);
    expect(diaDaSemana('2026-12-07')).toBe(1);
    expect(diaDaSemana('2026-12-10')).toBe(4);
    expect(diaDaSemana('2026-12-12')).toBe(6);
    expect(diaDaSemana('2000-01-01')).toBe(6);
  });
});

describe('inicioDaSemana e diasDaSemanaDe', () => {
  test('domingo volta para a segunda anterior', () => {
    expect(inicioDaSemana('2026-12-13')).toBe('2026-12-07');
  });

  test('segunda fica nela mesma e os outros dias voltam', () => {
    expect(inicioDaSemana('2026-12-07')).toBe('2026-12-07');
    expect(inicioDaSemana('2026-12-08')).toBe('2026-12-07');
    expect(inicioDaSemana('2026-12-10')).toBe('2026-12-07');
    expect(inicioDaSemana('2026-12-12')).toBe('2026-12-07');
  });

  test('atravessa a virada de ano', () => {
    expect(inicioDaSemana('2027-01-01')).toBe('2026-12-28');
  });

  test('os sete dias da semana, de segunda a domingo', () => {
    expect(diasDaSemanaDe('2026-12-10')).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ]);
    expect(diasDaSemanaDe('2026-12-13')).toEqual(diasDaSemanaDe('2026-12-07'));
  });
});

describe('gradeDoMes', () => {
  test('42 dias a partir da segunda da semana do dia 1', () => {
    const g = gradeDoMes(2026, 12);
    expect(g).toHaveLength(42);
    expect(g[0]).toBe('2026-11-30');
    expect(g[1]).toBe('2026-12-01');
    expect(g[41]).toBe('2027-01-10');
    expect(g.every((d) => ehDataIso(d))).toBe(true);
    expect(diaDaSemana(g[0] ?? '')).toBe(1);
  });

  test('mês que começa na segunda não recua', () => {
    const g = gradeDoMes(2026, 6);
    expect(g[0]).toBe('2026-06-01');
    expect(g[41]).toBe('2026-07-12');
  });

  test('mês que começa no domingo recua seis dias', () => {
    expect(gradeDoMes(2026, 2)[0]).toBe('2026-01-26');
  });

  test('janeiro usa o mês 1', () => {
    const g = gradeDoMes(2027, 1);
    expect(g[0]).toBe('2026-12-28');
    expect(g[4]).toBe('2027-01-01');
  });
});

describe('mesDe', () => {
  test('ano e mês numéricos', () => {
    expect(mesDe('2026-12-10')).toEqual({ ano: 2026, mes: 12 });
    expect(mesDe('2027-01-31')).toEqual({ ano: 2027, mes: 1 });
  });
});

describe('formatarCurto e formatarLongo', () => {
  test('curto', () => {
    expect(formatarCurto('2026-12-10')).toBe('qui, 10/12');
    expect(formatarCurto('2026-12-06')).toBe('dom, 06/12');
    expect(formatarCurto('2026-12-12')).toBe('sáb, 12/12');
  });

  test('longo', () => {
    expect(formatarLongo('2026-12-10')).toBe('quinta-feira, 10 de dezembro');
    expect(formatarLongo('2026-03-01')).toBe('domingo, 1 de março');
    expect(formatarLongo('2027-01-04')).toBe('segunda-feira, 4 de janeiro');
  });
});

describe('formatação com entrada inválida', () => {
  test('curto: data inválida vira texto vazio', () => {
    expect(formatarCurto('x')).toBe('');
    expect(formatarCurto('abcd-01-05')).toBe('');
    expect(formatarCurto('2026-02-30')).toBe('');
  });

  test('longo: data inválida vira texto vazio', () => {
    expect(formatarLongo('x')).toBe('');
    expect(formatarLongo('abcd-01-05')).toBe('');
    expect(formatarLongo('2026-13-10')).toBe('');
  });
});

describe('anos de 0 a 99', () => {
  test('são datas válidas e as contas não pulam para 19xx', () => {
    expect(ehDataIso('0001-01-01')).toBe(true);
    expect(ehDataIso('0050-02-29')).toBe(false);
    expect(ehDataIso('0048-02-29')).toBe(true);
    expect(somarDias('0050-01-01', 0)).toBe('0050-01-01');
    expect(somarDias('0099-12-31', 1)).toBe('0100-01-01');
    expect(diferencaDias('0050-01-01', '0051-01-01')).toBe(365);
  });
});

describe('rotuloRelativo', () => {
  const hoje = '2026-12-10';
  test('Hoje, Amanhã, Ontem e data curta', () => {
    expect(rotuloRelativo('2026-12-10', hoje)).toBe('Hoje');
    expect(rotuloRelativo('2026-12-11', hoje)).toBe('Amanhã');
    expect(rotuloRelativo('2026-12-09', hoje)).toBe('Ontem');
    expect(rotuloRelativo('2026-12-12', hoje)).toBe('sáb, 12/12');
    expect(rotuloRelativo('2026-12-08', hoje)).toBe('ter, 08/12');
  });
});

describe('minutosDoDia e horaDeMinutos', () => {
  test('minutos desde a meia-noite', () => {
    expect(minutosDoDia('00:00')).toBe(0);
    expect(minutosDoDia('01:30')).toBe(90);
    expect(minutosDoDia('23:59')).toBe(1439);
  });

  test('hora a partir de minutos', () => {
    expect(horaDeMinutos(0)).toBe('00:00');
    expect(horaDeMinutos(5)).toBe('00:05');
    expect(horaDeMinutos(90)).toBe('01:30');
    expect(horaDeMinutos(1439)).toBe('23:59');
  });

  test('negativo e acima de 1440 dão a volta', () => {
    expect(horaDeMinutos(1440)).toBe('00:00');
    expect(horaDeMinutos(1500)).toBe('01:00');
    expect(horaDeMinutos(2880 + 61)).toBe('01:01');
    expect(horaDeMinutos(-1)).toBe('23:59');
    expect(horaDeMinutos(-60)).toBe('23:00');
    expect(horaDeMinutos(-1441)).toBe('23:59');
  });

  test('fração é truncada', () => {
    expect(horaDeMinutos(90.9)).toBe('01:30');
    expect(horaDeMinutos(-0.5)).toBe('00:00');
  });

  test('propriedade: ida e volta com a hora', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1439 }), (m) => {
        expect(minutosDoDia(horaDeMinutos(m))).toBe(m);
      }),
    );
  });
});

describe('semanaIso', () => {
  test.each([
    ['2026-12-10', '2026-W50'],
    ['2026-12-28', '2026-W53'],
    ['2026-12-31', '2026-W53'],
    ['2027-01-01', '2026-W53'],
    ['2027-01-03', '2026-W53'],
    ['2027-01-04', '2027-W01'],
    ['2021-01-03', '2020-W53'],
    ['2020-12-31', '2020-W53'],
    ['2021-01-04', '2021-W01'],
    ['2024-12-30', '2025-W01'],
    ['2026-01-01', '2026-W01'],
    ['2026-01-05', '2026-W02'],
  ])('%s fica em %s', (dia, semana) => {
    expect(semanaIso(dia)).toBe(semana);
  });
});
