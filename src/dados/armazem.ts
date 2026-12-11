// Armazenamento no navegador: um valor JSON por chave no IndexedDB. Sem IndexedDB (modo
// privado de alguns navegadores), cai para a memória e avisa: os dados valem só até fechar.

const BANCO = 'foco-web';
const LOJA = 'chaves';

let conexao: Promise<IDBDatabase | null> | null = null;
const memoria = new Map<string, unknown>();

function abrir(): Promise<IDBDatabase | null> {
  conexao ??= new Promise((resolver) => {
    try {
      const pedido = indexedDB.open(BANCO, 1);
      pedido.onupgradeneeded = () => {
        pedido.result.createObjectStore(LOJA);
      };
      pedido.onsuccess = () => {
        resolver(pedido.result);
      };
      pedido.onerror = () => {
        resolver(null);
      };
    } catch {
      resolver(null);
    }
  });
  return conexao;
}

export async function armazenamentoPersistente(): Promise<boolean> {
  return (await abrir()) !== null;
}

export async function ler(chave: string): Promise<unknown> {
  const banco = await abrir();
  if (!banco) return memoria.get(chave);
  return new Promise((resolver, rejeitar) => {
    const pedido = banco.transaction(LOJA, 'readonly').objectStore(LOJA).get(chave);
    pedido.onsuccess = () => {
      resolver(pedido.result);
    };
    pedido.onerror = () => {
      rejeitar(pedido.error ?? new Error(`Falha ao ler ${chave}`));
    };
  });
}

export async function gravar(chave: string, valor: unknown): Promise<void> {
  const banco = await abrir();
  if (!banco) {
    memoria.set(chave, valor);
    return;
  }
  await new Promise<void>((resolver, rejeitar) => {
    const transacao = banco.transaction(LOJA, 'readwrite');
    transacao.objectStore(LOJA).put(valor, chave);
    transacao.oncomplete = () => {
      resolver();
    };
    transacao.onerror = () => {
      rejeitar(transacao.error ?? new Error(`Falha ao gravar ${chave}`));
    };
    // Cota cheia ou commit recusado abortam a transação sem passar por onerror.
    transacao.onabort = () => {
      rejeitar(transacao.error ?? new Error(`Gravação de ${chave} abortada`));
    };
  });
}
