import crypto from 'node:crypto';
import {env, bearerToken, rpcAdmin, json, fail, allowMethods} from '../_lib.mjs';
import {mandarAviso, textoDoAviso} from '../_push.mjs';

// Quem chama é o relógio do banco, a cada minuto em que algo vence (RFC 0014). O corpo
// da requisição é ignorado: texto e destinatário saem só do banco (SEC-100).
const resumoDe = (v)=>crypto.createHash('sha256').update(String(v)).digest();
const JUNTOS = 20;
const TOLERANCIA_SEG = 10 * 60;

export default async function handler(req, res){
  if(!allowMethods(req, res, ['POST'])) return;
  try{
    // Comparar os resumos deixa os dois lados do mesmo tamanho, sem entregar pelo
    // tempo de resposta quantas letras acertaram.
    const veio = bearerToken(req);
    if(!veio || !crypto.timingSafeEqual(resumoDe(veio), resumoDe(env('LEMBRETES_SEGREDO')))) return json(res, 401, {error: 'não autorizado'});

    const lista = await rpcAdmin('reservar_lembretes', {});
    const fila = lista.flatMap(l=>(l.aparelhos || []).map(aparelho=>({l, aparelho})));
    const entregues = new Set(), mortos = new Set();
    const trabalhar = async ()=>{
      for(let x; (x = fila.shift());){
        const {l, aparelho} = x;
        const aviso = {...textoDoAviso(l), tag: l.origem, abrir: l.tipo === 'resumo' ? '' : `${l.tipo === 'rotina' ? 'r' : 't'}-${l.item}`};
        const validade = (new Date(l.hora).getTime() - Date.now()) / 1000 + TOLERANCIA_SEG;
        const r = await mandarAviso(aparelho, aviso, validade);
        if(r === 'ok') entregues.add(l);
        else if(r === 'morto') mortos.add(aparelho.id);
      }
    };
    await Promise.all(Array.from({length: JUNTOS}, trabalhar));
    if(entregues.size || mortos.size) await rpcAdmin('concluir_lembretes', {
      p_entregues: [...entregues].map(({pessoa, origem, hora})=>({pessoa, origem, hora})),
      p_mortos: [...mortos]
    });
    json(res, 200, {avisos: lista.length, entregues: entregues.size});
  }catch(e){
    fail(res, e, 'lembretes/enviar');
  }
}
