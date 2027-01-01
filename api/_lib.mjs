import crypto from 'node:crypto';

// Arquivos em /api começando com "_" não viram endpoints — só código compartilhado.

// Só eventos: o app não cria nem apaga calendários desde que passou a usar a
// agenda principal. Pedir o escopo amplo daria acesso a mais do que se usa e
// pesa contra na revisão do Google.
export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

export function env(name){
  const v = process.env[name];
  if(!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

// QUA-008: toda chamada de rede daqui tem prazo. Sem ele, um Supabase, Google
// ou Cloudflare que trava segura a função até a Vercel matá-la, e o app
// recebe um erro genérico em vez do 503 de "tente de novo".
const PRAZO_MS = 8000;

export function buscar(url, opcoes, prazoMs){
  return fetch(url, Object.assign({}, opcoes, {signal: AbortSignal.timeout(prazoMs || PRAZO_MS)}));
}

// x-forwarded-host vem do cliente. Se o Location do callback for montado a
// partir dele sem checagem, dá para levar o usuário autenticado para outro
// domínio. Ordem: APP_ORIGIN > origem do GOOGLE_REDIRECT_URI > header, e o
// header só passa se tiver forma de hostname.
const HOST_RE = /^[a-z0-9.-]+(:\d{1,5})?$/i;

function configuredOrigin(){
  if(process.env.APP_ORIGIN) return process.env.APP_ORIGIN.replace(/\/+$/, '');
  if(process.env.GOOGLE_REDIRECT_URI){
    try{ return new URL(process.env.GOOGLE_REDIRECT_URI).origin; }catch(e){}
  }
  if(process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return null;
}

export function appOrigin(req){
  const fixed = configuredOrigin();
  if(fixed) return fixed;
  const proto = req.headers['x-forwarded-proto'] === 'http' ? 'http' : 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  if(!HOST_RE.test(host)) throw new Error('host inválido');
  return `${proto}://${host}`;
}

export function redirectUri(req){
  if(process.env.GOOGLE_REDIRECT_URI) return process.env.GOOGLE_REDIRECT_URI;
  return `${appOrigin(req)}/api/google/callback`;
}

/* ---------- state assinado (CSRF + identidade do usuário) ---------- */

// O HMAC sozinho só prova QUEM pediu a conexão, não quem consentiu: um usuário
// logado podia mandar a própria URL de consentimento para outra pessoa e, se
// ela aprovasse, o refresh token dela era gravado na conta de quem mandou. O
// nonce vai assinado no state e também num cookie HttpOnly deste navegador; o
// callback só aceita quando os dois batem (SEC-036).
export const STATE_COOKIE = 'gcal_oauth';
const STATE_TTL_MS = 10 * 60 * 1000;

export function newNonce(){
  return crypto.randomBytes(16).toString('base64url');
}

// Path restrito ao callback: o cookie não viaja em nenhuma outra requisição.
// SameSite=Lax deixa ele ir na volta do Google, que é navegação de topo (GET).
export function stateCookie(nonce){
  const maxAge = nonce ? STATE_TTL_MS / 1000 : 0;
  return `${STATE_COOKIE}=${nonce || ''}; Path=/api/google/callback; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export function readCookie(req, name){
  for(const part of String(req.headers.cookie || '').split(';')){
    const idx = part.indexOf('=');
    if(idx > -1 && part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

function mesmoValor(a, b){
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function signState(userId, nonce){
  const payload = `${userId}.${Date.now() + STATE_TTL_MS}.${nonce}`;
  const mac = crypto.createHmac('sha256', env('OAUTH_STATE_SECRET')).update(payload).digest('base64url');
  return `${Buffer.from(payload).toString('base64url')}.${mac}`;
}

// Devolve o userId só se o state é autêntico, está no prazo e foi iniciado
// neste navegador (nonce igual ao do cookie). Qualquer outra coisa é null.
export function verifyState(state, cookieNonce){
  if(typeof state !== 'string' || !state.includes('.')) return null;
  const idx = state.lastIndexOf('.');
  const encoded = state.slice(0, idx);
  const mac = state.slice(idx + 1);
  let payload;
  try{ payload = Buffer.from(encoded, 'base64url').toString('utf8'); }
  catch(e){ return null; }

  const expected = crypto.createHmac('sha256', env('OAUTH_STATE_SECRET')).update(payload).digest('base64url');
  if(!mesmoValor(mac, expected)) return null;

  const [userId, expiresAt, nonce] = payload.split('.');
  if(!userId || !expiresAt || Date.now() > Number(expiresAt)) return null;
  if(!nonce || !cookieNonce || !mesmoValor(nonce, cookieNonce)) return null;
  return userId;
}

/* ---------- Supabase (via REST, sem dependências) ---------- */

// Confirma que o Bearer token vem mesmo de um usuário logado no Supabase.
// Nunca confie num user_id enviado pelo cliente — sempre derive daqui.
export async function userFromRequest(req){
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if(!token) return null;
  const res = await buscar(`${env('SUPABASE_URL')}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: env('SUPABASE_ANON_KEY')
    }
  });
  if(!res.ok) return null;
  const user = await res.json();
  return user && user.id ? user : null;
}

function adminHeaders(){
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json'
  };
}

// null = o usuário não tem credencial. Falha ao consultar NÃO é "sem
// credencial": devolver null aqui fazia o app concluir que a conta foi
// desconectada e parar o sync por causa de uma instabilidade do Supabase.
export async function getCredential(userId){
  const url = `${env('SUPABASE_URL')}/rest/v1/google_credentials?user_id=eq.${encodeURIComponent(userId)}&select=*`;
  const res = await buscar(url, {headers: adminHeaders()});
  if(!res.ok) throw new Error(`Falha ao ler credencial: ${res.status} ${await res.text()}`);
  const rows = await res.json();
  return rows[0] || null;
}

export async function saveCredential(userId, patch){
  const url = `${env('SUPABASE_URL')}/rest/v1/google_credentials`;
  const res = await buscar(url, {
    method: 'POST',
    headers: Object.assign(adminHeaders(), {Prefer: 'resolution=merge-duplicates,return=representation'}),
    body: JSON.stringify([Object.assign({user_id: userId, updated_at: new Date().toISOString()}, patch)])
  });
  if(!res.ok) throw new Error(`Falha ao salvar credencial: ${await res.text()}`);
  const rows = await res.json();
  return rows[0] || null;
}

export async function deleteCredential(userId){
  const url = `${env('SUPABASE_URL')}/rest/v1/google_credentials?user_id=eq.${encodeURIComponent(userId)}`;
  const res = await buscar(url, {method: 'DELETE', headers: adminHeaders()});
  // Sem esta checagem o disconnect respondia ok com a credencial ainda no
  // banco, e a conexão "voltava sozinha" no próximo carregamento.
  if(!res.ok) throw new Error(`Falha ao apagar credencial: ${res.status} ${await res.text()}`);
}

// Chama uma função do banco como service role. Só para funções que revogam
// EXECUTE de anon e authenticated (registrar_emissao_turn): o resto do app
// fala com o banco pelo token da própria pessoa, com o RLS valendo.
export async function rpcAdmin(fn, args){
  const res = await buscar(`${env('SUPABASE_URL')}/rest/v1/rpc/${encodeURIComponent(fn)}`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(args)
  });
  if(!res.ok) throw new Error(`Falha em ${fn}: ${res.status} ${await res.text()}`);
  return res.json();
}

// Lê do PostgREST com o token de quem fez a requisição: o RLS decide o que
// volta, igual ao que o app veria.
export async function selectComoUsuario(token, caminho){
  const res = await buscar(`${env('SUPABASE_URL')}/rest/v1/${caminho}`, {
    headers: {apikey: env('SUPABASE_ANON_KEY'), Authorization: `Bearer ${token}`}
  });
  if(!res.ok) throw new Error(`Falha ao ler ${caminho.split('?')[0]}: ${res.status} ${await res.text()}`);
  return res.json();
}

/* ---------- Conta (RFC 0013) ---------- */

// Confere a senha entrando de novo no Supabase. A sessão que nasce aqui não sai
// do servidor e some junto com a conta.
export async function senhaConfere(email, senha){
  const res = await buscar(`${env('SUPABASE_URL')}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {apikey: env('SUPABASE_ANON_KEY'), 'Content-Type': 'application/json'},
    body: JSON.stringify({email, password: senha})
  });
  if(res.ok) return 'ok';
  if(res.status === 429) return 'muitas';
  if(res.status === 400 || res.status === 401 || res.status === 403) return 'errada';
  throw new Error(`Falha ao conferir a senha: ${res.status}`);
}

// Só a API de Storage apaga o arquivo de verdade: um DELETE em storage.objects
// tira a linha e deixa a foto guardada.
export async function apagarArquivos(arquivos){
  const porBucket = {};
  for(const a of arquivos) (porBucket[a.bucket] = porBucket[a.bucket] || []).push(a.nome);
  for(const [bucket, nomes] of Object.entries(porBucket)){
    for(let i = 0; i < nomes.length; i += 500){
      const res = await buscar(`${env('SUPABASE_URL')}/storage/v1/object/${encodeURIComponent(bucket)}`, {
        method: 'DELETE',
        headers: adminHeaders(),
        body: JSON.stringify({prefixes: nomes.slice(i, i + 500)})
      });
      if(!res.ok) throw new Error(`Falha ao apagar arquivos de ${bucket}: ${res.status} ${await res.text()}`);
    }
  }
}

export async function apagarUsuario(userId){
  const res = await buscar(`${env('SUPABASE_URL')}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: adminHeaders()
  });
  if(!res.ok && res.status !== 404) throw new Error(`Falha ao apagar a conta: ${res.status} ${await res.text()}`);
}

/* ---------- Saúde (RFC 0007) ---------- */

// A área de Saúde é só da conta dona. Quem decide é a mesma função que as
// policies do banco usam, chamada com o token da pessoa (SEC-093).
export async function saudeLiberada(token){
  const res = await buscar(`${env('SUPABASE_URL')}/rest/v1/rpc/saude_liberada`, {
    method: 'POST',
    headers: {apikey: env('SUPABASE_ANON_KEY'), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
    body: '{}'
  });
  if(!res.ok) throw new Error(`Falha em saude_liberada: ${res.status} ${await res.text()}`);
  return await res.json() === true;
}

// O dono criou a área para si e não passa pela tela de consentimento.
export async function consentiuSaude(userId, token){
  const cabecalhos = {apikey: env('SUPABASE_ANON_KEY'), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'};
  const aceite = await buscar(`${env('SUPABASE_URL')}/rest/v1/saude_consentimentos?user_id=eq.${encodeURIComponent(userId)}&select=user_id`, {headers: cabecalhos});
  // Sem a tabela (saude_convidados.sql ainda não rodou) só o dono passa em saudeLiberada().
  if(aceite.status === 404) return true;
  if(!aceite.ok) throw new Error(`Falha em saude_consentimentos: ${aceite.status} ${await aceite.text()}`);
  if((await aceite.json()).length) return true;
  const res = await buscar(`${env('SUPABASE_URL')}/rest/v1/rpc/saude_dono`, {
    method: 'POST',
    headers: cabecalhos,
    body: '{}'
  });
  if(!res.ok) throw new Error(`Falha em saude_dono: ${res.status} ${await res.text()}`);
  return await res.json() === true;
}

async function adminRest(caminho, opcoes){
  const o = opcoes || {};
  const res = await buscar(`${env('SUPABASE_URL')}/rest/v1/${caminho}`, {
    method: o.method || 'GET',
    headers: Object.assign(adminHeaders(), o.prefer ? {Prefer: o.prefer} : {}),
    body: o.corpo ? JSON.stringify(o.corpo) : undefined
  });
  if(!res.ok) throw new Error(`Falha em ${caminho.split('?')[0]}: ${res.status} ${await res.text()}`);
  return o.method && o.method !== 'GET' ? null : res.json();
}

export async function lerConexaoSaude(userId){
  const linhas = await adminRest(`saude_conexoes?user_id=eq.${encodeURIComponent(userId)}&select=*`);
  return linhas[0] || null;
}

export function salvarConexaoSaude(userId, patch){
  return adminRest('saude_conexoes?on_conflict=user_id', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    corpo: [Object.assign({user_id: userId, updated_at: new Date().toISOString()}, patch)]
  });
}

export function gravarTreinosSaude(linhas){
  return adminRest('saude_treinos?on_conflict=user_id,fonte,externo_id', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    corpo: linhas
  });
}

export function apagarTreinoSaude(userId, fonte, externoId){
  return adminRest(`saude_treinos?user_id=eq.${encodeURIComponent(userId)}&fonte=eq.${encodeURIComponent(fonte)}&externo_id=eq.${encodeURIComponent(externoId)}`, {method: 'DELETE'});
}

// Chave do iPhone: no banco fica só o hash, então nem quem lê a tabela
// consegue mandar dados no lugar da pessoa.
export function novaChaveSaude(){
  const chave = `sm_${crypto.randomBytes(32).toString('base64url')}`;
  return {chave, hash: hashChaveSaude(chave)};
}

function hashChaveSaude(chave){
  return crypto.createHash('sha256').update(chave).digest('hex');
}

// Única entrada sem sessão do Supabase: o iPhone manda os dados sozinho e só
// tem a chave gerada no app. Devolve o dono da chave ou null (SEC-094).
export async function usuarioPorChaveSaude(req){
  // O app do iPhone já traz "Bearer " escrito: colar a chave por cima ou ao lado dá no mesmo.
  const m = String(req.headers.authorization || '').match(/^(?:Bearer\s*){0,2}(sm_[A-Za-z0-9_-]{43})\s*$/i);
  const chave = m && m[1];
  if(!chave) return null;
  const linhas = await adminRest(`saude_conexoes?apple_token_hash=eq.${hashChaveSaude(chave)}&select=user_id`);
  return linhas[0] ? linhas[0].user_id : null;
}

export function bearerToken(req){
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7) : null;
}

/* ---------- Google ---------- */

// Revoga do lado do Google também, senão o acesso continua concedido lá. Prazo
// curto e sem erro: um Google lento não pode impedir que a credencial saia do banco.
export async function revogarGoogle(refreshToken){
  if(!refreshToken) return;
  try{
    await buscar('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({token: refreshToken})
    }, 4000);
  }catch(e){}
}

// Falha passageira ao renovar o token (rede, cota, instabilidade do Google).
// As rotas respondem 503 para o app tentar de novo depois, em vez de
// {connected:false}, que o app trata como conta desconectada.
export class TransientError extends Error {}

// Access tokens duram ~1h; o refresh token guardado gera novos indefinidamente,
// que é o que mantém a conexão viva sem o usuário reconectar.
// null = não há conexão (nunca houve, ou o Google revogou o refresh token).
// credJaLida: quem já leu a credencial passa ela aqui, para não ir ao banco
// duas vezes na mesma requisição (o /api/google/token roda a cada sync).
export async function freshAccessToken(userId, credJaLida){
  const cred = credJaLida || await getCredential(userId);
  if(!cred) return null;

  const stillValid = cred.access_token && cred.expires_at && new Date(cred.expires_at).getTime() - 60000 > Date.now();
  if(stillValid) return cred.access_token;

  let res;
  try{
    res = await buscar('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({
        client_id: env('GOOGLE_CLIENT_ID'),
        client_secret: env('GOOGLE_CLIENT_SECRET'),
        refresh_token: cred.refresh_token,
        grant_type: 'refresh_token'
      })
    });
  }catch(e){
    throw new TransientError(`Google token indisponível: ${e.message}`);
  }

  if(!res.ok){
    // Só apaga a credencial quando o Google confirma que o refresh token
    // morreu mesmo (invalid_grant). Qualquer outro erro (rede, cota,
    // instabilidade momentânea do Google) também vem como 400/401, mas é
    // passageiro — apagar aqui de novo derrubava a conexão à toa e o
    // usuário precisava reconectar bem mais que a cada 7 dias.
    let code = null;
    try{ code = (await res.json()).error; }catch(e){}
    if(code === 'invalid_grant'){
      await deleteCredential(userId);
      return null;
    }
    throw new TransientError(`Google recusou a renovação (${res.status} ${code || 'sem código'})`);
  }

  const tok = await res.json();
  const expiresAt = new Date(Date.now() + (tok.expires_in || 3600) * 1000).toISOString();
  await saveCredential(userId, {access_token: tok.access_token, expires_at: expiresAt});
  return tok.access_token;
}

export function json(res, status, body){
  res.status(status).setHeader('Content-Type', 'application/json');
  // Toda resposta destas rotas é por usuário e algumas carregam access token —
  // nenhuma pode ficar em cache de CDN ou de navegador.
  res.setHeader('Cache-Control', 'no-store, private');
  res.end(JSON.stringify(body));
}

// e.message vaza detalhe interno (nome de variável de ambiente ausente, resposta
// crua do Supabase). O detalhe fica no log da função; o cliente recebe genérico.
export function fail(res, e, tag){
  console.error(`[${tag}]`, e);
  if(e instanceof TransientError){
    res.setHeader('Retry-After', '60');
    return json(res, 503, {error: 'Google indisponível no momento. Tentando de novo em instantes.', transient: true});
  }
  json(res, 500, {error: 'Erro interno. Tente de novo em instantes.'});
}

// Cada rota aceita só os métodos que usa. As outras recebem 405 em vez de
// executar o handler (um GET em /disconnect não deve desconectar nada).
export function allowMethods(req, res, methods){
  if(methods.includes(req.method)) return true;
  res.setHeader('Allow', methods.join(', '));
  json(res, 405, {error: 'método não permitido'});
  return false;
}

// A Vercel entrega req.body já parseado quando o Content-Type é JSON, mas
// cai em string (ou nada) em outros casos. Corpo inválido vira null, não 500.
export function readJson(req){
  if(req.body && typeof req.body === 'object') return req.body;
  if(typeof req.body !== 'string' || !req.body) return {};
  try{
    const v = JSON.parse(req.body);
    return v && typeof v === 'object' ? v : null;
  }catch(e){ return null; }
}
