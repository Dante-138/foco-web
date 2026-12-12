// Ponte com o app: traz os dados do app Foco (backup em texto), leva de volta para o app e
// guarda o backup completo do site. A sincronia automática pelo Google Drive vem depois
// (ver docs/PONTE.md).

import './ponte.css';
import { lerBackupApp, gerarBackupApp, resumoApp, type EstadoApp } from '../nucleo/app-foco.ts';
import { MENSAGEM_MOTIVO, gerarBackupSite, lerBackupSite } from '../nucleo/backup-site.ts';
import { juntarNotasKeep, lerArquivoKeep, textoResumoKeep, type ArquivoKeep } from '../nucleo/importar-keep.ts';
import { loja } from '../dados/loja.ts';
import { armazenamentoPersistente } from '../dados/armazem.ts';
import { areaTexto, aviso, botao, cabecalhoTela, cartao, confirmar } from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import { entrar, googleConfigurado, sair, tokenAtual } from '../servicos/google.ts';
import { assinarSincronia, sincronizar, situacaoDaSincronia } from '../servicos/sincronia.ts';
import { gravarPendentes } from '../dados/loja.ts';
import type { Contexto, MontarTela } from './tipos.ts';

const ROTULOS_RESUMO: Record<string, string> = {
  rotinas: 'rotinas',
  habitos: 'hábitos',
  registros: 'marcações',
  listas: 'listas',
  tarefas: 'tarefas',
};

// Última mensagem de cada cartão. Fica fora do cartão porque importar redesenha a tela.
const mensagens = { trazer: '', backup: '', keep: '' };

function textoResumo(estado: EstadoApp): string {
  return Object.entries(resumoApp(estado))
    .map(([chave, n]) => `${String(n)} ${ROTULOS_RESUMO[chave] ?? chave}`)
    .join(' · ');
}

function baixar(nome: string, conteudo: string): void {
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'application/json' }));
  const link = h('a', { attrs: { href: url, download: nome } });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

async function copiar(texto: string, sucesso: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(texto);
    aviso(sucesso);
  } catch {
    aviso('O navegador não deixou copiar. Use "Baixar arquivo".');
  }
}

function cartaoTrazer(ctx: Contexto): HTMLElement {
  const campo = areaTexto('', { linhas: 6, placeholder: 'Cole aqui o backup copiado no app', id: 'backup-app' });
  const resultado = h('p', { class: 'ponte-resultado', attrs: { 'aria-live': 'polite' } }, mensagens.trazer);
  const importar = (): void => {
    const lido = lerBackupApp(campo.value, ctx.gerarId);
    if (!lido.ok) {
      mensagens.trazer = MENSAGEM_MOTIVO[lido.motivo];
      resultado.textContent = mensagens.trazer;
      return;
    }
    const pergunta = `Trocar os dados do app no site por este backup (${textoResumo(lido.estado)})?`;
    confirmar(pergunta, 'Trocar', () => {
      const anterior = loja.app();
      mensagens.trazer = lido.avisos.length
        ? `Importado, com ${String(lido.avisos.length)} correções automáticas.`
        : 'Importado.';
      campo.value = '';
      loja.substituirApp(lido.estado);
      aviso('Dados do app trazidos para o site.', () => {
        loja.substituirApp(anterior);
      });
    });
  };
  return cartao(
    'Trazer do app',
    h('p', { class: 'secundario' }, 'No app: Ajustes > Backup > Copiar. Depois cole aqui.'),
    h('label', { class: 'campo' }, h('span', { class: 'campo-rotulo' }, 'Backup do app'), campo),
    h('div', { class: 'linha-acoes' }, botao('Trazer', importar, { variante: 'primario' })),
    resultado,
  );
}

function cartaoLevar(): HTMLElement {
  const texto = (): string => gerarBackupApp(loja.app());
  return cartao(
    'Levar para o app',
    h('p', { class: 'secundario' }, 'Copie e, no app, abra Ajustes > Restaurar e cole. Vai o que está no site agora.'),
    h('p', { class: 'ponte-resumo' }, textoResumo(loja.app())),
    h(
      'div',
      { class: 'linha-acoes' },
      botao('Baixar arquivo', () => {
        baixar('foco-app.json', texto());
      }),
      botao(
        'Copiar para o app',
        () => {
          void copiar(texto(), 'Copiado. Agora cole no app, em Ajustes > Restaurar.');
        },
        { variante: 'primario' },
      ),
    ),
  );
}

function aplicarBackupSite(conteudo: string, ctx: Contexto, saida: HTMLElement): void {
  const lido = lerBackupSite(conteudo, ctx.gerarId);
  if (!lido.ok) {
    mensagens.backup = MENSAGEM_MOTIVO[lido.motivo];
    saida.textContent = mensagens.backup;
    return;
  }
  const partes = [lido.app ? 'os dados do app' : '', lido.web ? 'os dados do site' : ''].filter(Boolean).join(' e ');
  confirmar(`Trocar ${partes} por este backup?`, 'Trocar', () => {
    const antes = { app: loja.app(), web: loja.web() };
    mensagens.backup = 'Backup aplicado.';
    saida.textContent = mensagens.backup;
    if (lido.app) loja.substituirApp(lido.app);
    if (lido.web) loja.substituirWeb(lido.web);
    aviso('Backup aplicado.', () => {
      loja.substituirApp(antes.app);
      loja.substituirWeb(antes.web);
    });
  });
}

function cartaoBackup(ctx: Contexto): HTMLElement {
  const saida = h('p', { class: 'ponte-resultado', attrs: { 'aria-live': 'polite' } }, mensagens.backup);
  const arquivo = h('input', {
    class: 'ponte-arquivo',
    attrs: { type: 'file', accept: '.json,application/json', id: 'arquivo-backup', 'aria-label': 'Arquivo de backup' },
  });
  arquivo.addEventListener('change', () => {
    const escolhido = arquivo.files?.[0];
    if (!escolhido) return;
    void escolhido.text().then((conteudo) => {
      aplicarBackupSite(conteudo, ctx, saida);
      arquivo.value = '';
    });
  });
  return cartao(
    'Backup completo do site',
    h('p', { class: 'secundario' }, 'Tudo: dados do app e do site (notas, agenda, diário, metas, alarmes, visão).'),
    h(
      'div',
      { class: 'linha-acoes ponte-esquerda' },
      botao(
        'Exportar backup',
        () => {
          baixar(`foco-web-${ctx.hoje()}.json`, gerarBackupSite({ app: loja.app(), web: loja.web() }, ctx.agora()));
        },
        { variante: 'primario' },
      ),
      h('label', { class: 'botao', attrs: { for: 'arquivo-backup' } }, 'Importar backup'),
      arquivo,
    ),
    saida,
  );
}

function aplicarKeep(arquivos: ArquivoKeep[], ctx: Contexto, saida: HTMLElement): void {
  const previa = juntarNotasKeep(loja.web().notas, arquivos, ctx.agora());
  const resumo = textoResumoKeep(previa.resumo);
  confirmar(`Importar do Keep: ${resumo}. Aplicar?`, 'Importar', () => {
    const antes = loja.web().notas;
    const feito = juntarNotasKeep(antes, arquivos, ctx.agora());
    mensagens.keep = `Importado: ${textoResumoKeep(feito.resumo)}.`;
    saida.textContent = mensagens.keep;
    loja.mudarWeb((e) => ({ ...e, notas: feito.notas }));
    // Desfazer repõe só as notas: o que mudou no resto do site nos segundos do aviso fica.
    aviso('Notas do Keep importadas.', () => {
      loja.mudarWeb((e) => ({ ...e, notas: antes }));
    });
  });
}

function cartaoKeep(ctx: Contexto): HTMLElement {
  const saida = h('p', { class: 'ponte-resultado', attrs: { 'aria-live': 'polite' } }, mensagens.keep);
  const arquivo = h('input', {
    class: 'ponte-arquivo',
    attrs: {
      type: 'file',
      accept: '.json,application/json',
      multiple: '',
      id: 'arquivos-keep',
      'aria-label': 'Arquivos do Google Keep',
    },
  });
  arquivo.addEventListener('change', () => {
    const escolhidos = Array.from(arquivo.files ?? []);
    if (escolhidos.length === 0) return;
    void Promise.all(escolhidos.map((f) => lerArquivoKeep(f.name, f.size, () => f.text()))).then((lidos) => {
      aplicarKeep(lidos, ctx, saida);
      arquivo.value = '';
    });
  });
  return cartao(
    'Importar do Google Keep',
    h(
      'p',
      { class: 'secundario' },
      'Em takeout.google.com, marque só o Keep e baixe. Extraia o .zip e escolha todos os arquivos .json da pasta Keep. Importar de novo atualiza as notas importadas e mantém as que você editou aqui. Arquivo ilegível ou acima de 1 MB conta como erro.',
    ),
    h(
      'div',
      { class: 'linha-acoes ponte-esquerda' },
      h('label', { class: 'botao', attrs: { for: 'arquivos-keep' } }, 'Escolher arquivos .json'),
      arquivo,
    ),
    saida,
  );
}

function textoSincronia(): string {
  const s = situacaoDaSincronia();
  if (s.rodando) return 'Sincronizando…';
  if (s.erro) return s.erro;
  if (s.ultima === null) return 'Ainda não sincronizou.';
  const hora = new Date(s.ultima).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `Última sincronia às ${hora}. Sincroniza sozinho a cada mudança e a cada 5 minutos.`;
}

function acoesSincronia(redesenhar: () => void): HTMLElement {
  if (!googleConfigurado()) {
    return h('p', { class: 'secundario' }, 'Falta o ID do cliente OAuth do Google para ligar a sincronia.');
  }
  if (!tokenAtual()) {
    return botao(
      'Entrar com Google',
      () => {
        void gravarPendentes().then(entrar);
      },
      { variante: 'primario' },
    );
  }
  return h(
    'div',
    { class: 'linha-acoes ponte-esquerda' },
    botao('Sincronizar agora', () => void sincronizar(), { variante: 'primario' }),
    botao('Sair da conta', () => {
      sair();
      redesenhar();
    }),
  );
}

function cartaoSincronia(redesenhar: () => void): HTMLElement {
  return cartao(
    'Sincronia pelo Google Drive',
    h('p', { class: 'secundario' }, 'Os dados ficam numa pasta oculta do seu Drive, que só o Foco enxerga.'),
    h('p', { class: 'ponte-resultado', attrs: { 'aria-live': 'polite' } }, textoSincronia()),
    acoesSincronia(redesenhar),
  );
}

function cartaoSituacao(): HTMLElement {
  const armazenamento = h('p', { class: 'secundario' }, 'Conferindo o armazenamento…');
  void armazenamentoPersistente().then((ok) => {
    armazenamento.textContent = ok
      ? 'Dados guardados neste navegador (IndexedDB). Exporte um backup de vez em quando.'
      : 'Este navegador não guarda dados: tudo some ao fechar. Exporte um backup antes.';
  });
  const web = loja.web();
  const dias = Object.keys(web.diario).length;
  return cartao(
    'Situação',
    h('p', {}, `App: ${textoResumo(loja.app())}`),
    h(
      'p',
      {},
      `Site: ${String(web.notas.length)} notas · ${String(web.eventos.length)} eventos · ${String(dias)} dias no diário · ${String(web.metas.length)} metas · ${String(web.alarmes.length)} alarmes`,
    ),
    armazenamento,
    h('p', { class: 'secundario' }, 'Sincronia automática pelo Google Drive: em preparo (precisa da parte do app).'),
  );
}

export const montar: MontarTela = (raiz, ctx) => {
  const corpo = h('div', { class: 'grade-2' });
  const desenhar = (): void => {
    trocar(
      corpo,
      cartaoSincronia(desenhar),
      cartaoTrazer(ctx),
      cartaoLevar(),
      cartaoBackup(ctx),
      cartaoKeep(ctx),
      cartaoSituacao(),
    );
  };
  trocar(raiz, cabecalhoTela('Ponte com o app', 'O site e o app Foco conversam por aqui.'), corpo);
  desenhar();
  const sairLoja = loja.assinar(() => {
    const ativo = document.activeElement;
    if (ativo instanceof HTMLTextAreaElement || ativo instanceof HTMLInputElement) return;
    desenhar();
  });
  const pararSincronia = assinarSincronia(desenhar);
  return () => {
    sairLoja();
    pararSincronia();
  };
};
