// Gravação de campo com nome que vem de fora (arquivo de backup, pedaço da sincronia).

// Grava o campo como propriedade própria, até com a chave "__proto__". A atribuição simples
// (`objeto['__proto__'] = valor`) não cria campo: troca o protótipo do objeto.
export function por<T>(objeto: Record<string, T>, chave: string, valor: NoInfer<T>): void {
  Object.defineProperty(objeto, chave, { value: valor, enumerable: true, writable: true, configurable: true });
}
