// Ponte com o app: traz os dados do app Foco (backup em texto), leva de volta para o app e
// guarda o backup completo do site, e liga a sincronia automática pela conta do Firebase
// (ver docs/PONTE.md).

import './ponte.css';
import { lerBackupApp, gerarBackupApp, resumoApp, type EstadoApp } from '../nucleo/app-foco.ts';
import { MENSAGEM_MOTIVO, gerarBackupSite, lerArquivoBackup, lerBackupSite } from '../nucleo/backup-site.ts';
import { juntarNotasKeep, lerArquivoKeep, textoResumoKeep, type ArquivoKeep } from '../nucleo/importar-keep.ts';
import { loja } from '../dados/loja.ts';
import { armazenamentoPersistente } from '../dados/armazem.ts';
import { MENSAGENS } from '../nucleo/firebase.ts';
import { areaTexto, aviso, botao, cabecalhoTela, cartao, confirmar, entrada } from '../ui/componentes.ts';
import { h, trocar } from '../ui/dom.ts';
import { ErroFirebase, entrar, firebaseConfigurado, sair, sessaoAtual } from '../servicos/firebase.ts';
import { assinarSincronia, limparErroDaSincronia, sincronizar, situacaoDaSincronia } from '../servicos/sincronia.ts';
import type { Contexto, MontarTela } from './tipos.ts';

const ROTULOS_RESUMO: Record<string, string> = {
  rotinas: 'rotinas',
  habitos: 'hábitos',
  registros: 'marcações',
  listas: 'listas',
  tarefas: 'tarefas',
  alarmes: 'alarmes do celular',
};

// Última mensagem de cada cartão. Fica fora do cartão porque importar redesenha a tela.
const mensagens = { trazer: '', backup: '', keep: '', entrar: '' };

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
  const campo = areaTexto('', { linhas: 6, placeholder: 'Cole o backup aqui', id: 'backup-app' });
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
      aviso('Dados trazidos', () => {
        loja.substituirApp(anterior);
      });
    });
  };
  return cartao(
    'Trazer do app',
    h('p', { class: 'secundario' }, 'No app: Ajustes > Dados > Copiar dados. Cole aqui.'),
    h('label', { class: 'campo' }, h('span', { class: 'campo-rotulo' }, 'Backup do app'), campo),
    h('div', { class: 'linha-acoes' }, botao('Trazer', importar, { variante: 'primario' })),
    resultado,
  );
}

function cartaoLevar(): HTMLElement {
  const texto = (): string => gerarBackupApp(loja.app());
  return cartao(
    'Levar para o app',
    h('p', { class: 'secundario' }, 'No app: Ajustes > Dados > Colar para restaurar.'),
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
          void copiar(texto(), 'Copiado');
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
    aviso('Backup aplicado', () => {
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
    void lerArquivoBackup(escolhido.size, () => escolhido.text()).then((lido) => {
      if (lido.ok) {
        aplicarBackupSite(lido.conteudo, ctx, saida);
      } else {
        mensagens.backup = MENSAGEM_MOTIVO[lido.motivo];
        saida.textContent = mensagens.backup;
      }
      arquivo.value = '';
    });
  });
  return cartao(
    'Backup completo do site',
    h('p', { class: 'secundario' }, 'Tudo: dados do app e do site.'),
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
    aviso('Notas importadas', () => {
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
    h('p', { class: 'secundario' }, 'Do Takeout do Google: os .json da pasta Keep.'),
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

function paragrafoDeSituacao(texto: string): HTMLElement {
  return h('p', { class: 'ponte-resultado', attrs: { role: 'status' } }, texto);
}

// O que o formulário mostra ao ser desenhado: o erro da última tentativa ou, se a sessão acabou
// numa rodada, o erro dela.
function textoInicialDoFormulario(): string {
  if (mensagens.entrar !== '') return mensagens.entrar;
  return situacaoDaSincronia().erro ?? '';
}

// Formulário de entrada. A CSP tem `form-action 'none'`: o envio é tratado aqui, sem navegar.
// A senha é lida, apagada do campo e só então enviada: nada dela fica na tela nem no estado.
function formularioDeEntrada(redesenhar: () => void): HTMLElement {
  const email = entrada('', { tipo: 'email', id: 'firebase-email' });
  email.setAttribute('autocomplete', 'username');
  email.required = true;
  const senha = entrada('', { tipo: 'password', id: 'firebase-senha' });
  senha.setAttribute('autocomplete', 'current-password');
  senha.required = true;
  const resultado = paragrafoDeSituacao(textoInicialDoFormulario());
  const tentar = async (): Promise<void> => {
    const endereco = email.value.trim();
    const segredo = senha.value;
    senha.value = '';
    try {
      await entrar(endereco, segredo);
      mensagens.entrar = '';
      limparErroDaSincronia();
      void sincronizar();
      redesenhar();
    } catch (falha) {
      mensagens.entrar = falha instanceof ErroFirebase ? falha.message : MENSAGENS.inesperadoNaEntrada;
      resultado.textContent = mensagens.entrar;
    }
  };
  return h(
    'form',
    {
      class: 'ponte-entrar',
      on: {
        submit: (evento) => {
          evento.preventDefault();
          void tentar();
        },
      },
    },
    h('label', { class: 'campo' }, h('span', { class: 'campo-rotulo' }, 'E-mail'), email),
    h('label', { class: 'campo' }, h('span', { class: 'campo-rotulo' }, 'Senha'), senha),
    h(
      'div',
      { class: 'linha-acoes ponte-esquerda' },
      botao('Entrar', () => undefined, { variante: 'primario', tipo: 'submit' }),
    ),
    resultado,
  );
}

function contaConectada(email: string, redesenhar: () => void): HTMLElement {
  return h(
    'div',
    {},
    h('p', {}, `Conectado como ${email}`),
    paragrafoDeSituacao(textoSincronia()),
    h(
      'div',
      { class: 'linha-acoes ponte-esquerda' },
      botao('Sincronizar agora', () => void sincronizar(), { variante: 'primario' }),
      botao('Sair', () => {
        sair();
        mensagens.entrar = '';
        limparErroDaSincronia();
        redesenhar();
      }),
    ),
  );
}

function corpoDaSincronia(redesenhar: () => void): HTMLElement {
  if (!firebaseConfigurado()) return paragrafoDeSituacao(MENSAGENS.emPreparo);
  const conta = sessaoAtual();
  return conta === null ? formularioDeEntrada(redesenhar) : contaConectada(conta.email, redesenhar);
}

function cartaoSincronia(redesenhar: () => void): HTMLElement {
  return cartao(
    'Sincronia',
    h('p', { class: 'secundario' }, 'Os mesmos dados do app Foco, guardados na sua conta do Firebase.'),
    corpoDaSincronia(redesenhar),
  );
}

function cartaoSituacao(): HTMLElement {
  const armazenamento = h('p', { class: 'secundario' }, 'Conferindo o armazenamento…');
  void armazenamentoPersistente().then((ok) => {
    armazenamento.textContent = ok
      ? 'Dados guardados só neste navegador.'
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
    h('p', { class: 'secundario' }, 'Sincronia automática pelo Firebase: veja o cartão Sincronia.'),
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
  trocar(raiz, cabecalhoTela('Ponte com o app'), corpo);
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
