// Interface de celular (até 900px): navegação, Hoje, Tarefas, Agenda, Mais, a
// captura rápida e os gestos. As regras de negócio continuam no script.js; aqui
// só se desenha e se chama o que já existe lá (concluir, salvar, sincronizar).
//
// Carrega ANTES do script.js, que já desenha a primeira tela ao iniciar. Por
// isso nada aqui usa state, esc() e companhia fora de função. Todo nome começa
// com "cel": os dois arquivos dividem o mesmo escopo global.

const celTela = window.matchMedia('(max-width:900px)');
function celAtivo(){ return celTela.matches; }

const CEL_ICONES = {
  voltar: '<polyline points="15 18 9 12 15 6"/>',
  seta: '<polyline points="9 18 15 12 9 6"/>',
  mais: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  pontos: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  filtro: '<line x1="4" y1="7" x2="20" y2="7"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="10" y1="17" x2="14" y2="17"/>',
  busca: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  check: '<polyline points="5.5 12.5 10 17 18.5 7.5"/>',
  amanha: '<path d="M5 12h13"/><polyline points="12 6 18 12 12 18"/>',
  atualizar: '<path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>',
  agenda: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  coracao: '<path d="M20.8 5.6a5.5 5.5 0 00-7.8 0L12 6.7l-1-1.1a5.5 5.5 0 00-7.8 7.8L12 22l8.8-8.6a5.5 5.5 0 000-7.8z"/>',
  trofeu: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4z"/><path d="M17 5h3v2a3 3 0 01-3 3M7 5H4v2a3 3 0 003 3"/>',
  paleta: '<path d="M12 3a9 9 0 100 18c1.1 0 1.6-.9 1.2-1.8l-.4-.9c-.5-1.1.3-2.3 1.5-2.3H17a4 4 0 004-4c0-5-4-9-9-9z"/><circle cx="7.5" cy="11" r="1"/><circle cx="11" cy="7.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/>',
  colunas: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="14" rx="1.5"/>',
  sino: '<path d="M6 9a6 6 0 0112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2.2 2.2 0 004 0"/>',
  repete: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/>',
  tomada: '<path d="M9 2v5M15 2v5"/><path d="M6 7h12v4a6 6 0 01-12 0V7z"/><path d="M12 17v5"/>',
  camadas: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  escudo: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/>',
  sair: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  editar: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  camera: '<path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/>',
  balanca: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7.5 10a6.5 6.5 0 019 0l-2.6 2.8a2.8 2.8 0 00-3.8 0L7.5 10z"/>',
  regua: '<rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>',
  fixar: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M12 8v7M9 12l3 3 3-3"/>',
  compartilhar: '<path d="M12 15V3"/><polyline points="8 7 12 3 16 7"/><path d="M8 11H6v10h12V11h-2"/>',
  selecao: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>'
};
function celIcone(nome){
  return `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${CEL_ICONES[nome]}</svg>`;
}

// O iPhone ignora vibrate(); no Android é a confirmação de que o gesto pegou.
function celVibrar(ms){ try{ if(navigator.vibrate) navigator.vibrate(ms || 10); }catch(e){} }

/* ---------- Datas ---------- */
function celSomarDias(iso, n){
  const [y, m, d] = iso.split('-').map(Number);
  return isoDateFromTimestamp(new Date(y, m - 1, d + n).getTime());
}
function celDiaLongo(iso){
  const [y, m, d] = iso.split('-').map(Number);
  return `${DIAS_LONGOS[new Date(y, m - 1, d).getDay()]}, ${d} de ${MESES_LONGOS[m - 1]}`;
}
function celDiaCurto(iso){
  const hoje = todayIso();
  if(iso === hoje) return 'Hoje';
  if(iso === celSomarDias(hoje, 1)) return 'Amanhã';
  if(iso === celSomarDias(hoje, -1)) return 'Ontem';
  const [y, m, d] = iso.split('-').map(Number);
  if(iso > hoje && iso <= celSomarDias(hoje, 6)) return DIAS_LONGOS[new Date(y, m - 1, d).getDay()];
  return `${d} ${MESES_CURTOS[m - 1]}${y === new Date().getFullYear() ? '' : ` ${y}`}`;
}

/* ---------- Linha de tarefa: a mesma em Hoje, Tarefas e Agenda ---------- */
// opts.semDia: a lista já diz o dia. opts.status: mostra a coluna.
// opts.mover: botão de ações. opts.desliza: aceita os gestos laterais; aí o botão
// só aparece para o teclado e o leitor de tela, que não deslizam.
function celLinha(t, opts){
  const o = opts || {};
  const feita = taskColumnType(t) === 'done';
  const edita = canEditTask(t);
  const pode = edita && !feita && !ehEvento(t);
  const ponto = taskDotStyle(t);
  const info = [];
  if(t.time) info.push(`<span class="cel-hora">${esc(String(t.time).slice(0, 5))}</span>`);
  if(!o.semDia && t.date && !(feita && state.hideDateOnDone)) info.push(`<span class="${feita ? '' : taskDateStatus(t)}">${celDiaCurto(t.date)}</span>`);
  if(!feita && t.priority === 'urgent') info.push('<span class="cel-urgente">Urgente</span>');
  else if(!feita && t.priority === 'high') info.push('<span class="cel-alta">Alta</span>');
  if(o.status) info.push(`<span>${esc(taskColumnName(t))}</span>`);
  if(t.client) info.push(`<span>${esc(t.client)}</span>`);
  const projeto = t.project_id && !o.semProjeto ? projectName(t.project_id) : null;
  if(projeto) info.push(`<span>${esc(projeto)}</span>`);
  const quem = t.project_id && t.assigned_to ? getAssigneeLabel(t) : null;
  if(quem && (o.pessoas || quem !== 'Você')) info.push(`<span>${esc(quem.split(/\s+/)[0])}</span>`);
  if(t.routine_id) info.push(`<span class="cel-rotina">${celIcone('repete')}<span class="sr-only">Rotina</span></span>`);
  (t.tags || []).slice(0, 2).forEach(tag=>info.push(`<span>#${esc(tag)}</span>`));

  const escolhendo = state.selecting && state.view === 'kanban';
  const marcada = escolhendo && state.selected.has(t.id);
  const inicio = escolhendo
    ? `<span class="cel-marca ${marcada ? 'marcada' : ''}" aria-hidden="true">${celIcone('check')}</span>`
    : pode
      ? `<button type="button" class="task-concluir" style="${ponto.style}" onclick="celConcluir(event,'${t.id}')" aria-label="Concluir: ${esc(t.title)}">${celIcone('check')}</button>`
      : feita
        ? `<span class="cel-marca marcada" aria-hidden="true">${celIcone('check')}</span>`
        : `<span class="cel-ponto" style="--cor:${taskColor(t)}" aria-hidden="true"></span>`;
  const linha = `
    <div class="task-row com-concluir cel-linha ${feita ? 'cel-feita' : ''} ${marcada ? 'cel-marcada' : ''}" data-tarefa="${t.id}">
      ${inicio}
      <button type="button" class="task-title" ${escolhendo ? `aria-pressed="${marcada}"` : ''} onclick="cardClick(event,'${t.id}')"><span>${esc(t.title)}</span>${feita ? '<span class="sr-only"> (concluída)</span>' : ''}</button>
      ${info.length ? `<div class="cel-info">${info.join('')}</div>` : ''}
      ${(o.mover || o.desliza) && edita && !escolhendo ? `<button type="button" class="cel-linha-mais ${o.mover ? '' : 'so-foco'}" onclick="celAcoesDaTarefa('${t.id}')" aria-label="Ações: ${esc(t.title)}">${celIcone('pontos')}</button>` : ''}
    </div>`;
  if(!o.desliza || !pode) return `<div class="cel-item">${linha}</div>`;
  return `
    <div class="cel-item" data-desliza="${t.id}">
      <span class="cel-fundo cel-fundo-concluir" aria-hidden="true">${celIcone('check')}Concluir</span>
      <span class="cel-fundo cel-fundo-adiar" aria-hidden="true">Adiar${celIcone('amanha')}</span>
      ${linha}
    </div>`;
}

function celGrupo(titulo, tarefas, opts){
  const o = opts || {};
  if(!tarefas.length) return '';
  return `
    <section class="cel-grupo ${o.classe || ''}">
      <h2 class="cel-grupo-titulo">${titulo}<span>${o.total || tarefas.length}</span></h2>
      <div class="cel-lista">${tarefas.map(t=>celLinha(t, o)).join('')}</div>
    </section>`;
}

function celVazio(titulo, texto, acao){
  return `<div class="cel-vazio"><strong>${titulo}</strong><p>${texto}</p>${acao || ''}</div>`;
}

/* ---------- Hoje ---------- */
let celDia = null;            // dia escolhido na faixa da semana; null = hoje
let celSemana = null;         // {dia, rolagem} da faixa das semanas
let celFeitasAbertas = false; // "Concluídas" começa fechado
let celFaltavam = 0;          // para comemorar só na hora em que o dia zera

function celRenderHoje(){
  const hoje = todayIso();
  const dia = celDia || hoje;
  const minhas = personalTasks();
  const feitaEm = (iso)=>minhas.filter(t=>taskColumnType(t) === 'done' && calDateKey(t) === iso);
  const abertas = minhas.filter(t=>taskColumnType(t) !== 'done');
  const porHora = (l)=>sortByDateThenPriority(l).sort((a, b)=>(a.date || '').localeCompare(b.date || '') || (a.time || '99').localeCompare(b.time || '99'));
  const doDia = porHora(abertas.filter(t=>t.date === dia));
  const feitas = feitaEm(dia);
  const h = new Date().getHours();
  const saudacao = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';

  // Três semanas na faixa: a passada, esta e a próxima.
  const [y, m, d] = hoje.split('-').map(Number);
  const domingo = celSomarDias(hoje, -new Date(y, m - 1, d).getDay());
  const comTarefa = new Set(abertas.map(t=>t.date).filter(Boolean));
  const semanas = [-7, 0, 7].map(s=>`<div class="cel-semana">${[0, 1, 2, 3, 4, 5, 6].map(i=>{
    const iso = celSomarDias(domingo, s + i);
    return `<button type="button" class="cel-dia ${iso === hoje ? 'hoje' : ''} ${iso === dia ? 'ativo' : ''}" aria-pressed="${iso === dia}" aria-label="${celDiaLongo(iso)}${iso === hoje ? ', hoje' : ''}${comTarefa.has(iso) ? ', com tarefas' : ''}" onclick="celEscolherDia('${iso}')"><span>${DIAS_CURTOS_CAP[i].slice(0, 3)}</span><b>${+iso.slice(8)}</b><i class="${comTarefa.has(iso) ? 'tem' : ''}"></i></button>`;
  }).join('')}</div>`).join('');

  let corpo;
  if(dia === hoje){
    const atrasadas = porHora(abertas.filter(t=>t.date && t.date < hoje));
    const amanha = porHora(abertas.filter(t=>t.date === celSomarDias(hoje, 1)));
    const semana = porHora(abertas.filter(t=>t.date > celSomarDias(hoje, 1) && t.date <= celSomarDias(hoje, 7)));
    const faltam = doDia.length + atrasadas.length;
    const total = faltam + feitas.length;
    const frase = !total ? '' : !faltam ? 'Tudo feito por hoje.'
      : `${faltam === 1 ? 'Falta 1 tarefa' : `Faltam ${faltam} tarefas`}${feitas.length ? `, ${feitas.length} já ${feitas.length === 1 ? 'foi' : 'foram'}` : ''}.`;
    const zerou = !faltam && celFaltavam > 0;
    celFaltavam = faltam;
    corpo = `
      ${total ? `<div class="cel-andamento ${faltam ? '' : 'completo'} ${zerou ? 'agora' : ''}"><p>${faltam ? '' : celIcone('check')}${frase}</p><div class="cel-barra" aria-hidden="true"><span style="width:${(feitas.length / total * 100).toFixed(1)}%"></span></div></div>` : ''}
      ${celGrupo('Atrasadas', atrasadas, {desliza: true, classe: 'cel-atrasadas'})}
      ${celGrupo('Hoje', doDia, {desliza: true, semDia: true})}
      ${!doDia.length && !atrasadas.length ? celVazio(feitas.length ? 'Você zerou o dia.' : 'Nada para hoje.', feitas.length ? 'Aproveita pra respirar.' : 'O que você marcar pra hoje aparece aqui.', feitas.length ? '' : `<button type="button" class="btn-secondary" onclick="celAbrirCaptura()">${minhas.length ? 'Marcar algo pra hoje' : 'Criar a primeira tarefa'}</button>`) : ''}
      ${celGrupo('Amanhã', amanha, {desliza: true, semDia: true})}
      ${celGrupo('Próximos dias', semana, {desliza: true})}`;
  }else{
    corpo = `
      ${celGrupo(celDiaLongo(dia), doDia, {desliza: true, semDia: true})}
      ${!doDia.length && !feitas.length ? celVazio('Nada marcado.', celDiaLongo(dia), `<button type="button" class="btn-secondary" onclick="celAbrirCaptura()">Marcar algo nesse dia</button>`) : ''}`;
  }

  return `
    <div class="cel-tela">
      <header class="cel-cabeca">
        <h1>${saudacao}, ${esc(getUserName())}</h1>
        <p>${celDiaLongo(hoje)}</p>
      </header>
      <div class="cel-semanas" role="group" aria-label="Escolher o dia">${semanas}</div>
      ${corpo}
      ${feitas.length ? `
      <section class="cel-grupo">
        <button type="button" class="cel-grupo-titulo cel-dobra" aria-expanded="${celFeitasAbertas}" onclick="celAbrirFeitas()">Concluídas<span>${feitas.length}</span>${celIcone('seta')}</button>
        ${celFeitasAbertas ? `<div class="cel-lista">${feitas.map(t=>celLinha(t, {semDia: true})).join('')}</div>` : ''}
      </section>` : ''}
      ${state.metas.precisaSql ? '' : `
      <section class="cel-grupo cel-metas">
        <div class="cel-grupo-linha"><h2 class="cel-grupo-titulo">Metas</h2><button type="button" class="cel-link" onclick="abrirNovaMeta()">Nova meta</button></div>
        <div class="cel-lista">${renderMetasPainel()}</div>
      </section>`}
    </div>`;
}

function celEscolherDia(iso){
  const era = celDia || todayIso();
  if(era === iso) return;
  const bola = celMedirBola('.cel-dia.ativo b');
  celDia = iso === todayIso() ? null : iso;
  skipEntranceOnce = true;
  render();
  celMoverBola('.cel-dia.ativo b', bola);
  celChegar('.cel-tela > .cel-andamento, .cel-tela > .cel-grupo:not(.cel-metas), .cel-tela > .cel-vazio', iso > era ? 1 : -1);
}
function celAbrirFeitas(){
  celFeitasAbertas = !celFeitasAbertas;
  skipEntranceOnce = true;
  render();
  if(!celFeitasAbertas || semMovimento()) return;
  const lista = document.querySelector('.cel-dobra + .cel-lista');
  if(lista) lista.animate([{opacity: 0, clipPath: 'inset(0 0 100% 0 round 16px)'}, {opacity: 1, clipPath: 'inset(0 0 0 0 round 16px)'}], {duration: 260, easing: MOV_CURVA});
}

/* ---------- Tarefas: quadro e lista ---------- */
let celColuna = null;   // chave da coluna aberta; "p:<id>" = coluna de um projeto
const celColunaDoProjeto = {}; // a coluna aberta dentro da página de cada projeto
let celLimite = 60;

function celProjetoAberto(){
  return state.view === 'project' ? state.projects.find(p=>p.id === state.currentProjectId) || null : null;
}

function celAbasDe(cols, tarefas){
  // "Ocultar por padrão" no computador vira uma faixa fina; aqui, vai para o fim.
  const ordem = [...cols.filter(c=>!c.hidden), ...cols.filter(c=>c.hidden)];
  return ordem.map(c=>({
    chave: c.key, nome: c.name, cor: corSegura(c.color), coluna: c,
    lista: sortByDateThenPriority(tarefas.filter(t=>statusVisivel(t, cols) === c.key && !isHiddenFromKanban(t)))
  }));
}
function celColunas(){
  const aberto = celProjetoAberto();
  if(aberto) return celAbasDe(getProjectColumns(aberto), state.tasks.filter(t=>t.project_id === aberto.id && !ehEvento(t) && passaNosFiltrosDoProjeto(t)));
  const abas = celAbasDe(getColumns(), personalTasks().filter(t=>!t.project_id && matchesKanbanFilters(t)));
  const deProjeto = state.tasks.filter(t=>t.project_id && !ehEvento(t) && matchesKanbanFilters(t) && !isHiddenFromKanban(t));
  [...new Set(deProjeto.map(t=>t.project_id))].forEach(pid=>{
    abas.push({chave: `p:${pid}`, nome: projectName(pid) || 'Projeto', projeto: pid, lista: sortByDateThenPriority(deProjeto.filter(t=>t.project_id === pid))});
  });
  return abas;
}
function celAbaAtual(abas){
  const chave = state.view === 'project' ? celColunaDoProjeto[state.currentProjectId] : celColuna;
  return abas.find(a=>a.chave === chave) || abas[0];
}

function celFiltrosLigados(){
  const f = state.filter;
  if(state.view === 'table') return [f.project, f.status, f.client, f.tag, f.tableDate !== 'all' && f.tableDate].filter(Boolean).length;
  const semPrazo = state.view === 'project' && state.projectTasksView === 'calendar';
  return [state.view === 'project' && f.kanbanAssignee, f.kanbanClient, f.kanbanTag, !semPrazo && f.kanbanDate !== 'all' && f.kanbanDate].filter(Boolean).length;
}

function celCampoBusca(idBusca, valor){
  const n = celFiltrosLigados();
  return `
    <div class="cel-busca">
      <label class="cel-busca-campo">${celIcone('busca')}<span class="sr-only">Buscar tarefas</span>
        <input type="search" id="${idBusca}" autocomplete="off" enterkeyhint="search" placeholder="Buscar" value="${esc(valor)}">
      </label>
      <button type="button" class="cel-filtro ${n ? 'ligado' : ''}" onclick="celAbrirFiltros()" aria-label="Filtros${n ? `, ${n} ligado${n > 1 ? 's' : ''}` : ''}">${celIcone('filtro')}${n ? `<b>${n}</b>` : ''}</button>
    </div>`;
}

function celCabecaTarefas(modo, idBusca, valor){
  return `
    <header class="cel-cabeca"><h1>Tarefas</h1></header>
    <div class="cel-segmentos ${modo === 'table' ? 'na-lista' : ''}" role="group" aria-label="Modo de ver">
      <button type="button" class="${modo === 'kanban' ? 'ativo' : ''}" aria-pressed="${modo === 'kanban'}" onclick="celModoTarefas('kanban')">Quadro</button>
      <button type="button" class="${modo === 'table' ? 'ativo' : ''}" aria-pressed="${modo === 'table'}" onclick="celModoTarefas('table')">Lista</button>
    </div>
    ${celCampoBusca(idBusca, valor)}`;
}

function celRenderQuadro(){
  return `
    <div class="cel-tela">
      ${celCabecaTarefas('kanban', 'kf-search', state.filter.kanbanSearch)}
      ${renderBulkBar()}
      ${celCorpoDoQuadro('Toque no + e a tarefa nova já cai aqui.')}
    </div>`;
}
// O quadro dentro do projeto é o mesmo de Tarefas: uma coluna por vez, com os
// três pontos ou o toque longo para mover. Arrastar cartão não funciona com o dedo.
function celProjetoQuadro(mexe){
  return `
    <div class="cel-tela">
      ${celCampoBusca('kf-search', state.filter.kanbanSearch)}
      ${celCorpoDoQuadro(mexe ? 'Toque no + e a tarefa nova já cai aqui.' : 'Quando alguém mover uma tarefa para cá, ela aparece.', {pessoas: true})}
    </div>`;
}

function celCorpoDoQuadro(dica, opts){
  const abas = celColunas();
  const atual = celAbaAtual(abas);
  const filtrando = celFiltrosLigados() || state.filter.kanbanSearch;
  // Achou, mas em outra coluna: diz onde, em vez de "nada".
  const outra = filtrando && !atual.lista.length ? abas.find(a=>a.lista.length) : null;
  const vazio = outra
    ? celVazio('Nada nesta coluna.', `A busca achou ${outra.lista.length} em “${esc(outra.nome)}”.`, `<button type="button" class="btn-secondary" onclick="celAbrirColuna('${outra.chave}')">Abrir ${esc(outra.nome)}</button>`)
    : filtrando
    ? celVazio('Nada com esse filtro.', 'Mude a busca ou limpe os filtros.', '<button type="button" class="btn-secondary" onclick="celLimparFiltros()">Limpar filtros</button>')
    : celVazio('Coluna vazia.', atual.projeto ? 'O botão + cria uma tarefa neste projeto.' : dica);
  return `
      <div class="cel-colunas" role="tablist" aria-label="Colunas">
        ${abas.map(a=>`<button type="button" role="tab" id="cel-aba-${a.chave.replace(/[^\w-]/g, '_')}" class="cel-coluna ${a === atual ? 'ativa' : ''}" aria-selected="${a === atual}" aria-controls="cel-quadro" onclick="celAbrirColuna('${a.chave}')">${a.projeto ? celIcone('camadas') : `<i style="background:${a.cor}"></i>`}${esc(a.nome)}<b>${a.lista.length}</b></button>`).join('')}
      </div>
      <div class="cel-quadro" id="cel-quadro" role="tabpanel" aria-label="${esc(atual.nome)}">
        ${atual.lista.length ? `<div class="cel-lista">${atual.lista.slice(0, celLimite).map(t=>celLinha(t, {mover: true, status: !!atual.projeto, semProjeto: true, ...opts})).join('')}</div>` : vazio}
        ${atual.lista.length > celLimite ? `<button type="button" class="cel-link cel-link-centro" onclick="celLimite+=60;skipEntranceOnce=true;render()">Mostrar mais ${Math.min(60, atual.lista.length - celLimite)}</button>` : ''}
        ${atual.projeto ? `<button type="button" class="cel-link cel-link-centro" onclick="openProjectView('${atual.projeto}')">Abrir o projeto</button>` : ''}
      </div>`;
}

// A busca redesenha só o que vem depois dela: o campo fica o mesmo, com o cursor
// e a letra em composição do teclado do celular no lugar.
function celBuscar(){
  const campo = document.querySelector('#main .cel-busca');
  const novo = document.createElement('div');
  novo.innerHTML = state.view === 'project' ? renderProjectPage() : celDesenhar() || '';
  const outro = novo.querySelector('.cel-busca');
  if(!campo || !outro){ skipEntranceOnce = true; render(); return; }
  while(campo.nextSibling) campo.nextSibling.remove();
  while(outro.nextSibling) campo.parentElement.appendChild(outro.nextSibling);
  celDepoisDeDesenhar(true);
}

function celAbrirColuna(chave){
  const abas = celColunas();
  const de = abas.indexOf(celAbaAtual(abas)), para = abas.findIndex(a=>a.chave === chave);
  if(para < 0) return;
  const faixa = document.querySelector('.cel-colunas');
  const rolagem = faixa ? faixa.scrollLeft : 0;
  if(state.view === 'project') celColunaDoProjeto[state.currentProjectId] = chave;
  else celColuna = chave;
  celLimite = 60;
  skipEntranceOnce = true;
  render();
  if(de === para) return;
  celChegar('#cel-quadro', para > de ? 1 : -1);
  // A faixa nasce de novo a cada render: sai de onde estava e corre até a coluna.
  const nova = document.querySelector('.cel-colunas');
  if(!nova || semMovimento()) return;
  const alvo = nova.scrollLeft;
  nova.scrollLeft = rolagem;
  nova.scrollTo({left: alvo, behavior: 'smooth'});
}

function celModoTarefas(modo){
  if(state.view === modo) return;
  state.selecting = false;
  state.selected.clear();
  state.view = modo;
  celLimite = 60;
  try{ localStorage.setItem('celModoTarefas', modo); }catch(e){}
  skipEntranceOnce = true;
  render();
  if(semMovimento()) return;
  const lado = modo === 'table' ? 1 : -1;
  const seg = document.querySelector('.cel-segmentos');
  if(seg) seg.animate([{transform: `translateX(${lado > 0 ? 0 : 100}%)`}, {transform: `translateX(${lado > 0 ? 100 : 0}%)`}], {duration: 280, easing: MOV_CURVA, pseudoElement: '::before'});
  celChegar('.cel-colunas, #cel-quadro, .cel-busca ~ .cel-grupo, .cel-busca ~ .cel-vazio', lado);
}
function celModoSalvo(){
  try{ return localStorage.getItem('celModoTarefas') === 'table' ? 'table' : 'kanban'; }catch(e){ return 'kanban'; }
}

function celRenderLista(){
  const f = state.filter;
  const projeto = f.project ? state.projects.find(p=>p.id === f.project) : null;
  const colunas = projeto ? getProjectColumns(projeto) : null;
  const lista = (projeto ? state.tasks.filter(t=>t.project_id === projeto.id && !ehEvento(t)) : personalTasks()).filter(t=>
    (!f.status || statusVisivel(t, colunas || columnsForTask(t)) === f.status)
    && (!f.client || t.client === f.client)
    && (!f.tag || taskHasTag(t, f.tag))
    && matchesDateFilter(t, f.tableDate || 'all')
    && matchesKanbanSearch(t, f.search));
  const abertas = sortByDateThenPriority(lista.filter(t=>taskColumnType(t) !== 'done'));
  const feitas = lista.filter(t=>taskColumnType(t) === 'done').sort((a, b)=>String(b.completed_at || b.date || '').localeCompare(String(a.completed_at || a.date || '')));
  let resta = celLimite;
  const partes = GRUPOS_PRAZO.map(([k, nome])=>{
    const g = abertas.filter(t=>grupoDoPrazo(t) === k);
    const mostra = g.slice(0, resta);
    resta -= mostra.length;
    return celGrupo(nome, mostra, {desliza: true, status: true, total: g.length, semDia: k === 'hoje' || k === 'amanha', classe: k === 'atrasadas' ? 'cel-atrasadas' : ''});
  }).join('') + celGrupo('Concluídas', feitas.slice(0, Math.max(0, resta)), {total: feitas.length});
  return `
    <div class="cel-tela">
      ${celCabecaTarefas('table', 'f-search', f.search)}
      ${lista.length ? partes : temFiltroNaTabela()
        ? celVazio('Nada com esse filtro.', 'Mude a busca ou limpe os filtros.', '<button type="button" class="btn-secondary" onclick="celLimparFiltros()">Limpar filtros</button>')
        : celVazio('Nenhuma tarefa ainda.', 'Toque no + para criar a primeira.')}
      ${lista.length > celLimite ? `<button type="button" class="cel-link cel-link-centro" onclick="celLimite+=60;skipEntranceOnce=true;render()">Mostrar mais ${Math.min(60, lista.length - celLimite)}</button>` : ''}
    </div>`;
}

/* ---------- Agenda ---------- */
// A Agenda e o calendário do projeto são o mesmo desenho, cada um com o seu mês e
// o seu dia escolhido.
function celMesNaTela(){ return state.view === 'project' ? state.projCalDate : state.calDate; }
function celDiaDaAgenda(){
  const escolhido = state.view === 'project' ? state.projCalSelectedDate : state.calSelectedDate;
  if(escolhido) return escolhido;
  const d = celMesNaTela(), hoje = todayIso();
  const mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  return hoje.startsWith(mes) ? hoje : `${mes}-01`;
}

// O mês, com o dia escolhido e a lista dele. titulo: h1 na Agenda, h2 no projeto,
// onde o h1 é o nome do projeto.
function celCorpoDoMes(titulo, tarefas, opts, vazio){
  const d = celMesNaTela(), ano = d.getFullYear(), mes = d.getMonth();
  const hoje = todayIso(), dia = celDiaDaAgenda();
  const porDia = groupTasksByCalDate(tarefas);
  const vazios = new Date(ano, mes, 1).getDay();
  const n = new Date(ano, mes + 1, 0).getDate();
  let celulas = '';
  for(let i = 0; i < vazios; i++) celulas += '<span></span>';
  for(let i = 1; i <= n; i++){
    const iso = `${ano}-${String(mes + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
    const l = porDia[iso] || [];
    const abertas = l.filter(t=>taskColumnType(t) !== 'done');
    celulas += `<button type="button" class="cel-cal-dia ${iso === hoje ? 'hoje' : ''} ${iso === dia ? 'ativo' : ''}" id="cel-cal-${iso}" aria-pressed="${iso === dia}" aria-label="${celDiaLongo(iso)}${iso === hoje ? ', hoje' : ''}, ${l.length ? `${l.length} tarefa${l.length > 1 ? 's' : ''}` : 'sem tarefas'}" onclick="celDiaAgenda('${iso}')"><b>${i}</b><span class="cel-cal-pontos">${abertas.slice(0, 3).map(t=>`<i style="background:${taskColor(t)}"></i>`).join('') || (l.length ? '<i class="feito"></i>' : '')}</span></button>`;
  }
  const lista = porDia[dia] || [];
  return `
      <header class="cel-cabeca cel-cabeca-mes">
        <${titulo}>${MESES_LONGOS_CAP[mes]} <span>${ano}</span></${titulo}>
        <div>
          <button type="button" class="cel-redondo" id="cel-mes-antes" onclick="celMes(-1)" aria-label="Mês anterior">${celIcone('voltar')}</button>
          <button type="button" class="cel-redondo" id="cel-mes-depois" onclick="celMes(1)" aria-label="Próximo mês">${celIcone('seta')}</button>
        </div>
      </header>
      <div class="cel-cal" id="cel-cal">
        <div class="cel-cal-semana" aria-hidden="true">${DOW_LETTERS.map(l=>`<span>${l}</span>`).join('')}</div>
        <div class="cel-cal-grade">${celulas}</div>
      </div>
      <section class="cel-grupo" aria-live="polite">
        <h2 class="cel-grupo-titulo">${dia === hoje ? 'Hoje' : celDiaLongo(dia)}${lista.length ? `<span>${lista.length}</span>` : ''}</h2>
        ${lista.length ? `<div class="cel-lista">${lista.map(t=>celLinha(t, {semDia: true, desliza: true, ...opts})).join('')}</div>` : vazio}
      </section>`;
}

function celProjetoAgenda(tarefas, mexe){
  const semPrazo = tarefas.filter(t=>!calDateKey(t)).length;
  return `
    <div class="cel-tela">
      ${celCampoBusca('kf-search', state.filter.kanbanSearch)}
      ${celCorpoDoMes('h2', tarefas, {pessoas: true, semProjeto: true}, mexe
        ? `<button type="button" class="cel-dia-livre" onclick="celCriar()">${celIcone('mais')}Dia livre. Marcar algo?</button>`
        : '<p class="cel-dia-livre">Nada marcado nesse dia.</p>')}
      ${semPrazo ? `<button type="button" class="cel-link cel-link-centro" onclick="setProjectTasksView('kanban')">${semPrazo === 1 ? '1 tarefa sem prazo está' : `${semPrazo} tarefas sem prazo estão`} no quadro</button>` : ''}
    </div>`;
}

function celRenderAgenda(){
  const conectado = isGoogleConnected();
  const google = conectado
    ? (isGoogleExpiringSoon() ? celLinhaGoogle('A conexão com o Google está vencendo', 'Renove para continuar sincronizando.', 'Renovar') : '')
    : googleSemResposta
    ? celLinhaGoogle('O Google não respondeu', 'Suas tarefas estão aqui. Só os eventos podem estar atrasados.', 'Tentar de novo', 'reverGoogle(this)')
    : celLinhaGoogle('Google Agenda', 'Prazos viram eventos, e compromissos viram tarefas.', 'Conectar');
  return `
    <div class="cel-tela">
      ${celCorpoDoMes('h1', personalTasks(), null, `<button type="button" class="cel-dia-livre" onclick="celAbrirCaptura()">${celIcone('mais')}Dia livre. Marcar algo?</button>`)}
      ${google}
    </div>`;
}
function celLinhaGoogle(titulo, texto, acao, fazer){
  return `<div class="cel-google">${celIcone('agenda')}<div><strong>${titulo}</strong><p>${texto}</p></div><button type="button" class="btn-secondary" onclick="${fazer || 'connectGoogleCalendar(this)'}">${acao}</button></div>`;
}
function celDiaAgenda(iso){
  const era = celDiaDaAgenda();
  if(era === iso) return;
  const bola = celMedirBola('.cel-cal-dia.ativo b');
  if(state.view === 'project') state.projCalSelectedDate = iso;
  else state.calSelectedDate = iso;
  skipEntranceOnce = true;
  render();
  celMoverBola('.cel-cal-dia.ativo b', bola);
  celChegar('.cel-cal ~ .cel-grupo', iso > era ? 1 : -1);
}
function celMes(delta){
  skipEntranceOnce = true;
  calNav(delta);
  celChegar('.cel-cabeca-mes > :first-child,.cel-cal-grade, .cel-cal ~ .cel-grupo', delta);
}

/* ---------- Saúde ---------- */
// As contas, as gravações e os cartões de dentro são os do script.js. Aqui muda a
// ordem e o tamanho: primeiro o que se olha e se registra todo dia, e o detalhe
// só quando a pessoa abre.
const celDobras = new Set(); // linhas que estão abertas
let celTendencia = 'passos'; // o gráfico que está na tela

function celSaudeHoje(){
  return `<div class="cel-saude">${renderConviteCelular()}${celSaudeResumo()}${renderDesafioComida(true)}${renderSaudeRelogio()}${renderSaudeDicasHoje()}${renderSaudeTreinos(1, true)}</div>`;
}

function celSaudeResumo(){
  const alvo = metasComida(), comida = comidaDoDia(todayIso());
  const d = state.saude.dias[todayIso()];
  const passos = d && saudeTem(d.passos) ? Number(d.passos) : null;
  const resta = alvo.kcal - comida.kcal;
  const meta = (nome, valor, total, pct)=>`
    <div class="${pct >= 1 ? 'bateu' : ''}">
      <h3>${nome}</h3>
      <p><strong>${valor}</strong> ${total}</p>
      ${renderDesafioBarra(pct)}
    </div>`;
  return `
    <section class="glass panel desafio-macros" id="cel-saude-resumo" data-versao="${todayIso()} ${passos}" aria-label="Metas de hoje">
      <div class="cel-saude-kcal" data-kcal>
        <p><strong>${desafioNum(Math.abs(resta))}</strong> ${resta >= 0 ? 'kcal para a meta' : 'kcal acima da meta'}</p>
        ${renderDesafioBarra(comida.kcal / alvo.kcal)}
        <small>${desafioNum(comida.kcal)} de ${desafioNum(alvo.kcal)} kcal</small>
      </div>
      ${meta('Proteína', `${desafioNum(comida.prot)}g`, `de ${desafioNum(alvo.proteina)}g`, comida.prot / alvo.proteina)}
      ${meta('Passos', passos === null ? '—' : desafioNum(passos), `de ${desafioNum(metaDePassos())}`, (passos || 0) / metaDePassos())}
    </section>`;
}

function celDobra(chave, nome, valor, corpo){
  return `
    <details class="cel-dobra-saude" ${celDobras.has(chave) ? 'open' : ''} ontoggle="celDobras[this.open ? 'add' : 'delete']('${chave}')">
      <summary><span>${nome}</span><b>${valor}</b>${celIcone('seta')}</summary>
      ${corpo}
    </details>`;
}

// Mantém o id e a versão do cartão do computador: é por eles que o
// atualizarDiasSaude() troca só este pedaço quando o celular manda dados.
function celSaudeRelogio(){
  const d = state.saude.dias[todayIso()];
  const versao = esc(d ? `${d.day} ${d.updated_at || ''}` : todayIso());
  if(!d) return `<div id="saude-relogio" data-versao="${versao}">${renderSaudeMovimento()}</div>`;
  const sono = renderSaudeSono(), coracao = renderSaudeCoracao();
  const movimento = saudeTem(d.exercicio_min) ? `${desafioNum(d.exercicio_min)} min de exercício` : saudeTem(d.kcal_ativas) ? `${desafioNum(d.kcal_ativas)} kcal ativas` : Number(d.passos) ? `≈ ${desafioNum(kmPelosPassos(d.passos), 1)} km` : '';
  const fc = saudeTem(d.fc_repouso) ? `${desafioNum(d.fc_repouso)} bpm em repouso` : saudeTem(d.fc_media) ? `${desafioNum(d.fc_media)} bpm de média` : saudeTem(d.vfc_ms) ? `${desafioNum(d.vfc_ms)} ms` : '';
  const linhas = [
    sono ? celDobra('sono', 'Sono', saudeHoras(d.sono_min), sono) : '',
    coracao ? celDobra('coracao', 'Coração', fc, coracao) : '',
    movimento ? celDobra('movimento', 'Movimento', movimento, renderSaudeMovimento()) : ''
  ].join('');
  return `<div class="glass cel-saude-corpo" id="saude-relogio" data-versao="${versao}" ${linhas ? '' : 'hidden'}>${linhas}</div>`;
}

function celSaudeEvolucao(){
  return `<div class="cel-saude"><div class="cel-medidas">${celMedidaCartao('peso')}${celMedidaCartao('cintura')}</div>${celSaudeTendencias()}${renderSaudeSemana()}</div>`;
}

const CEL_MEDIDAS = {
  peso: {nome: 'Peso', un: 'kg', campo: 'desafio-peso', dica: 'Uma vez por semana já basta.'},
  cintura: {nome: 'Cintura', un: 'cm', campo: 'saude-cintura', dica: 'Na altura do umbigo, em jejum.'}
};
function celMedidaResumo(kind){
  const lista = medidasDaSaude(kind), ultima = lista[lista.length - 1], t = tendenciaSaude(kind), un = CEL_MEDIDAS[kind].un;
  return {
    lista,
    valor: ultima ? `${desafioNum(ultima.value, 1)}${un}` : '—',
    nota: t ? `${t.delta > 0 ? '+' : ''}${desafioNum(t.delta, 1)}${un} em ${t.dias} dias` : ultima ? `em ${desafioFmt(ultima.date)}` : 'Registrar a primeira'
  };
}
function celMedidaCartao(kind){
  const m = celMedidaResumo(kind), {nome, un} = CEL_MEDIDAS[kind];
  return `<button type="button" class="glass cel-medida" onclick="celAbrirMedida('${kind}')"><span>${nome}${celIcone('seta')}</span><strong>${m.valor}</strong><small>${m.nota}</small>${saudeGrafico(m.lista, nome, un)}</button>`;
}

// registrar: veio do +, então o teclado já abre.
function celAbrirMedida(kind, registrar){
  const {nome, un, campo, dica} = CEL_MEDIDAS[kind], m = celMedidaResumo(kind);
  const altura = state.saude.metas && state.saude.metas.altura_cm;
  celAbrirFolha(nome, [], `
    <div class="cel-medida-folha">
      <form onsubmit="event.preventDefault();celGravarMedida('${kind}')">
        <input class="input" id="${campo}" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="${nome} de hoje (${un})" aria-label="${nome} em ${un}">
        <button type="submit" class="btn-primary">Registrar</button>
      </form>
      <p>${dica}${kind === 'cintura' && altura ? ` Referência: abaixo de ${desafioNum(altura / 2)}cm.` : ''}</p>
      ${m.lista.length ? `<ul>${[...m.lista].reverse().slice(0, 8).map(e=>`<li><span>${celDiaCurto(e.date)}</span><b>${desafioNum(e.value, 1)}${un}</b>${e.doIphone ? '<small>do celular</small>' : `<button type="button" class="desafio-del" onclick="celFecharFolha();deleteDesafioEntry('${e.id}')" aria-label="Apagar ${desafioNum(e.value, 1)}${un} de ${celDiaCurto(e.date)}">×</button>`}</li>`).join('')}</ul>` : ''}
    </div>`);
  // Na mesma chamada do toque: o iPhone só abre o teclado assim.
  if(registrar) document.getElementById(campo).focus();
}
async function celGravarMedida(kind){
  const form = document.querySelector('.cel-medida-folha form'), botao = form.querySelector('button');
  if(botao.disabled) return;
  botao.disabled = true;
  const gravou = await addDesafioEntry(kind);
  botao.disabled = false;
  // Deu errado: a folha fica, com o número digitado. E se outra folha abriu na
  // espera, não é ela que fecha.
  if(gravou && form.isConnected) celFecharFolha();
}

// Um gráfico por vez, com a média de tudo embaixo. Seis empilhados passavam de
// duas telas, e a comparação se perdia no caminho.
function celSaudeTendencias(){
  const dias = saudeDiasDoMes();
  const lista = SAUDE_TENDENCIAS.map(t=>({key: t.key, g: dadosDaTendencia(t, dias)})).filter(x=>x.g);
  if(!lista.length) return '';
  const atual = lista.find(x=>x.key === celTendencia) || lista[0];
  return `
    <section class="glass panel" id="cel-tendencias">
      <div class="panel-head"><h2 class="panel-title">Últimos 30 dias</h2></div>
      ${saudeFigura(atual.g)}
      <div class="cel-tendencias" role="group" aria-label="Escolher o gráfico">${lista.map(x=>`
        <button type="button" data-tendencia="${x.key}" aria-pressed="${x === atual}" onclick="celVerTendencia('${x.key}')"><span>${x.g.nome}</span><b>${x.g.padrao}</b></button>`).join('')}
      </div>
      ${renderSaudeNumeros(dias)}
    </section>`;
}
function celVerTendencia(key){
  const secao = document.getElementById('cel-tendencias');
  const aberta = secao.querySelector('.saude-numeros').open;
  celTendencia = key;
  secao.outerHTML = celSaudeTendencias();
  const nova = document.getElementById('cel-tendencias');
  nova.querySelector('.saude-numeros').open = aberta;
  nova.querySelector(`[data-tendencia="${key}"]`).focus({preventScroll: true});
  if(!semMovimento()) nova.querySelector('.saude-graf').animate([{opacity: 0, transform: 'translateY(8px)'}, {opacity: 1, transform: 'none'}], {duration: 260, easing: MOV_CURVA});
}

function celSaudeTrocouAba(era, aba){
  const n = (k)=>Math.max(0, SAUDE_ABAS.findIndex(a=>a.key === k));
  const de = n(era), para = n(aba), faixa = document.querySelector('.saude-tela .desafio-abas');
  if(de === para || !faixa || semMovimento()) return;
  faixa.animate([{transform: `translateX(${de * 100}%)`}, {transform: `translateX(${para * 100}%)`}], {duration: 280, easing: MOV_CURVA, pseudoElement: '::before'});
  celChegar('#saude-painel', para > de ? 1 : -1);
}

// Só nas abas em que se registra alguma coisa, e com a Saúde já aceita e carregada.
// Com uma foto ou uma conta aberta em Hoje, o próximo passo está no cartão, e o +
// ficava por cima do "Calcular".
function celSaudeRegistra(){
  const aberto = state.saude.fotos.length || state.desafio.comidaPreview;
  if(aberto && state.saude.aba !== 'evolucao') return false;
  return !faltaAceitarSaude() && state.saude.carregado && state.desafio.loaded && !['analise', 'treinos', 'metas'].includes(state.saude.aba);
}
function celRegistrarSaude(){
  const naComida = (fazer)=>()=>{ if(state.saude.aba !== 'hoje') setSaudeAba('hoje'); fazer(); };
  celAbrirFolha('Registrar', [
    {nome: 'Foto do prato', icone: 'camera', fazer: naComida(()=>{
      // Com uma foto esperando, o botão de escolher some: leva até ela.
      const foto = document.getElementById('saude-foto');
      if(foto) foto.click();
      else document.querySelector('.saude-fotos').scrollIntoView({block: 'center'});
    })},
    {nome: 'Escrever o que comi', icone: 'editar', fazer: naComida(()=>{
      const campo = document.getElementById('desafio-comida');
      campo.focus({preventScroll: true});
      campo.scrollIntoView({block: 'center'});
    })},
    {nome: 'Peso', icone: 'balanca', fazer: ()=>celAbrirMedida('peso', true)},
    {nome: 'Cintura', icone: 'regua', fazer: ()=>celAbrirMedida('cintura', true)}
  ]);
}

/* ---------- Fixar na tela de início ---------- */
// O Chrome do Android avisa que dá para instalar e empresta o botão dele; no iPhone só a
// pessoa consegue, então vai o passo a passo. Dentro do app ou já fixado, não aparece.
let celConvite = null;
window.addEventListener('beforeinstallprompt', (e)=>{ e.preventDefault(); celConvite = e; });
window.addEventListener('appinstalled', ()=>{ celConvite = null; if(state.view === 'mais') render(); });
const celPodeFixar = ()=>(noIphone() || noAndroid()) && !noApp() && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;

function celFixar(){
  if(celConvite){
    const convite = celConvite;
    celConvite = null; // cada convite só vale uma vez
    convite.prompt();
    return;
  }
  const passos = !noIphone() ? [
    ['Abra o menu do navegador', 'São os três pontinhos, ao lado do endereço.'],
    ['Toque em Instalar e criar atalho', 'Em alguns celulares aparece Adicionar à tela inicial.'],
    ['Toque em Instalar', 'O ícone aparece junto dos seus apps.']
  ] : [
    [`Toque em Compartilhar ${celIcone('compartilhar')}`, /CriOS/.test(navigator.userAgent)
      ? 'Fica à direita do endereço.'
      : 'Fica no menu ao lado do endereço. Em iPhones mais antigos, na barra de baixo.'],
    ['Toque em Adicionar à Tela de Início', 'Role a lista até achar. Não apareceu? Toque em Editar Ações, no fim dela.'],
    ['Toque em Adicionar', 'Deixe Abrir como App da Web ligado, se aparecer. Na primeira vez, ele pode pedir para entrar na conta de novo.']
  ];
  celAbrirFolha('Colocar na tela de início', [], `
    <div class="cel-fixar">
      <p>O samyest.mind ganha um ícone e abre em tela cheia, como um app.</p>
      <ol>${passos.map(([titulo, texto])=>`<li><div><strong>${titulo}</strong><span>${texto}</span></div></li>`).join('')}</ol>
      <button type="button" class="btn-primary" onclick="celFecharFolha()">Entendi</button>
    </div>`);
}

/* ---------- Mais ---------- */
function celRenderMais(){
  // O mesmo sinal que o script.js já dá para quem pode ver cada área.
  const visivel = (id)=>{ const b = document.getElementById(id); return !!b && !b.hidden; };
  const item = (icone, nome, acao, extra)=>`<button type="button" class="cel-opcao" onclick="${acao}">${celIcone(icone)}<span>${nome}</span>${extra || ''}${celIcone('seta')}</button>`;
  const convites = state.pendingInvites.length;
  const areas = [
    visivel('saude-btn-mobile') ? item('coracao', 'Saúde', 'celEntrar(goSaude)') : '',
    visivel('desafio-btn-mobile') ? item('trofeu', 'Desafio', 'celEntrar(goDesafio)') : ''
  ].join('');
  return `
    <div class="cel-tela">
      <header class="cel-cabeca"><h1>Mais</h1></header>
      <div class="cel-lista cel-opcoes">
        <button type="button" class="cel-opcao cel-perfil" onclick="celConfig('conta')">
          ${avatarChip({avatar_url: state.myAvatarUrl}, getUserName()[0])}
          <span><strong>${esc(getUserName())}</strong><small>Nome, foto e conta</small></span>${celIcone('seta')}
        </button>
      </div>
      ${areas ? `<div class="cel-lista cel-opcoes">${areas}</div>` : ''}
      ${celPodeFixar() ? `<div class="cel-lista cel-opcoes">${item('fixar', 'Colocar na tela de início', 'celFixar()')}</div>` : ''}
      <div class="cel-lista cel-opcoes">
        ${item('paleta', 'Aparência', "celConfig('aparencia')", `<em>${esc((THEMES[currentTheme] || {}).name || '')}</em>`)}
        ${item('colunas', 'Tarefas e colunas', "celConfig('tarefas')")}
        ${item('sino', 'Lembretes', "celConfig('lembretes')", state.lembretes && state.lembretes.aqui ? '<em>Ligados</em>' : '')}
        ${item('repete', 'Rotinas', "celConfig('rotinas')", state.routines && state.routines.length ? `<em>${state.routines.length}</em>` : '')}
        ${item('tomada', 'Integrações', "celConfig('integracoes')")}
        ${item('camadas', 'Projetos e convites', 'openProjectsModal()', convites ? `<b class="cel-selo">${convites}</b>` : '')}
      </div>
      <div class="cel-lista cel-opcoes">
        <a class="cel-opcao" href="/privacidade.html" target="_blank" rel="noopener">${celIcone('escudo')}<span>Política de privacidade</span>${celIcone('seta')}</a>
        <button type="button" class="cel-opcao cel-sair" onclick="logout()">${celIcone('sair')}<span>Sair da conta</span></button>
      </div>
    </div>`;
}
function celConfig(secao){
  secaoConfig = secao;
  openSettings();
}

/* ---------- Movimento ---------- */
// Três gestos, um para cada coisa que acontece:
//   trocar de aba   -> as telas andam de lado, na ordem da barra;
//   entrar e voltar -> a tela nova vem da direita, e volta por onde veio;
//   trocar o conteúdo (dia, coluna, mês) -> só o conteúdo anda, o resto fica.
// Os dois primeiros usam o trocarComTransicao() que as abas do projeto já usavam.
const CEL_ORDEM = ['dashboard', 'kanban', 'calendar', 'projects', 'mais'];
let celSemTransicao = false; // o navegador já animou o gesto de voltar
let celEsperando = false;    // troca pedida, tela nova ainda não desenhada
let celLargarGesto = ()=>{}; // solta o gesto em andamento; definido com os gestos

function celTrocar(mudar, tipo, volta){
  celLargarGesto();
  if(!celAtivo() || celSemTransicao){ mudar(); return; }
  celEsperando = true;
  trocarComTransicao(()=>{ celEsperando = false; mudar(); }, tipo, volta);
}
// Durante a troca o navegador entrega todo toque ao <html>, e não ao botão que se
// vê. Quem troca de aba depressa perdia o toque: aqui ele chega ao botão certo.
document.addEventListener('click', (e)=>{
  if(e.target !== document.documentElement || !(document.documentElement.dataset.troca || '').startsWith('cel-')) return;
  const alvo = [...document.querySelectorAll('.mobile-nav-item, #cel-voltar, #cel-topo-acoes button, #cel-criar:not(.fora)')].find(b=>{
    const r = b.getBoundingClientRect();
    return r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  });
  if(alvo) alvo.click();
});
const celRolagem = {}; // onde cada lista estava ao entrar num item
function celEntrar(ir, projeto){
  celRolagem[lastRenderedView] = document.getElementById('main').scrollTop;
  if(projeto) celMarcarIcone(projeto);
  celTrocar(ir, 'cel-entra', false);
}
// O ícone do cartão tocado vira o ícone do topo do projeto. Só um elemento pode
// ter o nome por vez, então ele é posto na hora, no cartão certo.
function celMarcarIcone(id){
  // Dois elementos com o mesmo nome cancelam a transição inteira.
  document.querySelectorAll('#main .proj-icone').forEach(x=>{ x.style.viewTransitionName = ''; });
  const i = document.querySelector(`#main .project-list-card[onclick*="${id}"] .proj-icone`);
  if(i) i.style.viewTransitionName = 'cel-icone';
}

// Conteúdo novo chega do lado para onde a pessoa andou. moverTarefas() já animou
// as linhas uma a uma; aqui anda o bloco inteiro, então as linhas param.
function celChegar(seletor, lado){
  if(semMovimento()) return;
  const m = document.getElementById('main');
  m.querySelectorAll('[data-tarefa]').forEach(l=>l.getAnimations().forEach(a=>a.cancel()));
  m.querySelectorAll(seletor).forEach((el, i)=>el.animate(
    [{opacity: 0, transform: `translateX(${lado * 32}px)`}, {opacity: 1, transform: 'none'}],
    {duration: 300, delay: Math.min(i, 3) * 28, easing: MOV_CURVA, fill: 'backwards'}
  ));
}

// A bola do dia escolhido é uma só: corre do dia de antes até o novo.
function celMedirBola(seletor){
  const b = document.querySelector(seletor);
  return b ? b.getBoundingClientRect() : null;
}
function celMoverBola(seletor, de){
  const b = document.querySelector(seletor);
  if(!b || !de || semMovimento()) return;
  const r = b.getBoundingClientRect();
  b.animate([{transform: `translate(${de.left - r.left}px, ${de.top - r.top}px)`}, {transform: 'none'}], {duration: 320, easing: MOV_CURVA, pseudoElement: '::before'});
}

// O realce da barra de baixo também é uma peça só. Na primeira vez aparece no
// lugar, sem correr da ponta.
function celMoverRealce(){
  const r = document.getElementById('cel-nav-realce');
  const ativo = document.querySelector('.mobile-nav-item.active svg');
  if(!r || !ativo) return;
  const a = ativo.parentElement, w = ativo.clientWidth, h = ativo.clientHeight;
  if(!w) return;
  // offset e não getBoundingClientRect: o ícone pode estar encolhido pelo toque.
  const x = a.offsetLeft + (a.offsetWidth - w) / 2;
  const y = (a.offsetHeight - a.lastElementChild.offsetHeight - h - 2) / 2;
  const primeira = !r.style.transform;
  if(primeira) r.style.transition = 'none';
  r.style.transform = `translate(${x}px, ${y}px)`;
  r.style.width = `${w}px`;
  r.style.height = `${h}px`;
  if(primeira){ void r.offsetWidth; r.style.transition = ''; }
}

/* ---------- Ligação com o render() do script.js ---------- */
function celDesenhar(){
  if(!celAtivo()) return null;
  if(state.view === 'dashboard') return celRenderHoje();
  if(state.view === 'kanban') return celRenderQuadro();
  if(state.view === 'table') return celRenderLista();
  if(state.view === 'calendar') return celRenderAgenda();
  if(state.view === 'mais') return celRenderMais();
  return null;
}

const CEL_ABA_DA_TELA = {dashboard: 'dashboard', kanban: 'kanban', table: 'kanban', calendar: 'calendar', projects: 'projects', project: 'projects', meta: 'projects'};
const CEL_COM_BOTAO = ['dashboard', 'kanban', 'table', 'calendar'];
const CEL_RAIZES = ['dashboard', 'kanban', 'table', 'calendar', 'projects', 'mais'];

function celDepoisDeDesenhar(mesmaTela){
  document.body.dataset.tela = state.view;
  if(!celAtivo()) return;
  const m = document.getElementById('main');
  const aba = CEL_ABA_DA_TELA[state.view] || 'mais';
  document.querySelectorAll('.mobile-nav-item').forEach(b=>{
    const ativo = b.dataset.view === aba;
    b.classList.toggle('active', ativo);
    if(ativo) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    b.onclick = ()=>celIr(b.dataset.view);
  });

  if(!mesmaTela) m.scrollTop = 0;
  const semanas = m.querySelector('.cel-semanas');
  if(semanas){
    const ativo = semanas.querySelector('.cel-dia.ativo') || semanas.querySelector('.cel-dia.hoje');
    // Olhar a semana que vem não pode ser desfeito por uma atualização da lista.
    const dia = celDia || todayIso();
    if(mesmaTela && celSemana && celSemana.dia === dia) semanas.scrollLeft = celSemana.rolagem;
    else if(ativo){
      semanas.scrollLeft = ativo.closest('.cel-semana').offsetLeft;
      celSemana = {dia, rolagem: semanas.scrollLeft};
    }
  }
  // A aba aberta do projeto pode estar fora da faixa.
  const abaProjeto = m.querySelector('.proj-view-aba.ativa');
  if(abaProjeto){
    const faixa = abaProjeto.parentElement;
    faixa.scrollLeft = abaProjeto.offsetLeft - (faixa.clientWidth - abaProjeto.offsetWidth) / 2;
  }
  const coluna = m.querySelector('.cel-coluna.ativa');
  if(coluna){
    const faixa = coluna.parentElement;
    faixa.scrollLeft = coluna.offsetLeft - (faixa.clientWidth - coluna.offsetWidth) / 2;
  }

  celDesenharTopo(m);
  celMoverRealce();
  // Na troca de tela a foto inteira já anda; os blocos não entram um por um depois.
  if((document.documentElement.dataset.troca || '').startsWith('cel-')) m.classList.add('no-entrance');
  // Notas e Canais já têm o próprio botão de criar.
  const cria = state.view === 'project'
    ? !!celProjetoAberto() && ['inicio', 'kanban', 'calendar'].includes(state.projectTasksView) && mexeEmTarefas(state.currentProjectId)
    : state.view === 'saude' ? celSaudeRegistra()
    : CEL_COM_BOTAO.includes(state.view);
  document.getElementById('cel-criar').classList.toggle('fora', !cria || state.selecting);
  celGarantirVolta();
}

// A barra do topo fica vazia no começo da tela, com o título grande logo
// abaixo; o título pequeno aparece quando o grande sai de vista.
function celDesenharTopo(m){
  const h1 = m.querySelector('h1');
  const raiz = CEL_RAIZES.includes(state.view);
  document.getElementById('cel-voltar').hidden = raiz;
  document.getElementById('cel-topo-titulo').textContent = state.view === 'dashboard' ? 'Hoje' : h1 ? h1.textContent.trim() : '';
  const b = (icone, rotulo, acao, classe)=>`<button type="button" class="cel-redondo ${classe || ''}" onclick="${acao}" aria-label="${rotulo}">${celIcone(icone)}</button>`;
  let acoes = '';
  if(state.view === 'kanban'){
    acoes = state.selecting
      ? '<button type="button" class="cel-link" onclick="toggleSelectMode()">Cancelar</button>'
      : b('pontos', 'Opções do quadro', 'celOpcoesDoQuadro()');
  }else if(celProjetoAberto()){
    acoes = (state.projectTasksView === 'calendar' ? celBotaoHoje() : '') + b('pontos', 'Opções do projeto', 'celOpcoesDoProjeto()');
  }else if(state.view === 'calendar'){
    acoes = `${celBotaoHoje()}${isGoogleConnected() ? b('atualizar', 'Sincronizar com o Google', 'syncCalendarNow()', calSyncing ? 'girando' : '') : ''}`;
  }
  document.getElementById('cel-topo-acoes').innerHTML = acoes;
  celRolou();
}
function celBotaoHoje(){
  const [ano, mes] = todayIso().split('-').map(Number), d = celMesNaTela();
  const noMes = d.getFullYear() === ano && d.getMonth() === mes - 1;
  return noMes && celDiaDaAgenda() === todayIso() ? '' : '<button type="button" class="cel-link" onclick="calToday()">Hoje</button>';
}
function celRolou(){
  const m = document.getElementById('main');
  document.getElementById('cel-topo').classList.toggle('rolou', m.scrollTop > 40);
}

// Tocar na aba em que já se está volta ao topo, como nos apps do sistema.
function celIr(view){
  const destino = view === 'kanban' ? celModoSalvo() : view;
  if(state.view === destino || (view === 'kanban' && state.view === 'table')){
    document.getElementById('main').scrollTo({top: 0, behavior: semMovimento() ? 'auto' : 'smooth'});
    if(view === 'dashboard' && celDia) celEscolherDia(todayIso());
    return;
  }
  flushNotesIfPending();
  state.selecting = false;
  state.selected.clear();
  if(view === 'dashboard') celDia = null;
  const de = CEL_ORDEM.indexOf(CEL_ABA_DA_TELA[state.view] || 'mais');
  // A tela muda já, o desenho vem depois: a troca espera a foto da tela velha, e
  // nesse meio-tempo um segundo toque era comparado com a aba errada e se perdia.
  state.view = destino;
  celTrocar(()=>render(), 'cel-aba', CEL_ORDEM.indexOf(view) < de);
}

/* ---------- Voltar: seta da tela, gesto e botão do Android ---------- */
// O app não troca de endereço, então o voltar do aparelho saía dele no meio de
// uma tarefa. Enquanto há para onde voltar, uma entrada extra no histórico
// segura o gesto e ele vira um passo dentro do app. No app das lojas, o botão
// físico chama celVoltar() direto.
function celTemVolta(){
  return !!topOpenModal() || !!(chamada && chamada.modo === 'expandida') || (!!session && state.view !== 'dashboard');
}
function celVoltar(){
  const modal = topOpenModal();
  // No passo a passo da meta, voltar é um passo atrás, como o botão da tela.
  if(modal && modal.id === 'meta-modal' && metaPasso > 0){ voltarMeta(); return true; }
  if(modal){ if(FECHAR_MODAL[modal.id]) FECHAR_MODAL[modal.id](); return true; }
  if(chamada && chamada.modo === 'expandida'){ chamadaMinimizar(); return true; }
  // Dois voltares colados: o segundo sairia da mesma tela de novo.
  if(celEsperando) return true;
  if(!session || state.view === 'dashboard') return false;
  if(state.selecting){ toggleSelectMode(); return true; }
  const rolar = ()=>{ document.getElementById('main').scrollTop = celRolagem[lastRenderedView] || 0; };
  if(state.view === 'project'){
    const id = state.currentProjectId;
    // Dentro da conversa ou da nota, volta primeiro para a lista delas.
    const notas = notasDoProjetoAtual();
    if(state.projectTasksView === 'chat' && telaEstreita() && lendoCanal[id]){ voltarListaCanais(); return true; }
    if(state.projectTasksView === 'notes' && telaEstreita() && notas && notas.lendo){ voltarListaNotas(); return true; }
    celTrocar(()=>{ voltarDoProjeto(); rolar(); celMarcarIcone(id); }, 'cel-sai', true);
  }else if(state.view === 'meta') celTrocar(()=>{ voltarDaMeta(); rolar(); }, 'cel-sai', true);
  else{
    const raiz = CEL_RAIZES.includes(state.view);
    celTrocar(()=>{ state.view = raiz ? 'dashboard' : 'mais'; render(); }, raiz ? 'cel-aba' : 'cel-sai', true);
  }
  return true;
}
function celGarantirVolta(){
  if(!celAtivo() || !celTemVolta() || (history.state && history.state.celVolta)) return;
  history.pushState({celVolta: true}, '');
}
window.addEventListener('popstate', (e)=>{
  if(!celAtivo()) return;
  // Arrastar da borda no iPhone já mostra a tela deslizando: animar de novo
  // faria o movimento duas vezes.
  celSemTransicao = !!e.hasUAVisualTransition;
  const voltou = celVoltar();
  celSemTransicao = false;
  // Fechou tudo pelo X e só sobrou a entrada extra: este voltar já é o de sair.
  if(!voltou){ history.back(); return; }
  celGarantirVolta();
});

/* ---------- Folha de ações ---------- */
let celAcoes = [];
// itens: {nome, icone, cor, ativo, perigo, fazer} ou {titulo}
function celAbrirFolha(titulo, itens, html){
  celAcoes = itens || [];
  document.getElementById('cel-folha-titulo').textContent = titulo;
  document.getElementById('cel-folha-corpo').innerHTML = html || `<div class="cel-acoes">${celAcoes.map((a, i)=>a.titulo
    ? `<p>${esc(a.titulo)}</p>`
    : `<button type="button" class="${a.perigo ? 'perigo' : ''}" ${a.ativo ? 'aria-current="true"' : ''} onclick="celFazerAcao(${i})">${a.cor ? `<i style="background:${corSegura(a.cor)}"></i>` : celIcone(a.icone)}<span>${esc(a.nome)}</span>${a.ativo ? celIcone('check') : ''}</button>`).join('')}</div>`;
  document.getElementById('cel-folha').classList.add('open');
}
function celFecharFolha(){ document.getElementById('cel-folha').classList.remove('open'); }
function celFazerAcao(i){
  const a = celAcoes[i];
  celFecharFolha();
  if(a && a.fazer) a.fazer();
}

function celAcoesDaTarefa(id){
  const t = state.tasks.find(x=>x.id === id);
  if(!t) return;
  if(!canEditTask(t)){ openModal(id); return; }
  const cols = columnsForTask(t);
  const feita = taskColumnType(t) === 'done';
  const itens = [{nome: 'Abrir', icone: 'editar', fazer: ()=>openModal(id)}];
  if(!feita && !ehEvento(t)) itens.push({nome: t.date > todayIso() ? 'Adiar um dia' : 'Passar para amanhã', icone: 'amanha', fazer: ()=>celAdiar(id)});
  if(!ehEvento(t)){
    itens.push({titulo: 'Mover para'});
    cols.forEach(c=>itens.push({nome: c.name, cor: c.color, ativo: statusVisivel(t, cols) === c.key, fazer: ()=>celMover(id, c.key)}));
  }
  celAbrirFolha(t.title, itens);
}

function celOpcoesDoQuadro(){
  const atual = celAbaAtual(celColunas());
  const itens = [{nome: 'Selecionar várias', icone: 'selecao', fazer: ()=>toggleSelectMode()}];
  if(atual.coluna) itens.push({nome: `Editar a coluna ${atual.nome}`, icone: 'editar', fazer: ()=>openColumnModal(atual.chave)});
  itens.push({nome: 'Nova coluna', icone: 'mais', fazer: ()=>openColumnModal()});
  itens.push({nome: 'Mudar a ordem das colunas', icone: 'colunas', fazer: ()=>celConfig('tarefas')});
  celAbrirFolha('Quadro', itens);
}

// O que no computador são botões no topo do projeto. Só entra o que o cargo deixa.
function celOpcoesDoProjeto(){
  const p = celProjetoAberto();
  if(!p) return;
  const itens = [];
  if(podeConvidar(p.id)) itens.push({nome: 'Convidar pessoas', icone: 'mais', fazer: ()=>convidarNoProjeto(p.id)});
  itens.push({nome: 'Configurações do projeto', icone: 'editar', fazer: ()=>abrirConfigProjeto(p.id)});
  const estrutura = p.myRole === 'owner' || myRoleInProject(p.id) === 'editor';
  if(estrutura && state.projectTasksView === 'kanban'){
    const abas = celColunas(), atual = celAbaAtual(abas);
    const i = abas.indexOf(atual);
    const trocar = (j)=>()=>{
      const ordem = abas.map(a=>a.chave);
      [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
      celColunaDoProjeto[p.id] = atual.chave;
      gravarOrdemDoProjeto(p.id, ordem);
    };
    itens.push({titulo: `Coluna ${atual.nome}`});
    itens.push({nome: 'Editar a coluna', icone: 'editar', fazer: ()=>openColumnModal(atual.chave, p.id)});
    // As ocultas ficam sempre no fim, então só troca de lugar com uma vizinha igual.
    const vizinha = (j)=>abas[j] && !!abas[j].coluna.hidden === !!atual.coluna.hidden;
    if(vizinha(i - 1)) itens.push({nome: `Passar para antes de ${abas[i - 1].nome}`, icone: 'voltar', fazer: trocar(i - 1)});
    if(vizinha(i + 1)) itens.push({nome: `Passar para depois de ${abas[i + 1].nome}`, icone: 'seta', fazer: trocar(i + 1)});
    itens.push({nome: 'Nova coluna', icone: 'colunas', fazer: ()=>openColumnModal(null, p.id)});
  }
  celAbrirFolha(p.name, itens);
}

// O + de cada tela. No quadro a tarefa cai na coluna aberta; na Visão geral e no
// calendário do projeto também dá para criar evento e nota, então ele pergunta.
function celCriar(){
  if(state.view === 'saude'){ celRegistrarSaude(); return; }
  const p = celProjetoAberto();
  if(!p || state.projectTasksView === 'kanban'){ celAbrirCaptura(); return; }
  const dia = state.projectTasksView === 'calendar' ? celDiaDaAgenda() : '';
  const itens = [
    {nome: 'Tarefa', icone: 'check', fazer: celAbrirCaptura},
    {nome: 'Evento com data e hora', icone: 'agenda', fazer: ()=>openModal(null, dia || todayIso(), p.id, 'evento')}
  ];
  if(p.myRole === 'owner' || myRoleInProject(p.id) === 'editor') itens.push({nome: 'Nota', icone: 'editar', fazer: ()=>novoNoProjeto('nota')});
  celAbrirFolha('Criar no projeto', itens);
}

/* ---------- Filtros ---------- */
function celAbrirFiltros(){
  const f = state.filter, lista = state.view === 'table', aberto = celProjetoAberto();
  const projeto = aberto || (lista && f.project ? state.projects.find(p=>p.id === f.project) : null);
  const base = projeto ? state.tasks.filter(t=>t.project_id === projeto.id) : personalTasks();
  const campo = (rotulo, chave, opcoes, padrao)=>`
    <label class="cel-campo"><span>${rotulo}</span>
      <select class="select" onchange="celFiltrar('${chave}', this.value)">${opcoes.map(([v, n])=>`<option value="${esc(v)}" ${(f[chave] || padrao || '') === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    </label>`;
  const clientes = [['', 'Todos'], ...[...new Set(base.map(t=>t.client).filter(Boolean))].sort().map(c=>[c, c])];
  const tags = [['', 'Todas'], ...tagsInList(base).map(t=>[t, t])];
  const prazos = [['all', 'Qualquer prazo'], ['today', 'Até hoje'], ['next3', 'Próximos 3 dias'], ['week', 'Próximos 7 dias'], ['month', 'Próximos 30 dias']];
  const campos = lista
    ? campo('Onde', 'project', [['', 'Minhas tarefas'], ...state.projects.map(p=>[p.id, p.name])])
      + campo('Coluna', 'status', [['', 'Todas'], ...(projeto ? getProjectColumns(projeto) : getColumns()).map(c=>[c.key, c.name])])
      + campo('Prazo', 'tableDate', prazos, 'all') + campo('Cliente', 'client', clientes) + campo('Tag', 'tag', tags)
    : (aberto ? campo('Pessoa', 'kanbanAssignee', [['', 'Todas'], ['unassigned', 'Sem responsável'], ...projectPeople(aberto).map(q=>[q.id, q.label])]) : '')
      + (aberto && state.projectTasksView === 'calendar' ? '' : campo('Prazo', 'kanbanDate', prazos, 'all')) + campo('Cliente', 'kanbanClient', clientes) + campo('Tag', 'kanbanTag', tags);
  celAbrirFolha('Filtros', [], `
    <div class="cel-campos">${campos}</div>
    <div class="cel-rodape">
      <button type="button" class="btn-secondary" onclick="celLimparFiltros();celFecharFolha()">Limpar</button>
      <button type="button" class="btn-primary" onclick="celFecharFolha()">Ver tarefas</button>
    </div>`);
}
function celFiltrar(chave, valor){
  state.filter[chave] = valor;
  if(chave === 'project') Object.assign(state.filter, {status: '', client: '', assignee: '', tag: ''});
  celLimite = 60;
  skipEntranceOnce = true;
  render();
  if(chave === 'project') celAbrirFiltros();
}
function celLimparFiltros(){
  if(state.view === 'table') limparFiltrosDaTabela();
  else if(state.view === 'project'){ skipEntranceOnce = true; limparFiltrosProjeto(); return; }
  else Object.assign(state.filter, {kanbanClient: '', kanbanTag: '', kanbanDate: 'all', kanbanSearch: ''});
  skipEntranceOnce = true;
  render();
}

/* ---------- Concluir, adiar e mover ---------- */
function celConcluir(e, id){
  celVibrar(12);
  return concluirTarefa(e, id);
}

// Muda a tarefa na hora, grava, e volta atrás se o banco recusar. O aviso traz o
// Desfazer: gesto errado não pode custar procurar a tarefa de novo.
//
// A tarefa é procurada de novo a cada passo: a lista recarrega sozinha quando
// alguém do projeto mexe em algo, e a cópia de antes do aviso fica velha. E só os
// campos do gesto são gravados, para não desfazer o que o outro mudou no resto.
async function celMudar(id, mudanca, aviso){
  const achar = ()=>{ const t = state.tasks.find(x=>x.id === id); return t && canEditTask(t) ? t : null; };
  const antes = achar();
  if(!antes) return;
  const campos = Object.keys(mudanca);
  const era = {};
  campos.forEach(k=>{ era[k] = antes[k]; });
  const aplicar = async (dados, volta)=>{
    const t = achar();
    if(!t){ showToast('Essa tarefa não está mais disponível.', 'erro'); return false; }
    Object.assign(t, dados);
    skipEntranceOnce = true;
    render();
    const ok = await updateTaskRemote(id, t, campos);
    const agora = achar();
    if(!agora) return false;
    if(ok){ syncTaskToGoogle(agora); return true; }
    // updateTaskRemote já avisou.
    Object.assign(agora, volta);
    render();
    return false;
  };
  if(await aplicar(mudanca, era)) showToast(aviso, null, {rotulo: 'Desfazer', fazer: ()=>aplicar(era, mudanca)});
}
function celAdiar(id){
  const t = state.tasks.find(x=>x.id === id);
  if(!t) return;
  const hoje = todayIso();
  const novo = celSomarDias(t.date && t.date > hoje ? t.date : hoje, 1);
  return celMudar(id, {date: novo}, `Passou para ${celDiaCurto(novo).toLowerCase()}`);
}
function celMover(id, chave){
  const t = state.tasks.find(x=>x.id === id);
  if(!t || t.status === chave) return;
  const cols = columnsForTask(t);
  const c = cols.find(x=>x.key === chave);
  if(!c) return;
  celVibrar(12);
  return celMudar(id, {status: chave, completed_at: resolveCompletedAt(chave, t.status, t.completed_at, cols)}, `Movida para ${c.name}`);
}

/* ---------- Captura rápida ---------- */
let celNova = {data: '', prioridade: 'normal', status: null, projeto: null};
let celSalvando = false;
let celRascunho = null;   // o que ficou escrito numa folha fechada sem salvar
let celCapturaVez = 0;    // qual abertura da folha está na tela

function celAbrirCaptura(){
  const hoje = todayIso();
  const aberto = celProjetoAberto();
  const data = state.view === 'calendar' || (aberto && state.projectTasksView === 'calendar') ? celDiaDaAgenda() : state.view === 'dashboard' ? (celDia || hoje) : '';
  let status = null, projeto = null;
  if(aberto){
    projeto = aberto.id;
    if(state.projectTasksView === 'kanban') status = celAbaAtual(celColunas()).chave;
  }else if(state.view === 'kanban'){
    const a = celAbaAtual(celColunas());
    if(a.coluna) status = a.chave;
    else projeto = a.projeto;
  }else if(state.view === 'table') projeto = state.filter.project || null;
  if(projeto && !mexeEmTarefas(projeto)) projeto = null;
  // Do rascunho voltam o texto, o dia e a prioridade. O lugar é o de agora: retomar
  // dentro de um projeto não pode mandar a tarefa para onde a pessoa estava antes.
  celNova = {data, prioridade: 'normal', ...(celRascunho ? celRascunho.nova : null), status, projeto};
  celCapturaVez++;
  const campo = document.getElementById('cel-captura-titulo');
  campo.value = celRascunho ? celRascunho.titulo : '';
  celRascunho = null;
  celDesenharCaptura();
  document.getElementById('cel-captura').classList.add('open');
  // Na mesma chamada do toque: o iPhone só abre o teclado assim.
  campo.focus();
}
// Fechar sem salvar guarda o que foi escrito para a próxima vez: tocar fora ou
// voltar no aparelho acontece sem querer. O que está sendo salvo não é rascunho.
function celFecharCaptura(){
  const folha = document.getElementById('cel-captura');
  if(!folha.classList.contains('open')) return;
  folha.classList.remove('open');
  const titulo = document.getElementById('cel-captura-titulo').value;
  if(titulo.trim() && !celSalvando) celRascunho = {titulo, nova: {...celNova}};
}

function celDesenharCaptura(){
  const hoje = todayIso();
  const dias = [[hoje, 'Hoje'], [celSomarDias(hoje, 1), 'Amanhã'], ['', 'Sem data']];
  const ficha = (chave, v, n)=>`<button type="button" class="cel-ficha" data-chave="${chave}" data-valor="${v}" onclick="celMarcar('${chave}','${v}')">${n}</button>`;
  document.getElementById('cel-captura-opcoes').innerHTML = `
    <div class="cel-fichas" role="group" aria-label="Prazo">
      ${dias.map(([v, n])=>ficha('data', v, n)).join('')}
      <label class="cel-ficha cel-ficha-data"><span></span><input type="date" aria-label="Escolher outro dia" onchange="celMarcar('data', this.value)"></label>
    </div>
    <div class="cel-fichas" role="group" aria-label="Prioridade">
      ${[['normal', 'Normal'], ['high', 'Alta'], ['urgent', 'Urgente']].map(([v, n])=>ficha('prioridade', v, n)).join('')}
    </div>`;
  celAtualizarCaptura();
  const cols = celNova.projeto ? colunasDe(celNova.projeto) : getColumns();
  const c = celNova.status && cols.find(x=>x.key === celNova.status);
  const coluna = c && c !== cols[0] ? c.name : '';
  const projeto = celNova.projeto && projectName(celNova.projeto);
  const dica = document.getElementById('cel-captura-dica');
  dica.textContent = projeto ? `Vai para ${projeto}${coluna ? `, em ${coluna}` : ''}.` : coluna ? `Vai para a coluna ${coluna}.` : '';
  dica.hidden = !dica.textContent;
}
// Só acende e apaga as fichas: refazer o HTML a cada toque tirava o foco delas e
// quebrava no meio a data digitada pelo teclado.
function celAtualizarCaptura(){
  const caixa = document.getElementById('cel-captura-opcoes');
  let marcou = false;
  caixa.querySelectorAll('button.cel-ficha').forEach(b=>{
    const ligada = celNova[b.dataset.chave] === b.dataset.valor;
    if(ligada && b.dataset.chave === 'data') marcou = true;
    b.classList.toggle('ligada', ligada);
    b.setAttribute('aria-pressed', ligada);
  });
  const outra = caixa.querySelector('.cel-ficha-data');
  outra.classList.toggle('ligada', !marcou);
  outra.querySelector('span').textContent = marcou ? 'Outro dia' : celDiaCurto(celNova.data);
  const campo = outra.querySelector('input');
  if(document.activeElement !== campo) campo.value = celNova.data;
}
function celMarcar(chave, valor){
  // Ano ainda pela metade ("0202") não é uma data escolhida.
  if(chave === 'data' && valor && valor < '2000') return;
  celNova[chave] = valor;
  celAtualizarCaptura();
}

async function celSalvarCaptura(){
  const campo = document.getElementById('cel-captura-titulo');
  const titulo = campo.value.trim();
  if(!titulo){ showToast('Dê um título para a tarefa.', 'erro'); campo.focus(); return; }
  if(celSalvando) return;
  celSalvando = true;
  const vez = celCapturaVez, dados = {...celNova};
  const btn = document.getElementById('cel-captura-ok');
  btn.disabled = true;
  btn.textContent = 'Salvando…';
  try{
    const cols = dados.projeto ? colunasDe(dados.projeto) : getColumns();
    const status = cols.some(c=>c.key === dados.status) ? dados.status : cols[0].key;
    const nova = await createTaskRemote({
      title: titulo, client: '', status, priority: dados.prioridade, date: dados.data, time: '',
      notes: '', color_id: null, sync_google: true, project_id: dados.projeto, assigned_to: null,
      completed_at: resolveCompletedAt(status, null, null, cols)
    });
    const aberta = vez === celCapturaVez && document.getElementById('cel-captura').classList.contains('open');
    // Falhou: a folha fica aberta com o que foi digitado (createTaskRemote avisa).
    // Se ela já tinha sido fechada, o texto volta como rascunho.
    if(!nova){
      if(!aberta && !celRascunho) celRascunho = {titulo, nova: dados};
      return;
    }
    const t = guardarTarefaNova(nova);
    // Só fecha a folha de onde este salvar saiu: outra pode ter sido aberta na espera.
    if(aberta) celFecharCaptura();
    celVibrar(12);
    render();
    const foraDeHoje = state.view === 'dashboard' && (dados.projeto || !dados.data || dados.data > celSomarDias(todayIso(), 7));
    showToast(foraDeHoje ? 'Tarefa criada. Ela fica em Tarefas.' : 'Tarefa criada', null, {rotulo: 'Abrir', fazer: ()=>openModal(t.id)});
    syncTaskToGoogle(t);
  }finally{
    celSalvando = false;
    btn.disabled = false;
    btn.textContent = 'Adicionar';
  }
}

// Horário, cliente, projeto, repetição: o formulário completo, com o que já foi
// preenchido aqui.
function celMaisDetalhes(){
  const titulo = document.getElementById('cel-captura-titulo').value;
  celFecharCaptura();
  celRascunho = null;
  openModal(null, celNova.data, celNova.projeto);
  document.getElementById('m-title').value = titulo;
  document.getElementById('m-date').value = celNova.data;
  document.getElementById('m-priority').value = celNova.prioridade;
  if(celNova.status) document.getElementById('m-status').value = celNova.status;
}

/* ---------- Gestos ---------- */
// Tudo que se faz por gesto também se faz tocando: o círculo conclui, os três
// pontos movem e adiam, as abas trocam de coluna, as setas trocam de mês.
document.addEventListener('DOMContentLoaded', ()=>{
  const m = document.getElementById('main');
  m.addEventListener('scroll', ()=>{ if(celAtivo()) celRolou(); }, {passive: true});

  let g = null;            // gesto em andamento
  let engolirClique = false;
  const LIMITE = 84;

  const largar = ()=>{
    if(!g) return;
    clearTimeout(g.espera);
    if(g.linha && g.anda){
      g.linha.style.transition = semMovimento() ? 'none' : 'transform .22s var(--mov-curva)';
      g.linha.style.transform = '';
      const item = g.item;
      setTimeout(()=>item.classList.remove('puxa-direita', 'puxa-esquerda', 'passou'), 220);
    }else if(g.alvo && g.anda){
      g.alvo.style.transition = semMovimento() ? 'none' : 'transform .26s var(--mov-curva)';
      g.alvo.style.transform = '';
    }
    g = null;
  };
  celLargarGesto = largar;

  document.addEventListener('pointerdown', (e)=>{
    engolirClique = false;
    // Segundo dedo na tela: é pinça ou toque sem querer, não um gesto nosso.
    if(!e.isPrimary) largar();
  }, true);
  m.addEventListener('scroll', (e)=>{
    if(celSemana && e.target.classList && e.target.classList.contains('cel-semanas')) celSemana.rolagem = e.target.scrollLeft;
  }, {capture: true, passive: true});
  m.addEventListener('pointerdown', (e)=>{
    // A borda esquerda é do gesto de voltar do iPhone.
    if(!celAtivo() || e.pointerType === 'mouse' || !e.isPrimary || e.clientX < 24 || state.selecting) return;
    const item = e.target.closest('.cel-item');
    const alvo = e.target.closest('.cel-quadro, .cel-cal');
    if(!item && !alvo) return;
    const linha = item && item.querySelector('.cel-linha');
    g = {x: e.clientX, y: e.clientY, item: item && item.dataset.desliza ? item : null, linha: item && item.dataset.desliza ? linha : null, alvo, dx: 0, anda: false, espera: null};
    if(linha){
      const id = linha.dataset.tarefa;
      g.espera = setTimeout(()=>{
        g = null;
        engolirClique = true;
        celVibrar(18);
        celAcoesDaTarefa(id);
      }, 480);
    }
  });

  m.addEventListener('pointermove', (e)=>{
    if(!g || !e.isPrimary) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if(Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(g.espera);
    if(!g.anda){
      if(Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      g.anda = true;
      engolirClique = true;
    }
    g.dx = dx;
    if(!g.linha){
      // A coluna e o mês acompanham o dedo, com peso, antes de trocar.
      if(g.alvo && !semMovimento()){ g.alvo.style.transition = 'none'; g.alvo.style.transform = `translateX(${dx * .32}px)`; }
      return;
    }
    // Depois do ponto de disparo a linha pesa: dá para sentir onde é o limite.
    const v = Math.abs(dx) > LIMITE ? Math.sign(dx) * (LIMITE + (Math.abs(dx) - LIMITE) * .35) : dx;
    const passou = Math.abs(dx) > LIMITE;
    if(passou && !g.item.classList.contains('passou')) celVibrar(8);
    g.item.classList.toggle('passou', passou);
    g.item.classList.toggle('puxa-direita', dx > 0);
    g.item.classList.toggle('puxa-esquerda', dx < 0);
    g.linha.style.transition = 'none';
    g.linha.style.transform = `translateX(${v}px)`;
  });

  m.addEventListener('pointerup', ()=>{
    if(!g) return;
    const {dx, anda, linha, alvo} = g;
    largar();
    if(!anda) return;
    if(linha){
      if(Math.abs(dx) <= LIMITE) return;
      const id = linha.dataset.tarefa;
      if(dx > 0) celConcluir({stopPropagation(){}, currentTarget: linha.querySelector('.task-concluir')}, id);
      else celAdiar(id);
      return;
    }
    if(!alvo || Math.abs(dx) < 56) return;
    const passo = dx < 0 ? 1 : -1;
    if(alvo.classList.contains('cel-cal')){ celMes(passo); return; }
    const abas = celColunas();
    const prox = abas[abas.indexOf(celAbaAtual(abas)) + passo];
    if(prox) celAbrirColuna(prox.chave);
  });
  m.addEventListener('pointercancel', largar);
  // O toque que terminou um gesto não pode também abrir a tarefa. No documento
  // inteiro: ao segurar, a folha abre embaixo do dedo e o clique cairia no fundo
  // dela, fechando o que acabou de abrir.
  document.addEventListener('click', (e)=>{
    if(!engolirClique) return;
    engolirClique = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  m.addEventListener('contextmenu', (e)=>{ if(celAtivo() && e.target.closest('.cel-item')) e.preventDefault(); });

  /* Puxar para atualizar, no lugar do botão que ficava no topo. */
  const puxar = document.getElementById('cel-puxar');
  let puxaY = null, puxou = 0;
  m.addEventListener('touchstart', (e)=>{
    puxaY = celAtivo() && m.scrollTop <= 0 && e.touches.length === 1 && !e.target.closest('.proj-chat, [contenteditable]') ? e.touches[0].clientY : null;
    puxou = 0;
  }, {passive: true});
  m.addEventListener('touchmove', (e)=>{
    if(puxaY === null) return;
    if(m.scrollTop > 0 || (g && g.anda)){ puxaY = null; puxou = 0; puxar.style.transform = ''; puxar.classList.remove('visivel'); return; }
    puxou = Math.max(0, e.touches[0].clientY - puxaY);
    const v = Math.min(76, puxou * .42);
    puxar.style.transform = `translate(-50%, ${v}px) rotate(${v * 3}deg)`;
    puxar.classList.toggle('visivel', v > 8);
    puxar.classList.toggle('pronto', puxou > 130);
  }, {passive: true});
  const soltar = async ()=>{
    const vale = puxaY !== null && puxou > 130;
    puxaY = null;
    puxou = 0;
    puxar.classList.remove('pronto');
    if(!vale){ puxar.style.transform = ''; puxar.classList.remove('visivel'); return; }
    celVibrar(12);
    puxar.style.transform = 'translate(-50%, 60px)';
    puxar.classList.add('girando');
    await refreshAll();
    puxar.classList.remove('girando', 'visivel');
    puxar.style.transform = '';
  };
  m.addEventListener('touchend', soltar, {passive: true});
  m.addEventListener('touchcancel', ()=>{ puxaY = null; puxar.style.transform = ''; puxar.classList.remove('visivel'); }, {passive: true});

  /* Folhas: arrastar o topo para baixo fecha, pelo mesmo caminho do X (quem
     tem texto não salvo continua sendo perguntado). */
  document.querySelectorAll('.modal-bg').forEach(bg=>{
    new MutationObserver(()=>{
      if(!bg.classList.contains('open')) return;
      // A foto da troca de tela fica por cima de tudo, e a folha abriria atrás dela.
      if(celAtivo() && trocaAtual) trocaAtual.skipTransition();
      celGarantirVolta();
    }).observe(bg, {attributes: true, attributeFilter: ['class']});
    const folha = bg.querySelector('.modal');
    if(!folha) return;
    let y0 = null, dy = 0;
    folha.addEventListener('pointerdown', (e)=>{
      if(!celAtivo() || e.pointerType === 'mouse' || !e.isPrimary || e.target.closest('button, input, select, textarea, a')) return;
      if(!e.target.closest('.modal-head') && e.clientY - folha.getBoundingClientRect().top > 28) return;
      y0 = e.clientY;
      dy = 0;
    });
    folha.addEventListener('pointermove', (e)=>{
      if(y0 === null || !e.isPrimary) return;
      dy = Math.max(0, e.clientY - y0);
      folha.style.transition = 'none';
      folha.style.transform = `translateY(${dy}px)`;
    });
    const fim = ()=>{
      if(y0 === null) return;
      y0 = null;
      folha.style.transition = '';
      folha.style.transform = '';
      if(dy > 110 && FECHAR_MODAL[bg.id]) FECHAR_MODAL[bg.id]();
    };
    folha.addEventListener('pointerup', fim);
    folha.addEventListener('pointercancel', fim);
  });

  /* O teclado do iPhone cobre o que está preso embaixo em vez de encolher a
     tela: as folhas sobem o tanto que ele ocupa. */
  if(window.visualViewport){
    // No Android a tela inteira encolhe com o teclado; no iPhone, só a parte
    // visível. Comparar com a maior altura já vista nesta largura serve aos dois.
    let largura = 0, cheia = 0;
    const medir = ()=>{
      const v = window.visualViewport;
      if(window.innerWidth !== largura){ largura = window.innerWidth; cheia = 0; }
      if(v.scale <= 1.01) cheia = Math.max(cheia, v.height);
      document.body.classList.toggle('cel-teclado-aberto', celAtivo() && v.scale <= 1.01 && cheia - v.height > 160 && campoDeTexto(document.activeElement));
      const alto = v.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - v.height - v.offsetTop);
      document.documentElement.style.setProperty('--cel-teclado', `${alto > 80 ? Math.round(alto) : 0}px`);
    };
    window.visualViewport.addEventListener('resize', medir);
    window.visualViewport.addEventListener('scroll', medir);
    medir();
  }

  // Girar o tablet ou redimensionar a janela troca de interface.
  celTela.addEventListener('change', ()=>{
    if(!session || document.getElementById('app').style.display === 'none') return;
    if(!celAtivo()){
      celFecharFolha();
      celFecharCaptura();
      document.body.classList.remove('cel-teclado-aberto');
      if(state.view === 'mais') state.view = 'dashboard';
    }
    skipEntranceOnce = true;
    safeRerender();
  });
});
