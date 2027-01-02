import {userFromRequest, rpcAdmin, json, fail, allowMethods, readJson} from '../_lib.mjs';
import {chavesVapid, mandarAviso} from '../_push.mjs';

// GET devolve a chave pública, que o navegador usa para ligar os lembretes. POST manda
// um aviso de teste para o aparelho de quem chamou.
export default async function handler(req, res){
  if(!allowMethods(req, res, ['GET', 'POST'])) return;
  try{
    const user = await userFromRequest(req);
    if(!user) return json(res, 401, {error: 'não autenticado'});
    if(req.method === 'GET'){
      if(!process.env.VAPID_PRIVATE_KEY) return json(res, 503, {error: 'Os lembretes ainda não foram configurados.'});
      return json(res, 200, {chave: chavesVapid().publica});
    }

    const body = readJson(req) || {};
    if(typeof body.endereco !== 'string' || body.endereco.length > 1000) return json(res, 400, {error: 'aparelho inválido'});
    const {aparelho, motivo} = await rpcAdmin('aparelho_de_teste', {p_user: user.id, p_endereco: body.endereco});
    if(motivo === 'espere') return json(res, 429, {error: 'Espere uns segundos e tente de novo.'});
    if(!aparelho) return json(res, 404, {error: 'desligado'});
    const r = await mandarAviso(aparelho, {titulo: 'Lembretes ligados', corpo: 'É assim que o aviso chega neste aparelho.', tag: 'teste', abrir: ''}, 60);
    if(r === 'morto'){
      await rpcAdmin('concluir_lembretes', {p_entregues: [], p_mortos: [aparelho.id]});
      return json(res, 404, {error: 'desligado'});
    }
    if(r !== 'ok') return json(res, 502, {error: 'O serviço de avisos não respondeu. Tente de novo em instantes.'});
    json(res, 200, {ok: true});
  }catch(e){
    fail(res, e, 'lembretes/aparelho');
  }
}
