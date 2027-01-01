import {userFromRequest, getCredential, deleteCredential, revogarGoogle, json, fail, allowMethods} from '../_lib.mjs';

export default async function handler(req, res){
  if(!allowMethods(req, res, ['POST'])) return;
  try{
    const user = await userFromRequest(req);
    if(!user) return json(res, 401, {error: 'não autenticado'});

    const cred = await getCredential(user.id);
    if(cred) await revogarGoogle(cred.refresh_token);
    await deleteCredential(user.id);
    json(res, 200, {ok: true});
  }catch(e){
    fail(res, e, 'google/disconnect');
  }
}
