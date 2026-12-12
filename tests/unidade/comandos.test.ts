import { describe, expect, it } from 'vitest';
import { normalizar, resultados } from '../../src/nucleo/comandos.ts';

const destinos = [
  { id: 'hoje', titulo: 'Hoje' },
  { id: 'habitos', titulo: 'Hábitos' },
  { id: 'notas', titulo: 'Notas' },
];

describe('comandos', () => {
  it('normaliza acento, caixa e espaço', () => {
    expect(normalizar('  Hábitos ')).toBe('habitos');
  });

  it('sem consulta, lista todas as seções', () => {
    expect(resultados('  ', destinos).map((r) => r.rotulo)).toEqual([
      'Ir para Hoje',
      'Ir para Hábitos',
      'Ir para Notas',
    ]);
  });

  it('com consulta, filtra sem acento e oferece criar com o texto', () => {
    expect(resultados('habi', destinos)).toEqual([
      { tipo: 'ir', rotulo: 'Ir para Hábitos', destino: 'habitos' },
      { tipo: 'tarefa', rotulo: 'Criar tarefa: habi', texto: 'habi' },
      { tipo: 'tarefa-hoje', rotulo: 'Criar tarefa para hoje: habi', texto: 'habi' },
      { tipo: 'nota', rotulo: 'Criar nota: habi', texto: 'habi' },
    ]);
  });

  it.each([
    ['t Pagar a conta', 'tarefa', 'Pagar a conta'],
    ['H  revisar PR', 'tarefa-hoje', 'revisar PR'],
    ['n ideia boa', 'nota', 'ideia boa'],
  ])('prefixo %j cria %s direto', (consulta, tipo, texto) => {
    expect(resultados(consulta, destinos)).toEqual([expect.objectContaining({ tipo, texto })]);
  });

  it('espaços nas pontas não entram no texto nem escondem o prefixo', () => {
    expect(resultados('  habi  ', destinos).map((r) => ('texto' in r ? r.texto : null))).toEqual([
      null,
      'habi',
      'habi',
      'habi',
    ]);
    expect(resultados('  t Pagar  ', destinos)).toEqual([
      { tipo: 'tarefa', rotulo: 'Criar tarefa: Pagar', texto: 'Pagar' },
    ]);
  });

  it('letra solta no meio do texto não vira prefixo', () => {
    expect(resultados('ler n livros', destinos).map((r) => r.rotulo)).toEqual([
      'Criar tarefa: ler n livros',
      'Criar tarefa para hoje: ler n livros',
      'Criar nota: ler n livros',
    ]);
  });

  it('letra sem espaço não é prefixo', () => {
    expect(resultados('notas', destinos)[0]).toEqual({ tipo: 'ir', rotulo: 'Ir para Notas', destino: 'notas' });
  });
});
