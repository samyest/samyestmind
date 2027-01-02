import {json} from '../_lib.mjs';
import enviar from './_enviar.mjs';
import aparelho from './_aparelho.mjs';

// A Vercel aceita 12 funções por publicação no plano grátis, e cada arquivo sem "_" aqui
// em api/ conta como uma. Por isso /api/lembretes/enviar e /api/lembretes/aparelho entram
// por este arquivo só. Ele não confere quem chama: cada rota confere a sua.
const ROTAS = new Map([['enviar', enviar], ['aparelho', aparelho]]);

export default function handler(req, res){
  const rota = ROTAS.get(req.query?.acao);
  return rota ? rota(req, res) : json(res, 404, {error: 'rota inexistente'});
}
