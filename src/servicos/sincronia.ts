// Sincronia automática pelo Firebase: junta os dados deste navegador com os do documento na conta
// (nucleo/sincronia.ts) e grava o resultado dos dois lados.
//   foco-sync  dados do app (o mesmo documento que o app do celular lê e grava)
//   foco-web   dados que só o site tem
// Roda ao abrir o site, a cada 5 minutos, 15 s depois de cada mudança e ao voltar para a aba.

import { MENSAGENS, mensagemIlegivel } from '../nucleo/firebase.ts';
import { sanearApp } from '../nucleo/app-foco.ts';
import { sanearWeb } from '../nucleo/web.ts';
import { ESQUEMA_APP, ESQUEMA_WEB, deArquivo, iguais, mesclar, paraArquivo, remontar } from '../nucleo/sincronia.ts';
import { gerarId, gravarPendentes, loja, type Qual } from '../dados/loja.ts';
import { ErroFirebase, ErroSaiu, firebaseConfigurado, gravarArquivo, lerArquivo, sessaoAtual } from './firebase.ts';

const ARQUIVOS: Record<Qual, string> = { app: 'foco-sync', web: 'foco-web' };
const CHAVE_ULTIMA = 'foco-web:ultima-sincronia';

export interface Situacao {
  rodando: boolean;
  ultima: number | null;
  erro: string | null;
}

const situacao: Situacao = { rodando: false, ultima: lerUltima(), erro: null };
const ouvintes = new Set<() => void>();

function lerUltima(): number | null {
  const valor = Number(localStorage.getItem(CHAVE_ULTIMA));
  return Number.isFinite(valor) && valor > 0 ? valor : null;
}

function avisar(): void {
  for (const ouvinte of ouvintes) ouvinte();
}

export const situacaoDaSincronia = (): Situacao => ({ ...situacao });

export function assinarSincronia(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

async function sincronizarUm(qual: Qual): Promise<void> {
  const esquema = qual === 'app' ? ESQUEMA_APP : ESQUEMA_WEB;
  const texto = await lerArquivo(ARQUIVOS[qual]);
  const remoto = texto === null ? { pedacos: new Map<string, string>(), carimbos: {} } : deArquivo(texto);
  // `deArquivo` devolve null para versão mais nova, JSON ilegível e formato errado: não junta nem
  // grava por cima.
  if (remoto === null) throw new ErroFirebase(mensagemIlegivel(ARQUIVOS[qual]));
  const local = loja.copia(qual);
  const juntos = mesclar(local, remoto, esquema);
  if (!iguais(juntos, local)) {
    const bruto = remontar(juntos.pedacos, loja.plano(qual), esquema);
    const estado = qual === 'app' ? sanearApp(bruto, gerarId).estado : sanearWeb(bruto);
    await loja.aplicarSincronia(qual, estado, juntos.carimbos);
  }
  if (!iguais(juntos, remoto)) await gravarArquivo(ARQUIVOS[qual], paraArquivo(juntos));
}

function registrarSucesso(instante: number): void {
  situacao.ultima = instante;
  localStorage.setItem(CHAVE_ULTIMA, String(instante));
}

// Sair no meio da rodada não é erro. Falha do Firebase tem texto próprio; qualquer outra exceção
// (armazenamento cheio, erro ao aplicar os dados) é inesperada, não "sem conexão".
function erroDaRodada(falha: unknown): string | null {
  if (falha instanceof ErroSaiu) return null;
  return falha instanceof ErroFirebase ? falha.message : MENSAGENS.inesperadoNaRodada;
}

export async function sincronizar(): Promise<void> {
  if (sessaoAtual() === null || situacao.rodando) return;
  situacao.rodando = true;
  situacao.erro = null;
  avisar();
  let erro: string | null = null;
  try {
    await gravarPendentes();
    await sincronizarUm('app');
    await sincronizarUm('web');
    registrarSucesso(Date.now());
  } catch (falha) {
    erro = erroDaRodada(falha);
  }
  terminar(erro);
}

// Esquece o erro da última rodada (ao sair da conta, o erro antigo não vale mais).
export function limparErroDaSincronia(): void {
  situacao.erro = null;
}

function terminar(erro: string | null): void {
  situacao.erro = erro;
  situacao.rodando = false;
  avisar();
}

export function iniciarSincronia(): void {
  if (!firebaseConfigurado()) return;
  let espera: ReturnType<typeof setTimeout> | null = null;
  loja.aoMudarLocal(() => {
    if (espera !== null) clearTimeout(espera);
    espera = setTimeout(() => {
      void sincronizar();
    }, 15_000);
  });
  setInterval(() => {
    void sincronizar();
  }, 5 * 60_000);
  document.addEventListener('visibilitychange', () => {
    const ultima = situacao.ultima ?? 0;
    if (document.visibilityState === 'visible' && Date.now() - ultima > 60_000) void sincronizar();
  });
  void sincronizar();
}
