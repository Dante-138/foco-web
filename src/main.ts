// Entrada do site: carrega os dados, monta o layout e liga os alarmes.

import './estilo.css';
import { paraIso } from './nucleo/datas.ts';
import { carregar, gerarId, gravarPendentes, loja } from './dados/loja.ts';
import { armazenamentoPersistente } from './dados/armazem.ts';
import { iniciarLayout } from './layout.ts';
import { iniciarAlarmes } from './servicos/alarmes.ts';
import { lerEndereco, receberEntrada } from './servicos/entrada.ts';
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
  const endereco = lerEndereco();
  const voltaDoGoogle = capturarRetorno();
  const entrada = receberEntrada(endereco, voltaDoGoogle !== null);
  iniciarLayout(raiz, ctx);
  iniciarAlarmes(ctx);
  iniciarSincronia();
  if (voltaDoGoogle) aviso(voltaDoGoogle);
  if (entrada?.cortado) aviso('Texto longo: ficou só o começo');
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

// Site instalável e que abre sem internet. Com Trusted Types obrigatório, o endereço do service
// worker passa por uma política que só aceita o próprio sw.js. O navegador entrega um
// TrustedScriptURL, que o register aceita no lugar de string: o tipo abaixo declara só isso.
interface FabricaTT {
  createPolicy: (
    nome: string,
    regras: { createScriptURL: (url: string) => string },
  ) => {
    createScriptURL: (url: string) => string;
  };
}
declare global {
  interface Window {
    trustedTypes?: FabricaTT;
  }
}

function registrarServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const politica = window.trustedTypes?.createPolicy('foco-sw', {
      createScriptURL: (url) => {
        if (url !== './sw.js') throw new TypeError(`Service worker recusado: ${url}`);
        return url;
      },
    });
    const endereco = politica ? politica.createScriptURL('./sw.js') : './sw.js';
    navigator.serviceWorker.register(endereco).catch((erro: unknown) => {
      console.warn('Service worker não registrado', erro);
    });
  } catch (erro) {
    console.warn('Service worker não registrado', erro);
  }
}

void iniciar();
registrarServiceWorker();
