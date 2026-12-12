// Backup completo do site: os dados do app (formato v11) e os do site num arquivo só.
// Cada parte é opcional: importar um arquivo só com "web" (por exemplo, a visão inicial)
// troca só os dados do site e mantém os do app.

import { VERSAO_APP, gerarBackupApp, sanearApp, type EstadoApp } from './app-foco.ts';
import { sanearWeb, type EstadoWeb } from './web.ts';

export const FORMATO_BACKUP_SITE = 'foco-web-backup';
export const VERSAO_BACKUP_SITE = 1;

export interface PartesDoBackup {
  app: EstadoApp | null;
  web: EstadoWeb | null;
}

export function gerarBackupSite(partes: PartesDoBackup, agora: number): string {
  const saida: Record<string, unknown> = {
    formato: FORMATO_BACKUP_SITE,
    versao: VERSAO_BACKUP_SITE,
    exportadoEm: agora,
  };
  if (partes.app) saida['app'] = JSON.parse(gerarBackupApp(partes.app)) as unknown;
  if (partes.web) saida['web'] = partes.web;
  return JSON.stringify(saida, null, 2);
}

export type MotivoBackupSite = 'vazio' | 'ilegivel' | 'nao-e-backup' | 'versao-mais-nova';
export type ResultadoBackupSite = ({ ok: true } & PartesDoBackup) | { ok: false; motivo: MotivoBackupSite };

const ehObjeto = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

// Uma parte só conta se trouxer pelo menos uma coleção que ela conhece: "app": {} ou
// "web": {} não pode zerar os dados de ninguém (a mesma guarda do backup.js do app).
const COLECOES_APP = ['rotinas', 'habitos', 'listas', 'tarefas'];
const COLECOES_WEB = ['notas', 'eventos', 'diario', 'metas', 'revisoes', 'alarmes', 'sessoesFoco', 'visao'];

const parteValida = (v: unknown, colecoes: readonly string[]): v is Record<string, unknown> =>
  ehObjeto(v) && colecoes.some((c) => c in v);

function versaoMaisNova(dados: Record<string, unknown>): boolean {
  const app = dados['app'];
  const versaoApp = ehObjeto(app) ? app['versao'] : undefined;
  const versao = dados['versao'];
  return (
    (typeof versao === 'number' && versao > VERSAO_BACKUP_SITE) ||
    (typeof versaoApp === 'number' && versaoApp > VERSAO_APP)
  );
}

export function lerBackupSite(entrada: string, gerarId: () => string): ResultadoBackupSite {
  const bruto = entrada.trim();
  if (!bruto) return { ok: false, motivo: 'vazio' };
  let dados: unknown;
  try {
    dados = JSON.parse(bruto);
  } catch {
    // Texto que não é JSON: dados fica sem valor e cai no "ilegível" logo abaixo.
  }
  if (!ehObjeto(dados)) return { ok: false, motivo: 'ilegivel' };
  if (dados['formato'] !== FORMATO_BACKUP_SITE) return { ok: false, motivo: 'nao-e-backup' };
  if (versaoMaisNova(dados)) return { ok: false, motivo: 'versao-mais-nova' };
  const app = parteValida(dados['app'], COLECOES_APP) ? sanearApp(dados['app'], gerarId).estado : null;
  const web = parteValida(dados['web'], COLECOES_WEB) ? sanearWeb(dados['web']) : null;
  if (!app && !web) return { ok: false, motivo: 'nao-e-backup' };
  return { ok: true, app, web };
}

export const MENSAGEM_MOTIVO: Record<MotivoBackupSite, string> = {
  vazio: 'Nada foi colado.',
  ilegivel: 'O texto não é um JSON válido.',
  'nao-e-backup': 'Esse texto não é um backup do Foco.',
  'versao-mais-nova': 'Esse backup veio de uma versão mais nova. Atualize o app ou o site antes.',
};
