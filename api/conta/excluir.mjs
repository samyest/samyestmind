import {userFromRequest, getCredential, revogarGoogle, senhaConfere, rpcAdmin, apagarArquivos, apagarUsuario, json, fail, allowMethods, readJson} from '../_lib.mjs';

// Exclui a conta de quem chamou (RFC 0013, SEC-099). O id vem sempre da sessão, e
// a senha é conferida aqui: uma sessão esquecida aberta não basta para apagar tudo.
// A conta sai por último. Se algo falhar antes, a pessoa ainda entra e tenta de novo.
export default async function handler(req, res){
  if(!allowMethods(req, res, ['POST'])) return;
  try{
    const user = await userFromRequest(req);
    if(!user) return json(res, 401, {error: 'não autenticado'});

    const body = readJson(req) || {};
    const senha = typeof body.senha === 'string' ? body.senha : '';
    if(!senha || senha.length > 200) return json(res, 400, {error: 'Digite a sua senha.'});
    const resposta = await senhaConfere(user.email, senha);
    if(resposta === 'muitas') return json(res, 429, {error: 'Muitas tentativas. Espere alguns minutos e tente de novo.'});
    if(resposta !== 'ok') return json(res, 403, {error: 'Senha incorreta. Confira e tente de novo.'});

    const cred = await getCredential(user.id);
    const {arquivos} = await rpcAdmin('preparar_exclusao_conta', {p_user: user.id});
    await apagarArquivos(arquivos || []);
    if(cred) await revogarGoogle(cred.refresh_token);
    await apagarUsuario(user.id);
    json(res, 200, {ok: true});
  }catch(e){
    fail(res, e, 'conta/excluir');
  }
}
