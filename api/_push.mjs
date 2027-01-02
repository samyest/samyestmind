import crypto from 'node:crypto';
import {buscar, env} from './_lib.mjs';

// Web Push sem biblioteca: o projeto não tem pacotes (RFC 0014). São duas partes, a
// assinatura que diz quem manda (VAPID, RFC 8292) e a criptografia do texto, que só
// o aparelho abre (RFC 8291, aes128gcm).

/* ---------- Chave do servidor ---------- */

// VAPID_PRIVATE_KEY guarda só o número privado, em base64url. A pública sai dele, e
// assim não existe uma segunda variável para ficar trocada.
let chaves = null;
export function chavesVapid(){
  const privada = env('VAPID_PRIVATE_KEY').trim();
  if(chaves && chaves.privada === privada) return chaves;
  const d = Buffer.from(privada, 'base64url');
  if(d.length !== 32) throw new Error('VAPID_PRIVATE_KEY inválida');
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(d);
  const ponto = ecdh.getPublicKey();
  const key = crypto.createPrivateKey({format: 'jwk', key: {
    kty: 'EC', crv: 'P-256', d: d.toString('base64url'),
    x: ponto.subarray(1, 33).toString('base64url'), y: ponto.subarray(33).toString('base64url')
  }});
  chaves = {privada, key, publica: ponto.toString('base64url')};
  return chaves;
}

// A Apple pede para não refazer a assinatura a cada aviso. Uma por serviço, guardada
// enquanto a função estiver viva.
const assinaturas = new Map();
function autorizacao(origem){
  const {key, publica} = chavesVapid();
  const agora = Math.floor(Date.now() / 1000);
  const guardada = assinaturas.get(origem);
  if(guardada && guardada.publica === publica && guardada.ate - agora > 3600) return guardada.valor;
  const ate = agora + 12 * 3600;
  const parte = (o)=>Buffer.from(JSON.stringify(o)).toString('base64url');
  const texto = `${parte({typ: 'JWT', alg: 'ES256'})}.${parte({aud: origem, exp: ate, sub: 'https://samyestmind.vercel.app'})}`;
  const assinatura = crypto.sign('sha256', Buffer.from(texto), {key, dsaEncoding: 'ieee-p1363'}).toString('base64url');
  const valor = `vapid t=${texto}.${assinatura}, k=${publica}`;
  assinaturas.set(origem, {publica, ate, valor});
  return valor;
}

/* ---------- Criptografia ---------- */

const hmac = (chave, dado)=>crypto.createHmac('sha256', chave).update(dado).digest();

// par e sal só vêm de fora no teste, para conferir com o exemplo da RFC 8291.
export function criptografar(texto, p256dh, auth, {par, sal} = {}){
  const publicaDele = Buffer.from(p256dh, 'base64url');
  const segredoDele = Buffer.from(auth, 'base64url');
  const meu = par || crypto.createECDH('prime256v1');
  if(!par) meu.generateKeys();
  const minhaPublica = meu.getPublicKey();
  const s = sal || crypto.randomBytes(16);
  const um = Buffer.from([1]);

  const prkChave = hmac(segredoDele, meu.computeSecret(publicaDele));
  const ikm = hmac(prkChave, Buffer.concat([Buffer.from('WebPush: info\0'), publicaDele, minhaPublica, um]));
  const prk = hmac(s, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), um])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), um])).subarray(0, 12);

  const cifra = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  // 0x02 marca o último (e único) bloco.
  const corpo = Buffer.concat([cifra.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), cifra.final(), cifra.getAuthTag()]);
  const cabeca = Buffer.alloc(21);
  s.copy(cabeca);
  cabeca.writeUInt32BE(4096, 16);
  cabeca[20] = minhaPublica.length;
  return Buffer.concat([cabeca, minhaPublica, corpo]);
}

/* ---------- Envio ---------- */

// O endereço veio de um navegador. Sem esta lista, o nosso servidor chamaria qualquer
// site que alguém cadastrasse (SEC-101). O banco já confere; aqui confere de novo.
const SERVICOS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
export function servicoDeAviso(endereco){
  let u;
  try{ u = new URL(endereco); }catch(e){ return null; }
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && SERVICOS.test(u.hostname) ? u : null;
}

// Devolve 'ok', 'morto' (o aparelho não existe mais) ou 'falhou' (vale tentar de novo).
export async function mandarAviso(aparelho, aviso, validadeSeg){
  const u = servicoDeAviso(aparelho.endereco);
  if(!u) return 'morto';
  let res;
  try{
    res = await buscar(u.href, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        Authorization: autorizacao(u.origin),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(Math.max(60, Math.round(validadeSeg))),
        Urgency: 'high'
      },
      body: criptografar(JSON.stringify(aviso), aparelho.p256dh, aparelho.auth)
    }, 6000);
  }catch(e){
    console.error('[lembretes] sem resposta de', u.hostname, e.name);
    return 'falhou';
  }
  if(res.ok) return 'ok';
  if(res.status === 404 || res.status === 410) return 'morto';
  // Só o serviço e o motivo: o endereço completo identifica o aparelho.
  console.error('[lembretes]', u.hostname, res.status, (await res.text().catch(()=>'')).slice(0, 200));
  return 'falhou';
}

/* ---------- Texto ---------- */

export function textoDoAviso(l){
  if(l.tipo === 'resumo'){
    const partes = [];
    if(l.tarefas) partes.push(l.tarefas === 1 ? '1 tarefa' : `${l.tarefas} tarefas`);
    if(l.eventos) partes.push(l.eventos === 1 ? '1 evento' : `${l.eventos} eventos`);
    return {titulo: `Você tem ${partes.join(' e ')} hoje`, corpo: 'Toque para ver o seu dia.'};
  }
  // Com o nome escondido, o banco nem manda o título (SEC-102).
  const titulo = l.titulo || 'Você tem um compromisso';
  const f = l.faltam;
  const falta = f < 60 ? `${f} ${f === 1 ? 'minuto' : 'minutos'}` : f < 90 ? '1 hora' : `${Math.round(f / 60)} horas`;
  const corpo = f <= 0 ? `Agora, às ${l.relogio}`
    : l.dias === 1 && f > 120 ? `Amanhã, às ${l.relogio}`
    : `Às ${l.relogio}, em ${falta}`;
  return {titulo, corpo};
}
