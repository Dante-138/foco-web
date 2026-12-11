// Entrada do site: carrega os dados, monta o layout e liga os alarmes.

import './estilo.css';
import { paraIso } from './nucleo/datas.ts';
import { carregar, gerarId, gravarPendentes, loja } from './dados/loja.ts';
import { iniciarLayout } from './layout.ts';
import { iniciarAlarmes } from './servicos/alarmes.ts';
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
  iniciarLayout(raiz, ctx);
  iniciarAlarmes(ctx);
  window.addEventListener('pagehide', () => {
    void gravarPendentes();
  });
}

void iniciar();
