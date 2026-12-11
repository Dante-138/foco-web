// A loja guarda os dois estados do site em memória, avisa quem assina a cada mudança e
// grava no armazenamento logo depois (uma gravação por pausa de 300 ms).
//
//   app: o formato do app Foco (tarefas, hábitos, rotinas): vai e volta pela ponte
//   web: o que só o site tem (notas, agenda, diário, metas, alarmes, foco, visão)
//
// Toda mudança passa por mudarApp/mudarWeb com uma função pura do núcleo:
//   loja.mudarApp((e) => concluirTarefa(e, id, agora()))

import { estadoAppVazio, planoApp, sanearApp, type EstadoApp } from '../nucleo/app-foco.ts';
import {
  ESQUEMA_APP,
  ESQUEMA_WEB,
  carimbar,
  pedacos,
  type Carimbos,
  type Copia,
  type Pedacos,
} from '../nucleo/sincronia.ts';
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

// Sincronia: os pedaços do último estado gravado e o carimbo de cada um. Cada gravação compara
// os pedaços de antes e de depois e carimba o que mudou com a hora (ver nucleo/sincronia.ts).
export type Qual = 'app' | 'web';
const pedacosDe = (qual: Qual): Pedacos =>
  qual === 'app' ? pedacos(planoApp(app), ESQUEMA_APP) : pedacos({ ...web }, ESQUEMA_WEB);
const base: Record<Qual, Pedacos> = { app: new Map(), web: new Map() };
const carimbos: Record<Qual, Carimbos> = { app: {}, web: {} };
const chaveCarimbos = (qual: Qual): string => `carimbos:${qual}`;
let aoMudarLocal: () => void = () => undefined;

async function carimbarEGravar(qual: Qual): Promise<void> {
  const depois = pedacosDe(qual);
  carimbos[qual] = carimbar(carimbos[qual], base[qual], depois, Date.now());
  base[qual] = depois;
  await gravar(chaveCarimbos(qual), carimbos[qual]);
}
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
      await carimbarEGravar(chave === CHAVE_APP ? 'app' : 'web');
      canal?.postMessage(chave);
      aoMudarLocal();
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
  const qual: Qual = chave === CHAVE_APP ? 'app' : 'web';
  base[qual] = pedacosDe(qual);
  const lidos = await ler(chaveCarimbos(qual));
  if (lidos && typeof lidos === 'object') carimbos[qual] = lidos as Carimbos;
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

  // Sincronia: a cópia local (pedaços e carimbos) e a aplicação do resultado da junção, que
  // não carimba de novo (os carimbos já vêm da junção).
  copia(qual: Qual): Copia {
    return { pedacos: base[qual], carimbos: carimbos[qual] };
  },

  plano(qual: Qual): Record<string, unknown> {
    return qual === 'app' ? planoApp(app) : { ...web };
  },

  async aplicarSincronia(qual: Qual, estado: EstadoApp | EstadoWeb, novos: Carimbos): Promise<void> {
    if (qual === 'app') app = estado as EstadoApp;
    else web = estado as EstadoWeb;
    base[qual] = pedacosDe(qual);
    carimbos[qual] = novos;
    await gravar(qual === 'app' ? CHAVE_APP : CHAVE_WEB, qual === 'app' ? app : web);
    await gravar(chaveCarimbos(qual), novos);
    canal?.postMessage(qual === 'app' ? CHAVE_APP : CHAVE_WEB);
    avisar();
  },

  aoMudarLocal(tratar: () => void): void {
    aoMudarLocal = tratar;
  },
};

export async function carregar(): Promise<void> {
  const [brutoApp, brutoWeb] = await Promise.all([ler(CHAVE_APP), ler(CHAVE_WEB)]);
  if (brutoApp !== undefined) app = sanearApp(brutoApp, gerarId).estado;
  if (brutoWeb !== undefined) web = sanearWeb(brutoWeb);
  const [cApp, cWeb] = await Promise.all([ler(chaveCarimbos('app')), ler(chaveCarimbos('web'))]);
  if (cApp && typeof cApp === 'object') carimbos.app = cApp as Carimbos;
  if (cWeb && typeof cWeb === 'object') carimbos.web = cWeb as Carimbos;
  base.app = pedacosDe('app');
  base.web = pedacosDe('web');
  canal?.addEventListener('message', (evento) => {
    void relerDeOutraAba(evento.data);
  });
  avisar();
}
