import crypto from 'node:crypto';
import {usuarioPorChaveSaude, salvarConexaoSaude, gravarTreinosSaude, apagarTreinoSaude, rpcAdmin, json, fail, allowMethods, readJson} from '../_lib.mjs';
import {lerInstante, entre} from './apple.mjs';

// Recebe do Android os dados do Health Connect (RFC 0008, SEC-094). Quem envia é
// o app HC Webhook, com a configuração que o próprio site gera: passos e calorias
// vêm como total do dia, já sem repetição entre relógio e celular.

const MAX_AMOSTRAS = 20000;
const MAX_TREINOS = 500;
const MAX_DIAS = 400;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Constantes do Health Connect. 3 (fora da cama) e 0 (desconhecido) não contam.
const FASES = {1: 'acordado', 2: 'dormindo', 4: 'leve', 5: 'profundo', 6: 'rem', 7: 'acordado'};
const RESPIRACAO_GUIADA = '33';
const TREINOS = {
  0: 'Treino', 2: 'Badminton', 4: 'Beisebol', 5: 'Basquete', 8: 'Bicicleta', 9: 'Bicicleta ergométrica',
  10: 'Treino funcional', 11: 'Boxe', 13: 'Calistenia', 16: 'Dança', 25: 'Elíptico', 26: 'Aula coletiva',
  32: 'Golfe', 33: 'Respiração guiada', 34: 'Ginástica', 35: 'Handebol', 36: 'HIIT', 37: 'Trilha',
  44: 'Artes marciais', 46: 'Remo', 48: 'Pilates', 51: 'Escalada', 53: 'Remo', 54: 'Remo', 55: 'Rúgbi',
  56: 'Corrida', 57: 'Esteira', 60: 'Patinação', 64: 'Futebol', 66: 'Squash', 68: 'Escada', 69: 'Escada',
  70: 'Musculação', 71: 'Alongamento', 72: 'Surfe', 73: 'Natação', 74: 'Natação', 75: 'Tênis de mesa',
  76: 'Tênis', 78: 'Vôlei', 79: 'Caminhada', 81: 'Musculação', 83: 'Ioga'
};
const RELOGIOS = [1, 4, 6]; // relógio, anel e pulseira

const lista = (v)=>Array.isArray(v) ? v.filter(x=>x && typeof x === 'object') : [];

// Leitura resumida não tem id próprio: o mesmo horário gera sempre o mesmo.
function idDe(...partes){
  const h = crypto.createHash('sha256').update(partes.join('|')).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

function idDoRegistro(r){
  const id = r.metadata && r.metadata.id;
  return UUID_RE.test(id) ? id.toLowerCase() : null;
}

// O horário vem com o fuso do celular: o dia é o de lá, não o do servidor. Sem
// fuso (app configurado à mão em UTC), vale São Paulo.
function diaLocal(v, atraso){
  const t = lerInstante(v);
  const m = t && String(v).match(/([+-])(\d{2}):?(\d{2})$/);
  if(!t) return null;
  const fuso = m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60000 : -180 * 60000;
  return new Date(t.getTime() + fuso + (atraso || 0)).toISOString().slice(0, 10);
}

function origemDe(r){
  const m = r.metadata || {};
  const relogio = m.device && RELOGIOS.includes(Number(m.device.type));
  return `${relogio ? 'watch ' : ''}${String(m.data_origin || '')}`.replace(/[\u0000-\u001f]/g, '').slice(0, 120);
}

// Total do dia começa à meia-noite do celular. O dia mais antigo da janela vem
// cortado, então vale o maior valor já visto (gravar_saude_dias).
export function diasDoAndroid(body){
  const dias = new Map();
  const somar = (registros, campo, valor)=>lista(registros).forEach(r=>{
    const de = lerInstante(r.start_time), ate = lerInstante(r.end_time);
    if(!de || !ate || !(/T00:00/.test(r.start_time) || ate - de >= 2 * 3600000)) return;
    const v = valor(r), day = diaLocal(r.start_time);
    if(v === null) return;
    if(!dias.has(day)) dias.set(day, {day, passos: null, kcal_ativas: null, kcal_repouso: null, exercicio_min: null, sono_min: null, fc_repouso: null});
    const d = dias.get(day);
    d[campo] = Math.max(d[campo] || 0, v);
  });
  somar(body.steps, 'passos', r=>{ const n = entre(r.count, 0, 100000); return n === null ? null : Math.round(n); });
  somar(body.active_calories, 'kcal_ativas', r=>entre(r.calories, 0, 10000));
  somar(body.total_calories, 'total', r=>entre(r.calories, 0, 15000));
  return [...dias.values()].map(({total, ...d})=>{
    if(d.kcal_ativas !== null) d.kcal_ativas = Math.round(d.kcal_ativas * 10) / 10;
    if(total && d.kcal_ativas !== null && total > d.kcal_ativas) d.kcal_repouso = entre(Math.round(total - d.kcal_ativas), 0, 5000);
    return d;
  }).filter(d=>d.passos !== null || d.kcal_ativas !== null).slice(0, MAX_DIAS);
}

export function amostrasDoAndroid(body){
  const amostras = [];
  const guardar = (tipo, id, r, de, ate, valor, x)=>{
    const inicio = lerInstante(de), fim = lerInstante(ate) || inicio;
    if(!inicio || fim < inicio || valor === null) return;
    const noite = tipo === 'sono_min';
    amostras.push(Object.assign({
      id, tipo, day: diaLocal(noite ? ate : de, noite ? 6 * 3600000 : 0), origem: origemDe(r),
      inicio: inicio.toISOString(), fim: fim.toISOString(), valor, fase: null, grupo: null
    }, x));
  };
  const pontual = (registros, tipo, campo, min, max, resumida)=>lista(registros).forEach(r=>{
    guardar(tipo, (!resumida && idDoRegistro(r)) || idDe(tipo, lerInstante(r.time)), r, r.time, null, entre(r[campo], min, max));
  });
  pontual(body.heart_rate, 'fc', 'bpm', 20, 250, true);
  pontual(body.heart_rate_variability, 'vfc_ms', 'rmssd_millis', 0, 500, true);
  pontual(body.resting_heart_rate, 'fc_repouso', 'bpm', 20, 220);
  pontual(body.weight, 'peso_kg', 'kilograms', 20, 400);

  lista(body.sleep).forEach(s=>{
    const fim = lerInstante(s.session_end_time);
    const seg = entre(s.duration_seconds, 1, 86400);
    if(!fim || seg === null) return;
    const grupo = idDoRegistro(s) || idDe('noite', fim);
    const trechos = lista(s.stages);
    trechos.forEach(t=>{
      const fase = FASES[t.stage];
      if(fase) guardar('sono_min', idDe('sono', grupo, lerInstante(t.start_time), fase), s, t.start_time, t.end_time, fase === 'acordado' ? 0 : 1, {fase, grupo});
    });
    // Pulseira simples manda só o começo e o fim da noite.
    if(!trechos.length){
      amostras.push({
        id: idDe('sono', grupo), tipo: 'sono_min', day: diaLocal(s.session_end_time, 6 * 3600000), origem: origemDe(s),
        inicio: new Date(fim.getTime() - seg * 1000).toISOString(), fim: fim.toISOString(), valor: 1, fase: 'dormindo', grupo
      });
    }
  });

  // O Health Connect não tem "minutos de exercício": vale a duração dos treinos.
  lista(body.exercise).forEach(e=>{
    if(String(e.type) === RESPIRACAO_GUIADA) return;
    guardar('exercicio_min', idDoRegistro(e) || idDe('treino', e.start_time), e, e.start_time, e.end_time, entre(Number(e.duration_seconds) / 60, 0, 1440));
  });
  return amostras.slice(0, MAX_AMOSTRAS);
}

export function treinosDoAndroid(userId, body){
  const linhas = new Map();
  lista(body.exercise).slice(0, MAX_TREINOS).forEach(e=>{
    const inicio = lerInstante(e.start_time), fim = lerInstante(e.end_time);
    if(!inicio || String(e.type) === RESPIRACAO_GUIADA) return;
    const id = idDoRegistro(e) || idDe('treino', e.start_time);
    const metros = entre(e.distance_meters, 0, 1000000);
    linhas.set(id, {
      user_id: userId,
      fonte: 'android',
      externo_id: id,
      titulo: String((typeof e.title === 'string' && e.title.trim()) || TREINOS[e.type] || 'Treino').slice(0, 160),
      inicio: inicio.toISOString(),
      fim: fim ? fim.toISOString() : null,
      series: null,
      volume_kg: null,
      kcal: null,
      exercicios: [],
      distancia_km: metros === null ? null : Math.round(metros) / 1000,
      fc_media: entre(e.avg_heart_rate_bpm, 20, 250),
      fc_max: entre(e.max_heart_rate_bpm, 20, 250),
      updated_at: new Date().toISOString()
    });
  });
  return [...linhas.values()];
}

export default async function handler(req, res){
  if(!allowMethods(req, res, ['POST'])) return;
  try{
    const userId = await usuarioPorChaveSaude(req);
    if(!userId) return json(res, 401, {error: 'chave inválida'});

    const body = readJson(req);
    if(!body || typeof body !== 'object' || Array.isArray(body)) return json(res, 400, {error: 'corpo inválido'});
    // O botão Testar manda números inventados: responde ok e não guarda nada.
    if(body.test === true) return json(res, 200, {ok: true, teste: true});

    // Recusar trava a fila do app, então envio só com dado que não usamos passa.
    const dias = diasDoAndroid(body), amostras = amostrasDoAndroid(body), treinos = treinosDoAndroid(userId, body);
    const apagados = lista(body.deleted).filter(d=>UUID_RE.test(d.id)).slice(0, MAX_AMOSTRAS);
    if(dias.length) await rpcAdmin('gravar_saude_dias', {p_user: userId, p_dias: dias});
    // Num pedido só: a noite é trocada inteira, e dividida perderia a primeira parte.
    if(amostras.length || apagados.length) await rpcAdmin('gravar_saude_amostras', {p_user: userId, p_amostras: amostras, p_apagadas: apagados.map(d=>d.id)});
    if(treinos.length) await gravarTreinosSaude(treinos);
    for(const d of apagados.filter(d=>d.type === 'exercise').slice(0, 50)) await apagarTreinoSaude(userId, 'android', d.id.toLowerCase());
    await salvarConexaoSaude(userId, {apple_recebido_em: new Date().toISOString()});
    json(res, 200, {ok: true, dias: dias.length, amostras: amostras.length, treinos: treinos.length});
  }catch(e){
    fail(res, e, 'saude/android');
  }
}
