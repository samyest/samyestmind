import {userFromRequest, bearerToken, saudeLiberada, consentiuSaude, lerConexaoSaude, salvarConexaoSaude, novaChaveSaude, buscar, json, fail, allowMethods, readJson} from '../_lib.mjs';

// Liga e desliga o Hevy e o celular (RFC 0007 e 0008). Os campos "iphone" valem
// para os dois sistemas. A chave do Hevy entra por aqui
// e nunca volta: a resposta só diz se existe (SEC-092).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function estado(c){
  return {
    hevy: !!(c && c.hevy_api_key),
    hevy_sync_em: (c && c.hevy_sync_em) || null,
    iphone: !!(c && c.apple_token_hash),
    iphone_recebido_em: (c && c.apple_recebido_em) || null,
    foto: !!process.env.GEMINI_API_KEY
  };
}

export default async function handler(req, res){
  if(!allowMethods(req, res, ['GET', 'POST'])) return;
  try{
    const user = await userFromRequest(req);
    if(!user) return json(res, 401, {error: 'não autenticado'});
    if(!await saudeLiberada(bearerToken(req))) return json(res, 403, {error: 'área não disponível nesta conta'});

    if(req.method === 'GET') return json(res, 200, estado(await lerConexaoSaude(user.id)));

    const body = readJson(req) || {};
    let extra = {};
    // Convidado: nada entra antes de ele aceitar guardar dado de saúde (SEC-096).
    if(/^(ligar_hevy|gerar_chave_iphone)$/.test(body.acao) && !await consentiuSaude(user.id, bearerToken(req))) return json(res, 403, {error: 'Abra a Saúde e aceite guardar os dados antes de conectar.'});
    if(body.acao === 'ligar_hevy'){
      const chave = typeof body.chave === 'string' ? body.chave.trim() : '';
      if(!UUID_RE.test(chave)) return json(res, 400, {error: 'Essa chave não tem o formato do Hevy.'});
      const teste = await buscar('https://api.hevyapp.com/v1/user/info', {headers: {'api-key': chave}});
      if(teste.status === 401 || teste.status === 403) return json(res, 400, {error: 'O Hevy recusou essa chave. Confere se o Hevy Pro está ativo.'});
      if(!teste.ok) throw new Error(`Hevy respondeu ${teste.status} ao testar a chave`);
      await salvarConexaoSaude(user.id, {hevy_api_key: chave, hevy_sync_em: null});
    } else if(body.acao === 'desligar_hevy'){
      await salvarConexaoSaude(user.id, {hevy_api_key: null, hevy_sync_em: null});
    } else if(body.acao === 'gerar_chave_iphone'){
      const {chave, hash} = novaChaveSaude();
      await salvarConexaoSaude(user.id, {apple_token_hash: hash, apple_recebido_em: null});
      extra = {chave_iphone: chave};
    } else if(body.acao === 'desligar_iphone'){
      await salvarConexaoSaude(user.id, {apple_token_hash: null, apple_recebido_em: null});
    } else {
      return json(res, 400, {error: 'ação inválida'});
    }
    json(res, 200, Object.assign(estado(await lerConexaoSaude(user.id)), extra));
  }catch(e){
    fail(res, e, 'saude/conexoes');
  }
}
