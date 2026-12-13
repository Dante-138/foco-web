// Entrada de fora (compartilhar do sistema e atalhos do site instalado): lê os campos do
// endereço na carga da página, limpa o endereço e guarda o texto até a barra de captura da tela
// Hoje ser montada. Nada é gravado aqui: a pessoa escolhe Ideia, Tarefa ou Problema na barra.
// A regra do texto está em src/nucleo/entrada.ts.

import { lerEntrada, separarEntrada, type Entrada, type EntradaBruta } from '../nucleo/entrada.ts';

export interface EnderecoDeEntrada {
  bruto: EntradaBruta | null;
  resto: string;
}

// O texto que a barra de captura ainda não recebeu (vazio: só o foco).
let pendente: string | null = null;

// Lê os campos de entrada da busca do endereço. Tem que rodar antes de `capturarRetorno`, que
// troca o endereço inteiro quando a página é a volta de um login.
export function lerEndereco(): EnderecoDeEntrada {
  return separarEntrada([...new URLSearchParams(location.search)]);
}

// Tira os campos conhecidos do endereço, mesmo quando a entrada não vale (recarregar não tenta
// de novo), e guarda o texto para a barra de captura. Entrada válida abre a tela Hoje; entrada
// que não vale deixa o hash como veio. Volta de login: a entrada é descartada e o endereço fica
// como o login deixou.
export function receberEntrada(endereco: EnderecoDeEntrada, voltaDeLogin: boolean): Entrada | null {
  if (endereco.bruto === null || voltaDeLogin) return null;
  const entrada = lerEntrada(endereco.bruto);
  const hash = entrada ? '#hoje' : location.hash;
  history.replaceState(history.state, '', `${location.pathname}${endereco.resto}${hash}`);
  pendente = entrada ? entrada.texto : null;
  return entrada;
}

// A barra de captura pega o texto uma vez: as montagens seguintes recebem nulo.
export function tomarEntrada(): string | null {
  const texto = pendente;
  pendente = null;
  return texto;
}
