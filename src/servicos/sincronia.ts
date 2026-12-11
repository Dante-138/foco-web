// Sincronia automática pelo Drive: junta os dados deste navegador com os do arquivo na pasta
// oculta do app (nucleo/sincronia.ts) e grava o resultado dos dois lados.
//   foco-sync.json  dados do app (o mesmo arquivo que o app do celular vai ler e gravar)
//   foco-web.json   dados que só o site tem
// Roda ao abrir o site, a cada 5 minutos, 15 s depois de cada mudança e ao voltar para a aba.

import { sanearApp } from '../nucleo/app-foco.ts';
import { sanearWeb } from '../nucleo/web.ts';
import { ESQUEMA_APP, ESQUEMA_WEB, deArquivo, iguais, mesclar, paraArquivo, remontar } from '../nucleo/sincronia.ts';
import { gerarId, gravarPendentes, loja, type Qual } from '../dados/loja.ts';
import { ErroGoogle, googleConfigurado, gravarArquivo, lerArquivo, tokenAtual } from './google.ts';

const ARQUIVOS: Record<Qual, string> = { app: 'foco-sync.json', web: 'foco-web.json' };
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

async function sincronizarUm(token: string, qual: Qual): Promise<void> {
  const esquema = qual === 'app' ? ESQUEMA_APP : ESQUEMA_WEB;
  const texto = await lerArquivo(token, ARQUIVOS[qual]);
  const remoto = texto === null ? { pedacos: new Map<string, string>(), carimbos: {} } : deArquivo(texto);
  // Arquivo de versão mais nova (ou estragado): não junta nem grava por cima.
  if (remoto === null) throw new ErroGoogle(`O arquivo ${ARQUIVOS[qual]} no Drive é de uma versão mais nova.`);
  const local = loja.copia(qual);
  const juntos = mesclar(local, remoto, esquema);
  if (!iguais(juntos, local)) {
    const bruto = remontar(juntos.pedacos, loja.plano(qual), esquema);
    const estado = qual === 'app' ? sanearApp(bruto, gerarId).estado : sanearWeb(bruto);
    await loja.aplicarSincronia(qual, estado, juntos.carimbos);
  }
  if (!iguais(juntos, remoto)) await gravarArquivo(token, ARQUIVOS[qual], paraArquivo(juntos));
}

function registrarSucesso(instante: number): void {
  situacao.ultima = instante;
  localStorage.setItem(CHAVE_ULTIMA, String(instante));
}

export async function sincronizar(): Promise<void> {
  const token = tokenAtual();
  if (!token || situacao.rodando) return;
  situacao.rodando = true;
  situacao.erro = null;
  avisar();
  let erro: string | null = null;
  try {
    await gravarPendentes();
    await sincronizarUm(token, 'app');
    await sincronizarUm(token, 'web');
    registrarSucesso(Date.now());
  } catch (falha) {
    erro = falha instanceof ErroGoogle ? falha.message : 'Sem conexão com o Google agora.';
  }
  terminar(erro);
}

function terminar(erro: string | null): void {
  situacao.erro = erro;
  situacao.rodando = false;
  avisar();
}

export function iniciarSincronia(): void {
  if (!googleConfigurado()) return;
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
