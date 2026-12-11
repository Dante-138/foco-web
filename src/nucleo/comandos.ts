// Paleta de comandos (Ctrl+K): ir para uma seção ou criar algo com o texto digitado.
// Atalhos de prefixo: "t texto" cria tarefa, "h texto" tarefa para hoje, "n texto" nota.

export interface Destino {
  id: string;
  titulo: string;
}

export type TipoCriar = 'tarefa' | 'tarefa-hoje' | 'nota';
export type Resultado =
  { tipo: 'ir'; rotulo: string; destino: string } | { tipo: TipoCriar; rotulo: string; texto: string };

export const normalizar = (texto: string): string => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

const ROTULOS: Record<TipoCriar, string> = {
  tarefa: 'Criar tarefa',
  'tarefa-hoje': 'Criar tarefa para hoje',
  nota: 'Criar nota',
};

const criar = (tipo: TipoCriar, texto: string): Resultado => ({ tipo, rotulo: `${ROTULOS[tipo]}: ${texto}`, texto });

const tipoDoPrefixo = (letra: string): TipoCriar => {
  if (letra === 't') return 'tarefa';
  return letra === 'h' ? 'tarefa-hoje' : 'nota';
};

export function resultados(consulta: string, destinos: readonly Destino[]): Resultado[] {
  const bruto = consulta.trim();
  if (/^[thn]\s+\S/i.test(bruto)) return [criar(tipoDoPrefixo(bruto.charAt(0).toLowerCase()), bruto.slice(1).trim())];
  const busca = normalizar(bruto);
  const idas: Resultado[] = destinos
    .filter((d) => normalizar(d.titulo).includes(busca))
    .map((d) => ({ tipo: 'ir', rotulo: `Ir para ${d.titulo}`, destino: d.id }));
  if (busca === '') return idas;
  return [...idas, criar('tarefa', bruto), criar('tarefa-hoje', bruto), criar('nota', bruto)];
}
