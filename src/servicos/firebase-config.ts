// Configuração do projeto Firebase: dois valores públicos (não são segredo; quem protege os dados é
// a regra do banco). Enquanto estiverem vazios a sincronia fica desligada e nada vai para a rede.
//
// Os testes de navegador montam o site com um projeto de mentira pelas variáveis de ambiente do
// Vite (VITE_FOCO_FIREBASE_CHAVE e VITE_FOCO_FIREBASE_PROJETO); o build publicado não as define.

import { resolverConfig, type ConfigFirebase } from '../nucleo/firebase.ts';

const CONSTANTE: ConfigFirebase = { chaveDeApi: '', projeto: '' };

export const CONFIG_FIREBASE: ConfigFirebase = resolverConfig(CONSTANTE, {
  chaveDeApi: import.meta.env['VITE_FOCO_FIREBASE_CHAVE'],
  projeto: import.meta.env['VITE_FOCO_FIREBASE_PROJETO'],
});
