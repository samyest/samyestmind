import {usuarioPorChaveSaude, salvarConexaoSaude, gravarTreinosSaude, apagarTreinoSaude, rpcAdmin, json, fail, allowMethods, readJson} from '../_lib.mjs';

// Recebe do iPhone os dados do Apple Watch (RFC 0007, SEC-094). Site não lê o
// app Saúde, então quem manda é o iPhone, em um de três formatos:
//   - Actually Free Health Data:  {"schema":"open-health-export/v1","metrics":[...],"sleep":[...]}
//   - Atalhos:                    {"dia":"2026-12-25","passos":8000,"kcal_ativas":450}
//   - Health Auto Export:         {"data":{"metrics":[...],"workouts":[...]}}

const MAX_DIAS = 400;
const MAX_TREINOS = 500;
const MAX_AMOSTRAS = 5000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  // Dois números na mesma linha ("10 20") não são um só; "8 432" é milhar.
  if(/\d\s+\d/.test(v) && !/^\D*\d{1,3}(\s\d{3})+(?!\s*\d)/.test(v)) return null;
  let t = v.trim().replace(/[^\d.,-]/g, '');
  if(!t) return null;
  if(t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if(/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// "412.567" kcal tem cara de milhar, mas é decimal com três casas. Vale como
// decimal quando começa em zero, vem entre muitas amostras ou, como milhar,
// passaria do teto do campo. Passo não tem fração: ali é sempre milhar.
function lerAmostra(campo, v, muitas){
  const n = lerNumero(v);
  const m = campo !== 'passos' && typeof v === 'string' ? v.match(/^[^\d-]*(\d{1,3}\.\d{3})(?![\d.,])/) : null;
  if(!m) return n;
  const teto = campo === 'sono_horas' ? 24 : LIMITES[campo];
  return muitas || m[1].startsWith('0') || n > teto ? Number(m[1]) : n;
}

// O Atalhos manda as amostras do dia uma por linha (ou em lista) quando falta
// somar. Juntar os dígitos transformava 10 e 20 em 1.020 passos.
export function somarAmostras(campo, v){
  const partes = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\r\n;]+/).filter(p=>p.trim()) : [v];
  const nums = partes.map(p=>lerAmostra(campo, p, partes.length > 2));
  if(!nums.length || nums.includes(null)) return null;
  return campo === 'fc_repouso' ? nums[nums.length - 1] : nums.reduce((s, n)=>s + n, 0);
}

function campoValido(campo, v){
  const n = lerNumero(v);
  if(n === null || n < 0 || n > LIMITES[campo]) return null;
  return campo === 'passos' ? Math.round(n) : Math.round(n * 10) / 10;
}

const DIA_SP = new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/Sao_Paulo'});
function hojeSP(){
  return DIA_SP.format(new Date());
}

// A data já vem no fuso do aparelho: os dez primeiros caracteres são o dia
// certo. Passar por Date jogaria a noite para o dia seguinte.
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function diaDe(v){
  if(typeof v !== 'string') return null;
  const t = v.trim().toLowerCase();
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  // O Atalhos em português escreve "26/12/2026" ou "26 de dez. de 2026".
  const br = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/);
  const extenso = t.match(/^(\d{1,2}) de ([a-zç]{3})[a-zç]*\.? de (\d{4})(?!\d)/);
  const partes = iso ? [iso[1], iso[2], iso[3]]
    : br ? [br[3], br[2], br[1]]
    : extenso ? [extenso[3], String(MESES.indexOf(extenso[2]) + 1), extenso[1]] : null;
  if(!partes) return null;
  const dia = partes.map((p, i)=>i ? p.padStart(2, '0') : p).join('-');
  const d = new Date(`${dia}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dia ? dia : null;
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

// "Passos", "Kcal ativas" e "kcal_ativas" são o mesmo campo: quem digita no
// Atalhos ganha maiúscula do teclado sem perceber.
function chavesSimples(o){
  const s = Object.create(null);
  for(const [k, v] of Object.entries(o)){
    s[k.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s-]+/g, '_')] = v;
  }
  return s;
}

function listaDoAtalho(body){
  const b = chavesSimples(body);
  return (Array.isArray(b.dias) ? b.dias : [body]).filter(d=>d && typeof d === 'object' && !Array.isArray(d)).map(chavesSimples);
}

function diasDoAtalho(lista){
  return lista.map(d=>{
    const linha = {day: d.dia ? diaDe(d.dia) : hojeSP()};
    if(!linha.day) return null;
    for(const campo of Object.keys(LIMITES)) linha[campo] = campo in d ? campoValido(campo, somarAmostras(campo, d[campo])) : null;
    if(linha.sono_min === null && 'sono_horas' in d){
      const h = somarAmostras('sono_horas', d.sono_horas);
      if(h !== null) linha.sono_min = campoValido('sono_min', h * 60);
    }
    return linha;
  }).filter(Boolean);
}

// O Atalhos mostra a resposta na tela: "nenhum dado reconhecido" sozinho não
// dizia o que mudar. Só fala do que veio no próprio envio, sem repetir valores.
function motivoDaRecusa(lista){
  const campos = [...Object.keys(LIMITES), 'sono_horas'];
  const comCampo = lista.filter(d=>campos.some(c=>c in d));
  if(!comCampo.length) return `Nenhum campo conhecido. Use: ${campos.join(', ')}.`;
  if(comCampo.every(d=>d.dia && !diaDe(d.dia))) return 'Não entendi o campo dia. Use 2026-12-31 ou 31/12/2026, ou tire o campo para valer hoje.';
  const ruins = [...new Set(comCampo.flatMap(d=>campos.filter(c=>c in d)))];
  return `Valor vazio, que não é número ou alto demais em: ${ruins.join(', ')}.`;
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
      updated_at: new Date().toISOString(),
      ...w.detalhes
    });
  });
  return [...linhas.values()];
}

/* Actually Free Health Data: manda cada leitura nova uma vez só, em páginas e
   em UTC. O total do dia é refeito no banco, a partir das leituras guardadas. */

const ehLivre = (body)=>typeof body.schema === 'string' && body.schema.startsWith('open-health-export/');

// [tipo, menor valor, maior valor]
const LEITURAS = {
  step_count: ['passos', 0, LIMITES.passos],
  active_energy: ['kcal_ativas', 0, LIMITES.kcal_ativas],
  apple_exercise_time: ['exercicio_min', 0, LIMITES.exercicio_min],
  resting_heart_rate: ['fc_repouso', 20, LIMITES.fc_repouso],
  heart_rate: ['fc', 20, 250],
  heart_rate_variability: ['vfc_ms', 0, 500],
  weight_body_mass: ['peso_kg', 20, 400]
};
const FASES = {deep: 'profundo', rem: 'rem', core: 'leve', awake: 'acordado', asleep: 'dormindo'};

export const entre = (v, min, max)=>{
  const n = lerNumero(v);
  return n !== null && n >= min && n <= max ? n : null;
};

export function amostrasDoLivre(body){
  const amostras = [];
  const guardar = (tipo, p, de, ate, valor, atraso, fase)=>{
    const inicio = p && lerInstante(de);
    const fim = p && (lerInstante(ate) || inicio);
    if(!inicio || fim < inicio || !UUID_RE.test(p.id) || valor === null) return;
    const day = DIA_SP.format(new Date((atraso ? fim : inicio).getTime() + (atraso || 0)));
    amostras.push({id: p.id, tipo, day, origem: String(p.source || '').replace(/[\u0000-\u001f]/g, '').slice(0, 120), inicio: inicio.toISOString(), fim: fim.toISOString(), valor, fase: fase || null});
  };
  (Array.isArray(body.metrics) ? body.metrics : []).forEach(m=>{
    if(!m || !Object.prototype.hasOwnProperty.call(LEITURAS, m.name) || !Array.isArray(m.data)) return;
    const [tipo, min, max] = LEITURAS[m.name];
    m.data.forEach(p=>p && guardar(tipo, p, p.date, p.end, entre(tipo === 'kcal_ativas' ? emKcal(p.qty, m.units) : p.qty, min, max)));
  });
  // A noite vem em trechos: das 18h em diante, conta no dia em que a pessoa acorda.
  (Array.isArray(body.sleep) ? body.sleep : []).forEach(p=>{
    if(p && Object.prototype.hasOwnProperty.call(FASES, p.stage)) guardar('sono_min', p, p.start, p.end, p.stage === 'awake' ? 0 : 1, 6 * 3600000, FASES[p.stage]);
  });
  return amostras.slice(0, MAX_AMOSTRAS);
}

const NOMES_TREINO = {
  'Traditional Strength Training': 'Musculação', 'Functional Strength Training': 'Treino funcional',
  'Core Training': 'Abdômen', 'Running': 'Corrida', 'Walking': 'Caminhada', 'Hiking': 'Trilha',
  'Cycling': 'Bicicleta', 'Swimming': 'Natação', 'Rowing': 'Remo', 'Elliptical': 'Elíptico',
  'Soccer': 'Futebol', 'Stair Climbing': 'Escada', 'Stair Stepper': 'Escada', 'Jump Rope': 'Pular corda',
  'Dance': 'Dança', 'Boxing': 'Boxe', 'Basketball': 'Basquete', 'Volleyball': 'Vôlei', 'Other': 'Treino'
};

async function receberLivre(userId, body){
  const treinos = treinosDoExport(userId, (Array.isArray(body.workouts) ? body.workouts : []).filter(Boolean).map(w=>({
    id: w.id, start: w.start, end: w.end,
    name: Object.prototype.hasOwnProperty.call(NOMES_TREINO, w.type) ? NOMES_TREINO[w.type] : w.type,
    activeEnergyBurned: {qty: w.activeKcal, units: 'kcal'},
    detalhes: {distancia_km: entre(w.distanceKm, 0, 1000), fc_media: entre(w.avgHr, 20, 250), fc_max: entre(w.maxHr, 20, 250)}
  })));
  const amostras = amostrasDoLivre(body);
  const apagadas = (Array.isArray(body.deleted) ? body.deleted : []).filter(d=>d && UUID_RE.test(d.id)).slice(0, MAX_AMOSTRAS);
  const leiturasFora = apagadas.filter(d=>d.type !== 'workouts').map(d=>d.id);
  if(amostras.length || leiturasFora.length) await rpcAdmin('gravar_saude_amostras', {p_user: userId, p_amostras: amostras, p_apagadas: leiturasFora});
  if(treinos.length) await gravarTreinosSaude(treinos);
  for(const d of apagadas.filter(d=>d.type === 'workouts').slice(0, 50)) await apagarTreinoSaude(userId, 'apple', d.id);
  return {amostras: amostras.length, treinos: treinos.length};
}

export default async function handler(req, res){
  if(!allowMethods(req, res, ['POST'])) return;
  try{
    const userId = await usuarioPorChaveSaude(req);
    if(!userId) return json(res, 401, {error: 'chave inválida'});

    const body = readJson(req);
    if(!body || Array.isArray(body)) return json(res, 400, {error: 'corpo inválido'});

    // Aqui recusar trava a fila do app: ele repete a mesma página até dar certo.
    // Então página só com dado que não usamos também responde ok.
    if(ehLivre(body)){
      if(body.test === true) return json(res, 200, {ok: true, aviso: 'Funcionou! Agora toque em Save.'});
      const recebido = await receberLivre(userId, body);
      await salvarConexaoSaude(userId, {apple_recebido_em: new Date().toISOString()});
      return json(res, 200, Object.assign({ok: true}, recebido));
    }

    const doExport = body.data && typeof body.data === 'object' ? body.data : null;
    const doAtalho = doExport ? [] : listaDoAtalho(body);
    const recebidos = doExport
      ? diasDoExport(Array.isArray(doExport.metrics) ? doExport.metrics : [])
      : diasDoAtalho(doAtalho);
    // Dia repetido no mesmo envio derruba o upsert inteiro: fica o último.
    const dias = [...new Map(recebidos.filter(d=>Object.keys(LIMITES).some(c=>d[c] !== null)).map(d=>[d.day, d])).values()]
      .sort((a, b)=>b.day.localeCompare(a.day)).slice(0, MAX_DIAS);
    const treinos = doExport && Array.isArray(doExport.workouts) ? treinosDoExport(userId, doExport.workouts) : [];
    if(!dias.length && !treinos.length) return json(res, 400, {error: doExport ? 'Nenhuma métrica ou treino reconhecido no envio.' : motivoDaRecusa(doAtalho)});

    if(dias.length) await rpcAdmin('gravar_saude_dias', {p_user: userId, p_dias: dias});
    if(treinos.length) await gravarTreinosSaude(treinos);
    await salvarConexaoSaude(userId, {apple_recebido_em: new Date().toISOString()});
    json(res, 200, {ok: true, dias: dias.length, treinos: treinos.length});
  }catch(e){
    fail(res, e, 'saude/apple');
  }
}
