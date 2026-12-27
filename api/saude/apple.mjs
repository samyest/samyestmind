import {usuarioPorChaveSaude, salvarConexaoSaude, gravarTreinosSaude, rpcAdmin, json, fail, allowMethods, readJson} from '../_lib.mjs';

// Recebe do iPhone os dados do Apple Watch (RFC 0007, SEC-094). Site não lê o
// app Saúde, então quem manda é o iPhone, em um de dois formatos:
//   - Atalhos:             {"dia":"2026-12-25","passos":8000,"kcal_ativas":450}
//   - Health Auto Export:  {"data":{"metrics":[...],"workouts":[...]}}

const MAX_DIAS = 400;
const MAX_TREINOS = 500;

// Teto de cada campo: acima dele é unidade trocada ou lixo, e o valor é ignorado.
const LIMITES = {
  passos: 100000, kcal_ativas: 10000, kcal_repouso: 5000,
  exercicio_min: 1440, sono_min: 1440, fc_repouso: 220
};

// O app soma as leituras do dia; frequência em repouso fica com a última.
const METRICAS = {
  step_count: 'passos',
  active_energy: 'kcal_ativas',
  active_energy_burned: 'kcal_ativas',
  basal_energy: 'kcal_repouso',
  basal_energy_burned: 'kcal_repouso',
  resting_energy: 'kcal_repouso',
  apple_exercise_time: 'exercicio_min',
  resting_heart_rate: 'fc_repouso'
};

// O Atalhos em português pode mandar "8.432" ou "412,5" como texto.
export function lerNumero(v){
  if(typeof v === 'number') return Number.isFinite(v) ? v : null;
  if(typeof v !== 'string') return null;
  let t = v.trim().replace(/[^\d.,-]/g, '');
  if(!t) return null;
  if(t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if(/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function campoValido(campo, v){
  const n = lerNumero(v);
  if(n === null || n < 0 || n > LIMITES[campo]) return null;
  return campo === 'passos' ? Math.round(n) : Math.round(n * 10) / 10;
}

function hojeSP(){
  return new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/Sao_Paulo'}).format(new Date());
}

// A data já vem no fuso do aparelho: os dez primeiros caracteres são o dia
// certo. Passar por Date jogaria a noite para o dia seguinte.
function diaDe(v){
  const m = typeof v === 'string' && v.match(/^(\d{4}-\d{2}-\d{2})/);
  if(!m) return null;
  const d = new Date(`${m[1]}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === m[1] ? m[1] : null;
}

// "2024-02-06 14:30:00 -0800" não é ISO, e nem todo motor aceita.
export function lerInstante(v){
  if(typeof v !== 'string') return null;
  const m = v.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.\d+)? ?(Z|[+-]\d{2}:?\d{2})$/);
  if(!m) return null;
  const fuso = m[3] === 'Z' ? 'Z' : m[3].replace(/^([+-]\d{2}):?(\d{2})$/, '$1:$2');
  const d = new Date(`${m[1]}T${m[2]}${fuso}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function emKcal(qtd, unidade){
  const n = lerNumero(qtd);
  return n !== null && /^kj$/i.test(String(unidade || '')) ? n / 4.184 : n;
}

function diasDoAtalho(body){
  const lista = Array.isArray(body.dias) ? body.dias : [body];
  return lista.filter(d=>d && typeof d === 'object').map(d=>{
    const linha = {day: d.dia ? diaDe(d.dia) : hojeSP()};
    if(!linha.day) return null;
    for(const campo of Object.keys(LIMITES)) linha[campo] = campo in d ? campoValido(campo, d[campo]) : null;
    if(linha.sono_min === null && 'sono_horas' in d){
      const h = lerNumero(d.sono_horas);
      if(h !== null) linha.sono_min = campoValido('sono_min', h * 60);
    }
    return linha;
  }).filter(Boolean);
}

export function diasDoExport(metricas){
  const dias = new Map();
  const diaDaLeitura = (v)=>{
    const day = diaDe(v);
    if(!day) return null;
    if(!dias.has(day)) dias.set(day, {day, passos: null, kcal_ativas: null, kcal_repouso: null, exercicio_min: null, sono_min: null, fc_repouso: null});
    return dias.get(day);
  };
  metricas.forEach(m=>{
    if(!m || !Array.isArray(m.data)) return;
    if(m.name === 'sleep_analysis'){
      // Com "Summarize Data" desligado vem um trecho por linha, em qty/value.
      m.data.forEach(p=>{
        if(!p) return;
        const trecho = typeof p.value === 'string';
        if(trecho && !/^(asleep|core|rem|deep|unspecified)$/i.test(p.value)) return;
        const horas = lerNumero(trecho ? p.qty : p.totalSleep !== undefined ? p.totalSleep : p.asleep);
        // O sono conta no dia em que a pessoa acorda.
        const d = horas === null ? null : diaDaLeitura(trecho ? (p.endDate || p.end || p.date) : (p.sleepEnd || p.date));
        if(d) d.sono_min = (d.sono_min || 0) + horas * 60;
      });
      return;
    }
    const campo = Object.prototype.hasOwnProperty.call(METRICAS, m.name) ? METRICAS[m.name] : null;
    if(!campo) return;
    m.data.forEach(p=>{
      const v = p && (campo.startsWith('kcal') ? emKcal(p.qty, m.units) : lerNumero(p.qty !== undefined ? p.qty : p.Avg));
      const d = v === null || v === undefined ? null : diaDaLeitura(p.date);
      if(d) d[campo] = campo === 'fc_repouso' ? v : (d[campo] || 0) + v;
    });
  });
  return [...dias.values()].map(d=>{
    for(const campo of Object.keys(LIMITES)) if(d[campo] !== null) d[campo] = campoValido(campo, d[campo]);
    return d;
  });
}

function treinosDoExport(userId, treinos){
  const linhas = new Map();
  treinos.slice(0, MAX_TREINOS).forEach(w=>{
    const inicio = w && lerInstante(w.start);
    if(!inicio) return;
    const fim = lerInstante(w.end);
    const energia = w.activeEnergyBurned || w.activeEnergy;
    const kcal = energia && !Array.isArray(energia) ? emKcal(energia.qty, energia.units) : null;
    const id = String(w.id || inicio.toISOString()).slice(0, 120);
    linhas.set(id, {
      user_id: userId,
      fonte: 'apple',
      externo_id: id,
      titulo: String(w.name || 'Treino').slice(0, 160),
      inicio: inicio.toISOString(),
      fim: fim ? fim.toISOString() : null,
      series: null,
      volume_kg: null,
      kcal: kcal !== null && kcal >= 0 && kcal <= LIMITES.kcal_ativas ? Math.round(kcal) : null,
      exercicios: [],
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
    if(!body || Array.isArray(body)) return json(res, 400, {error: 'corpo inválido'});

    const doExport = body.data && typeof body.data === 'object' ? body.data : null;
    const recebidos = doExport
      ? diasDoExport(Array.isArray(doExport.metrics) ? doExport.metrics : [])
      : diasDoAtalho(body);
    // Dia repetido no mesmo envio derruba o upsert inteiro: fica o último.
    const dias = [...new Map(recebidos.filter(d=>Object.keys(LIMITES).some(c=>d[c] !== null)).map(d=>[d.day, d])).values()]
      .sort((a, b)=>b.day.localeCompare(a.day)).slice(0, MAX_DIAS);
    const treinos = doExport && Array.isArray(doExport.workouts) ? treinosDoExport(userId, doExport.workouts) : [];
    if(!dias.length && !treinos.length) return json(res, 400, {error: 'nenhum dado reconhecido'});

    if(dias.length) await rpcAdmin('gravar_saude_dias', {p_user: userId, p_dias: dias});
    if(treinos.length) await gravarTreinosSaude(treinos);
    await salvarConexaoSaude(userId, {apple_recebido_em: new Date().toISOString()});
    json(res, 200, {ok: true, dias: dias.length, treinos: treinos.length});
  }catch(e){
    fail(res, e, 'saude/apple');
  }
}
