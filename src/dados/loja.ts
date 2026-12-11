// A loja guarda os dois estados do site em memória, avisa quem assina a cada mudança e
// grava no armazenamento logo depois (uma gravação por pausa de 300 ms).
//
//   app: o formato do app Foco (tarefas, hábitos, rotinas): vai e volta pela ponte
//   web: o que só o site tem (notas, agenda, diário, metas, alarmes, foco, visão)
//
// Toda mudança passa por mudarApp/mudarWeb com uma função pura do núcleo:
//   loja.mudarApp((e) => concluirTarefa(e, id, agora()))

import { estadoAppVazio, sanearApp, type EstadoApp } from '../nucleo/app-foco.ts';
import { estadoWebVazio, sanearWeb, type EstadoWeb } from '../nucleo/web.ts';
import { novoId } from '../nucleo/ids.ts';
import { gravar, ler } from './armazem.ts';

const CHAVE_APP = 'app';
const CHAVE_WEB = 'web';

export type Assinante = () => void;

export const gerarId = (): string => novoId(Math.random, Date.now());

let app: EstadoApp = estadoAppVazio(gerarId);
let web: EstadoWeb = estadoWebVazio();
const assinantes = new Set<Assinante>();
const pendentes = new Set<string>();
let espera: ReturnType<typeof setTimeout> | null = null;
let aoFalhar: (erro: unknown) => void = (erro) => {
  console.error('Falha ao gravar', erro);
};

function avisar(): void {
  for (const assinante of assinantes) assinante();
}

function agendarGravacao(chave: string): void {
  pendentes.add(chave);
  if (espera !== null) clearTimeout(espera);
  espera = setTimeout(() => {
    void gravarPendentes();
  }, 300);
}

// Outras abas do site abertas no mesmo navegador: cada gravação avisa as outras, que
// relêem a chave. Sem isso, a última aba a gravar apagaria o que a outra fez.
const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('foco-web');

export async function gravarPendentes(): Promise<void> {
  espera = null;
  const chaves = [...pendentes];
  pendentes.clear();
  for (const chave of chaves) {
    try {
      await gravar(chave, chave === CHAVE_APP ? app : web);
      canal?.postMessage(chave);
    } catch (erro) {
      // Continua pendente: a próxima mudança ou a saída da página tenta de novo.
      pendentes.add(chave);
      aoFalhar(erro);
    }
  }
}

async function relerDeOutraAba(chave: unknown): Promise<void> {
  // Mudança desta aba ainda não gravada vence: ela grava logo e avisa as outras.
  if (typeof chave !== 'string' || pendentes.has(chave)) return;
  const bruto = await ler(chave);
  if (bruto === undefined) return;
  if (chave === CHAVE_APP) app = sanearApp(bruto, gerarId).estado;
  else if (chave === CHAVE_WEB) web = sanearWeb(bruto);
  else return;
  avisar();
}

export const loja = {
  app: (): EstadoApp => app,
  web: (): EstadoWeb => web,

  mudarApp(mudanca: (estado: EstadoApp) => EstadoApp): void {
    const novo = mudanca(app);
    if (novo === app) return;
    app = novo;
    agendarGravacao(CHAVE_APP);
    avisar();
  },

  mudarWeb(mudanca: (estado: EstadoWeb) => EstadoWeb): void {
    const novo = mudanca(web);
    if (novo === web) return;
    web = novo;
    agendarGravacao(CHAVE_WEB);
    avisar();
  },

  // Troca o estado inteiro (importar backup). Grava logo depois, como toda mudança.
  substituirApp(estado: EstadoApp): void {
    app = estado;
    agendarGravacao(CHAVE_APP);
    avisar();
  },

  substituirWeb(estado: EstadoWeb): void {
    web = estado;
    agendarGravacao(CHAVE_WEB);
    avisar();
  },

  assinar(assinante: Assinante): () => void {
    assinantes.add(assinante);
    return () => {
      assinantes.delete(assinante);
    };
  },

  aoFalharGravacao(tratar: (erro: unknown) => void): void {
    aoFalhar = tratar;
  },
};

export async function carregar(): Promise<void> {
  const [brutoApp, brutoWeb] = await Promise.all([ler(CHAVE_APP), ler(CHAVE_WEB)]);
  if (brutoApp !== undefined) app = sanearApp(brutoApp, gerarId).estado;
  if (brutoWeb !== undefined) web = sanearWeb(brutoWeb);
  canal?.addEventListener('message', (evento) => {
    void relerDeOutraAba(evento.data);
  });
  avisar();
}
