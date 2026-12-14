import { describe, expect, it, vi } from 'vitest';
import { VERSAO_APP, estadoAppVazio, sanearApp } from '../../src/nucleo/app-foco.ts';
import {
  FORMATO_BACKUP_SITE,
  LIMITE_BYTES_BACKUP,
  MENSAGEM_MOTIVO,
  VERSAO_BACKUP_SITE,
  gerarBackupSite,
  lerArquivoBackup,
  lerBackupSite,
} from '../../src/nucleo/backup-site.ts';
import { estadoWebVazio, sanearWeb } from '../../src/nucleo/web.ts';

const gerarId = (): string => 'id-novo';

const app = sanearApp(
  {
    listas: [{ id: 'l1', nome: 'Casa' }],
    tarefas: [{ id: 't1', listaId: 'l1', titulo: 'Pagar conta', prazo: '2026-12-12' }],
    aba: 'tarefas',
  },
  gerarId,
).estado;
const web = sanearWeb({ notas: [{ id: 'n1', titulo: 'Ideia', texto: 'texto' }], visao: { frase: 'Fazer acontecer' } });

describe('gerarBackupSite', () => {
  it('grava formato, versão, instante e as duas partes', () => {
    const dados = JSON.parse(gerarBackupSite({ app, web }, 1234)) as Record<string, unknown>;
    expect(dados['formato']).toBe(FORMATO_BACKUP_SITE);
    expect(dados['formato']).toBe('foco-web-backup');
    expect(dados['versao']).toBe(VERSAO_BACKUP_SITE);
    expect(dados['exportadoEm']).toBe(1234);
    expect(dados['web']).toEqual(web);
    expect((dados['app'] as Record<string, unknown>)['aba']).toBe('tarefas');
  });

  it('omite a parte ausente', () => {
    const dados = JSON.parse(gerarBackupSite({ app: null, web }, 1)) as Record<string, unknown>;
    expect('app' in dados).toBe(false);
    const soApp = JSON.parse(gerarBackupSite({ app, web: null }, 1)) as Record<string, unknown>;
    expect('web' in soApp).toBe(false);
  });
});

describe('lerBackupSite', () => {
  it('ida e volta devolve as duas partes iguais', () => {
    const resultado = lerBackupSite(gerarBackupSite({ app, web }, 1), gerarId);
    expect(resultado).toEqual({ ok: true, app, web });
  });

  it('aceita só a parte do site', () => {
    const resultado = lerBackupSite(gerarBackupSite({ app: null, web }, 1), gerarId);
    expect(resultado).toEqual({ ok: true, app: null, web });
  });

  it('aceita só a parte do app', () => {
    const resultado = lerBackupSite(gerarBackupSite({ app, web: null }, 1), gerarId);
    expect(resultado).toEqual({ ok: true, app, web: null });
  });

  it.each([
    ['', 'vazio'],
    ['   ', 'vazio'],
    ['{nao e json', 'ilegivel'],
    ['[1,2]', 'ilegivel'],
    ['"texto"', 'ilegivel'],
    ['null', 'ilegivel'],
    ['{"formato":"outro","web":{"notas":[]}}', 'nao-e-backup'],
    ['{"web":{"notas":[]}}', 'nao-e-backup'],
    [`{"formato":"${FORMATO_BACKUP_SITE}","app":null,"web":null}`, 'nao-e-backup'],
    ['{"formato":"outro","web":{}}', 'nao-e-backup'],
    [`{"formato":"${FORMATO_BACKUP_SITE}","versao":1}`, 'nao-e-backup'],
    [`{"formato":"${FORMATO_BACKUP_SITE}","versao":1,"app":[],"web":"x"}`, 'nao-e-backup'],
    [`{"formato":"${FORMATO_BACKUP_SITE}","versao":${String(VERSAO_BACKUP_SITE + 1)},"web":{}}`, 'versao-mais-nova'],
    [`{"formato":"${FORMATO_BACKUP_SITE}","versao":1,"app":{"versao":${String(VERSAO_APP + 1)}}}`, 'versao-mais-nova'],
  ])('recusa %j com o motivo %s', (texto, motivo) => {
    expect(lerBackupSite(texto, gerarId)).toEqual({ ok: false, motivo });
  });

  it('aceita versão igual à atual e sem número de versão', () => {
    const igual = `{"formato":"${FORMATO_BACKUP_SITE}","versao":${String(VERSAO_BACKUP_SITE)},"app":{"versao":${String(VERSAO_APP)},"tarefas":[]}}`;
    expect(lerBackupSite(igual, gerarId)).toEqual({ ok: true, app: estadoAppVazio(gerarId), web: null });
    const semVersao = `{"formato":"${FORMATO_BACKUP_SITE}","web":{"notas":[]}}`;
    expect(lerBackupSite(semVersao, gerarId)).toEqual({ ok: true, app: null, web: estadoWebVazio() });
  });

  it('a parte do app em v12 é aceita, com grupos e alarmes; em v13 é recusada', () => {
    const grupos = [{ id: 'g1', nome: 'Facul', ligado: true }];
    const alarmes = [{ id: 'a1', grupoId: 'g1', rotulo: 'Aula', hora: '06:30', dias: [1], data: null, ligado: true }];
    const com = (versao: number): string =>
      JSON.stringify({
        formato: FORMATO_BACKUP_SITE,
        versao: 1,
        app: { versao, listas: [{ id: 'l1', nome: 'A' }], gruposDeAlarme: grupos, alarmes },
      });
    const lido = lerBackupSite(com(12), gerarId);
    expect(lido).toMatchObject({ ok: true, app: { versao: 12, gruposDeAlarme: grupos, alarmes }, web: null });
    expect(lerBackupSite(com(13), gerarId)).toEqual({ ok: false, motivo: 'versao-mais-nova' });
  });

  it('a parte do app em v11, sem as chaves novas, é aceita e sai em v12', () => {
    const v11 = `{"formato":"${FORMATO_BACKUP_SITE}","app":{"versao":11,"listas":[{"id":"l1","nome":"A"}]}}`;
    expect(lerBackupSite(v11, gerarId)).toMatchObject({
      ok: true,
      app: { versao: 12, gruposDeAlarme: [], alarmes: [] },
    });
  });

  it('lê o formato gravado como foco-web-backup', () => {
    const lido = lerBackupSite('{"formato":"foco-web-backup","web":{"notas":[]}}', gerarId);
    expect(lido).toEqual({ ok: true, app: null, web: estadoWebVazio() });
  });

  it('versão que não é número não bloqueia a leitura', () => {
    const doBackup = `{"formato":"${FORMATO_BACKUP_SITE}","versao":"9","web":{"notas":[]}}`;
    expect(lerBackupSite(doBackup, gerarId)).toEqual({ ok: true, app: null, web: estadoWebVazio() });
    const doApp = `{"formato":"${FORMATO_BACKUP_SITE}","app":{"versao":"99","tarefas":[]}}`;
    expect(lerBackupSite(doApp, gerarId)).toEqual({ ok: true, app: estadoAppVazio(gerarId), web: null });
  });

  it.each(['rotinas', 'habitos', 'listas', 'tarefas'])('uma parte do app só com %s conta', (colecao) => {
    const lido = lerBackupSite(`{"formato":"${FORMATO_BACKUP_SITE}","app":{"${colecao}":[]}}`, gerarId);
    expect(lido).toEqual({ ok: true, app: estadoAppVazio(gerarId), web: null });
  });

  it.each(['notas', 'eventos', 'diario', 'metas', 'revisoes', 'alarmes', 'sessoesFoco', 'visao'])(
    'uma parte do site só com %s conta',
    (colecao) => {
      const lido = lerBackupSite(`{"formato":"${FORMATO_BACKUP_SITE}","web":{"${colecao}":null}}`, gerarId);
      expect(lido).toEqual({ ok: true, app: null, web: estadoWebVazio() });
    },
  );

  it('parte vazia ou sem coleção conhecida não conta (não zera os dados)', () => {
    const soVazias = `{"formato":"${FORMATO_BACKUP_SITE}","app":{},"web":{}}`;
    expect(lerBackupSite(soVazias, gerarId)).toEqual({ ok: false, motivo: 'nao-e-backup' });
    const appVazioWebCheio = `{"formato":"${FORMATO_BACKUP_SITE}","app":{"aba":"x"},"web":{"visao":{"frase":"f"}}}`;
    const lido = lerBackupSite(appVazioWebCheio, gerarId);
    expect(lido.ok && lido.app).toBe(null);
    expect(lido.ok && lido.web?.visao.frase).toBe('f');
  });

  it('tem mensagem para todo motivo', () => {
    expect(MENSAGEM_MOTIVO).toEqual({
      vazio: 'Nada foi colado.',
      ilegivel: 'O texto não é um JSON válido.',
      'nao-e-backup': 'Esse texto não é um backup do Foco.',
      'versao-mais-nova': 'Esse backup veio de uma versão mais nova. Atualize o app ou o site antes.',
      'grande-demais': 'Arquivo grande demais para um backup do Foco.',
      'sem-leitura': 'Não consegui ler o arquivo.',
      'arquivo-vazio': 'O arquivo está vazio.',
    });
  });
});

describe('lerArquivoBackup', () => {
  it('o teto é de 20 MiB', () => {
    expect(LIMITE_BYTES_BACKUP).toBe(20 * 1024 * 1024);
  });

  it('tamanho igual ao teto lê o arquivo', async () => {
    const ler = vi.fn(() => Promise.resolve('{"a":1}'));
    expect(await lerArquivoBackup(LIMITE_BYTES_BACKUP, ler)).toEqual({ ok: true, conteudo: '{"a":1}' });
    expect(ler).toHaveBeenCalledTimes(1);
  });

  it('um byte acima do teto não chama o leitor', async () => {
    const ler = vi.fn(() => Promise.resolve('{"a":1}'));
    expect(await lerArquivoBackup(LIMITE_BYTES_BACKUP + 1, ler)).toEqual({ ok: false, motivo: 'grande-demais' });
    expect(ler).not.toHaveBeenCalled();
  });

  it('leitura que rejeita vira "sem-leitura" sem lançar', async () => {
    const ler = (): Promise<string> => Promise.reject(new Error('falhou'));
    expect(await lerArquivoBackup(10, ler)).toEqual({ ok: false, motivo: 'sem-leitura' });
  });

  it.each(['', '   ', '\n\t '])('conteúdo vazio ou só de espaços (%j) vira "arquivo-vazio"', async (conteudo) => {
    expect(await lerArquivoBackup(conteudo.length, () => Promise.resolve(conteudo))).toEqual({
      ok: false,
      motivo: 'arquivo-vazio',
    });
  });
});
