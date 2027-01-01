import {userFromRequest, bearerToken, saudeLiberada, lerConexaoSaude, salvarConexaoSaude, gravarTreinosSaude, apagarTreinoSaude, buscar, json, fail, allowMethods, readJson} from '../_lib.mjs';

// Traz do Hevy o que mudou desde a última vez (RFC 0007). Na primeira, os
// últimos 120 dias. Com {tudo: true} busca esses 120 dias de novo: serve para
// completar treinos guardados antes de cada série ser salva (RFC 0010).

export const config = {maxDuration: 60};

const DIAS_INICIAIS = 120;
const POR_PAGINA = 10;
const MAX_PAGINAS = 20;

function numero(v){
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function linhaDoTreino(userId, w){
  const inicio = new Date(w.start_time);
  if(!w.id || Number.isNaN(inicio.getTime())) return null;
  const fim = new Date(w.end_time);
  let series = 0, volume = 0;
  const exercicios = (Array.isArray(w.exercises) ? w.exercises : []).slice(0, 40).map(ex=>{
    // Aquecimento fica fora do volume, como no próprio Hevy.
    const validas = (Array.isArray(ex.sets) ? ex.sets : []).filter(s=>s && s.type !== 'warmup');
    let topo = null;
    const lista = [];
    validas.forEach(s=>{
      series++;
      if(lista.length < 30) lista.push({kg: numero(s.weight_kg), reps: numero(s.reps), rpe: numero(s.rpe) || null});
      volume += numero(s.weight_kg) * numero(s.reps);
      if(!topo || numero(s.weight_kg) > topo.kg) topo = {kg: numero(s.weight_kg), reps: numero(s.reps)};
    });
    return {nome: String(ex.title || 'Exercício').slice(0, 120), series: validas.length, kg: topo ? topo.kg : 0, reps: topo ? topo.reps : 0, modelo: String(ex.exercise_template_id || '').slice(0, 60), lista};
  });
  return {
    user_id: userId,
    fonte: 'hevy',
    externo_id: String(w.id).slice(0, 120),
    titulo: String(w.title || 'Treino').slice(0, 160),
    inicio: inicio.toISOString(),
    fim: Number.isNaN(fim.getTime()) ? null : fim.toISOString(),
    series,
    volume_kg: Math.round(volume * 10) / 10,
    kcal: null,
    exercicios,
    updated_at: new Date().toISOString()
  };
}

export default async function handler(req, res){
  if(!allowMethods(req, res, ['POST'])) return;
  try{
    const user = await userFromRequest(req);
    if(!user) return json(res, 401, {error: 'não autenticado'});
    if(!await saudeLiberada(bearerToken(req))) return json(res, 403, {error: 'área não disponível nesta conta'});

    const conexao = await lerConexaoSaude(user.id);
    if(!conexao || !conexao.hevy_api_key) return json(res, 200, {conectado: false, treinos: 0});

    // Marcado antes de buscar: um treino salvo durante a busca entra na próxima.
    const comecou = new Date().toISOString();
    const tudo = (readJson(req) || {}).tudo === true;
    const desde = (!tudo && conexao.hevy_sync_em) || new Date(Date.now() - DIAS_INICIAIS * 86400000).toISOString();
    const novos = new Map(), apagados = new Set();
    let pagina = 1, total = 1;
    do{
      const q = new URLSearchParams({page: String(pagina), pageSize: String(POR_PAGINA), since: new Date(desde).toISOString()});
      const r = await buscar(`https://api.hevyapp.com/v1/workouts/events?${q}`, {headers: {'api-key': conexao.hevy_api_key}});
      if(r.status === 401 || r.status === 403) return json(res, 409, {error: 'O Hevy recusou a chave. Gere outra e conecte de novo.'});
      // Sem nada desde a data, o Hevy pode responder 404 em vez de lista vazia.
      if(r.status === 404) break;
      if(!r.ok) throw new Error(`Hevy respondeu ${r.status}`);
      const dados = await r.json();
      total = Number(dados.page_count) || 1;
      // Do mais novo para o mais antigo: vale o primeiro evento de cada treino.
      (Array.isArray(dados.events) ? dados.events : []).forEach(ev=>{
        const id = ev && (ev.type === 'deleted' ? ev.id : ev.workout && ev.workout.id);
        if(!id || novos.has(id) || apagados.has(id)) return;
        if(ev.type === 'deleted'){ apagados.add(id); return; }
        const linha = linhaDoTreino(user.id, ev.workout);
        if(linha) novos.set(id, linha);
      });
    }while(++pagina <= Math.min(total, MAX_PAGINAS));

    if(novos.size) await gravarTreinosSaude([...novos.values()]);
    for(const id of apagados) await apagarTreinoSaude(user.id, 'hevy', id);
    await salvarConexaoSaude(user.id, {hevy_sync_em: comecou});
    json(res, 200, {conectado: true, treinos: novos.size, hevy_sync_em: comecou});
  }catch(e){
    fail(res, e, 'saude/hevy');
  }
}
