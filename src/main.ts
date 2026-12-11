// Entrada do site: carrega os dados, monta o layout e liga os alarmes.

import './estilo.css';
import { paraIso } from './nucleo/datas.ts';
import { carregar, gerarId, gravarPendentes, loja } from './dados/loja.ts';
import { armazenamentoPersistente } from './dados/armazem.ts';
import { iniciarLayout } from './layout.ts';
import { iniciarAlarmes } from './servicos/alarmes.ts';
import { capturarRetorno } from './servicos/google.ts';
import { iniciarSincronia } from './servicos/sincronia.ts';
import { aviso } from './ui/componentes.ts';
import type { Contexto } from './telas/tipos.ts';

const ctx: Contexto = {
  hoje: () => {
    const agora = new Date();
    return paraIso(agora.getFullYear(), agora.getMonth() + 1, agora.getDate());
  },
  agora: () => Date.now(),
  gerarId,
  navegar: (rota) => {
    location.hash = rota;
  },
};

async function iniciar(): Promise<void> {
  const raiz = document.getElementById('app');
  if (!raiz) throw new Error('Elemento #app ausente');
  loja.aoFalharGravacao(() => {
    aviso('Não consegui salvar no navegador. Exporte um backup em "Ponte com o app".');
  });
  await carregar();
  const voltaDoGoogle = capturarRetorno();
  iniciarLayout(raiz, ctx);
  iniciarAlarmes(ctx);
  iniciarSincronia();
  if (voltaDoGoogle) aviso(voltaDoGoogle);
  // Grava o pendente ao esconder a aba (mais confiável que pagehide no celular) e ao sair.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void gravarPendentes();
  });
  window.addEventListener('pagehide', () => {
    void gravarPendentes();
  });
  if (!(await armazenamentoPersistente())) {
    aviso('Este navegador não está guardando os dados: eles somem ao fechar. Exporte um backup na Ponte.');
  }
}

void iniciar();
