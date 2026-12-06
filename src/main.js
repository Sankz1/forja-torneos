import {
  replay, standings, movement, tableSizes, POINTS,
  createLeague, extendLeague, cancelLeague, purgeLeague,
  addPlayer, openDate, recordResult, nextRound, closeDate, adjust,
} from './league.js';
import { createStore, createMemoryStore } from './store.js';
import { renderStandingsImage, shareCanvas } from './export.js';
import { icon } from './icons.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const fmtDay = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtTime = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const pts = (n) => `${n} ${Math.abs(n) === 1 ? 'pt' : 'pts'}`;
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const desktop = matchMedia('(min-width: 960px)');

const VIEWS = [
  ['ronda', 'Ronda'],
  ['tabla', 'Tabla'],
  ['jugadores', 'Jugadores'],
  ['historial', 'Historial'],
];

const app = {
  store: null,
  demo: false,
  view: 'ronda',
  ctx: localStorage.getItem('liga-ctx') === 'casual' ? 'casual' : 'liga', // menú superior
  picked: new Set(),        // asistentes elegidos para abrir un día o armar ronda
  pickedFor: null,          // clave de qué se está eligiendo
  tablaLeague: null,        // liga visible en Tabla (null = la actual)
  tablaCasual: null,        // día casual visible en Tabla (null = el último)
  setupDates: 8,
};

let st;
let rows;     // tabla de la liga actual
let moves;    // movimientos en la liga actual

function refresh() {
  st = replay(app.store.log);
  rows = standings(st);
  moves = movement(app.store.log);
}

const fem = (d) => (d.kind === 'casual' ? 'o' : 'a');
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

function tableFor(scope) {
  return scope === st.league.id ? rows : standings(st, scope);
}

function movesFor(scope) {
  return scope === st.league.id ? moves : movement(app.store.log, scope);
}

function dateTitle(d) {
  if (d.kind === 'casual') return `Día casual ${d.casualN}`;
  const l = st.leagueById.get(d.leagueId);
  return `Fecha ${d.leagueN}${l?.dates ? ` de ${l.dates}` : ''}`;
}

function leagueName(l) {
  return `Liga ${l.n}`;
}

function leagueDatesText(l = st.leagueById.get(st.league.id)) {
  if (!l) return 'Sin liga';
  if (l.dates == null) return `${plural(l.played, 'fecha jugada', 'fechas jugadas')}`;
  return `${l.played} de ${plural(l.dates, 'fecha jugada', 'fechas jugadas')}`;
}

function leagueStatusText(l) {
  if (l.status === 'cancelled') return 'cancelada';
  if (l.status === 'finished') return 'terminada';
  return 'en curso';
}

async function commit(entries, okMsg) {
  await app.store.append(entries);
  refresh();
  render();
  if (okMsg) toast(okMsg);
}

function attempt(fn) {
  try {
    return fn();
  } catch (err) {
    toast(err.message, true);
    return null;
  }
}

// ——— Aviso ———
let toastTimer;
function toast(msg, bad = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.toggle('bad', bad);
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), bad ? 4200 : 2600);
}

function hideToast() {
  clearTimeout(toastTimer);
  $('#toast').classList.remove('on');
}

// ——— Navegación ———
function go(view) {
  if (!VIEWS.some(([v]) => v === view)) view = 'ronda';
  app.view = view;
  hideToast();
  if (location.hash.slice(1) !== view) history.replaceState(null, '', `${location.search}#${view}`);
  render();
  window.scrollTo({ top: 0 });
}

function setCtx(ctx) {
  app.ctx = ctx;
  app.pickedFor = null;
  localStorage.setItem('liga-ctx', ctx);
  hideToast();
  render();
  window.scrollTo({ top: 0 });
}

function renderTabs() {
  $('#tabs').innerHTML = VIEWS.map(([v, label]) =>
    `<a href="#${v}" data-go="${v}" ${app.view === v ? 'aria-current="page"' : ''}>${icon[v]()}<span>${label}</span></a>`,
  ).join('');
}

function ctxSwitch() {
  const live = (kind) => (st.open[kind] ? '<span class="live-dot" aria-label="con un día abierto"></span>' : '');
  return `
    <div class="ctx" role="radiogroup" aria-label="Modo">
      <button type="button" role="radio" aria-checked="${app.ctx === 'liga'}" data-ctx="liga">Liga${live('liga')}</button>
      <button type="button" role="radio" aria-checked="${app.ctx === 'casual'}" data-ctx="casual">Casual${live('casual')}</button>
    </div>`;
}

function header(title, sub) {
  const tabs = $('#tabs');
  $('#dock').after(tabs); // sacar la navegación antes de reescribir la cabecera
  const titles = `<h1>${esc(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}`;
  if (desktop.matches) {
    $('#top').innerHTML = `<div class="bar"><span class="brand">${brandMark()}Liga Commander</span>${ctxSwitch()}</div><div class="titles">${titles}</div>`;
    $('#top .bar').append(tabs);
  } else {
    $('#top').innerHTML = `${ctxSwitch()}${titles}`;
  }
  document.title = `${title} · Liga Commander`;
}

function brandMark() {
  return '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="6" fill="#13264d"/><rect x="6" y="8" width="20" height="4" fill="#f5c542"/><rect x="6" y="14" width="20" height="4" fill="#fff"/><rect x="6" y="20" width="20" height="4" fill="#fff" opacity=".6"/><rect y="27" width="32" height="2" fill="#2bd67b"/></svg>';
}

function dock(html, { mobileOnly = false } = {}) {
  $('#dock').innerHTML = html;
  $('#dock').classList.toggle('mobile-only', mobileOnly);
  $('#main').classList.toggle('no-dock', !html);
}

// ——— Render principal con reordenamiento animado de la tabla ———
function render() {
  const before = new Map();
  document.querySelectorAll('[data-row]').forEach((el) => before.set(el.dataset.row, el.getBoundingClientRect().top));

  renderTabs();
  const main = $('#main');
  if (app.view === 'ronda') viewRonda(main);
  else if (app.view === 'tabla') viewTabla(main);
  else if (app.view === 'jugadores') viewJugadores(main);
  else viewHistorial(main);

  if (!reduceMotion.matches && before.size) {
    document.querySelectorAll('[data-row]').forEach((el) => {
      const prev = before.get(el.dataset.row);
      if (prev == null) return;
      const dy = prev - el.getBoundingClientRect().top;
      if (Math.abs(dy) < 2) return;
      el.animate(
        [{ transform: `translateY(${dy}px)`, background: 'rgba(43,214,123,0.16)' }, { transform: 'translateY(0)', background: 'transparent' }],
        { duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      );
    });
  }
}

// ——— Tabla compartida ———
function moveIcon(id, mv = moves) {
  const m = mv[id] ?? 0;
  if (m > 0) return icon.up(`Subió ${plural(m, 'puesto', 'puestos')}`);
  if (m < 0) return icon.down(`Bajó ${plural(-m, 'puesto', 'puestos')}`);
  return icon.same('Sin cambio');
}

function standingsTable(list, { compact = false, moves: mv = moves } = {}) {
  const hasAdj = !compact && list.some((r) => r.adjust !== 0);
  return `
  <div class="standings">
    <table>
      <caption class="vh">Tabla de posiciones</caption>
      <thead><tr>
        <th scope="col" class="c"><span class="vh">Posición</span>#</th>
        <th scope="col"><span class="vh">Movimiento</span></th>
        <th scope="col" class="l">Jugador</th>
        <th scope="col" title="Mesas jugadas">${compact ? 'MJ' : '<span class="long">Mesas</span><span class="short">MJ</span>'}</th>
        <th scope="col" title="Mesas ganadas">${compact ? 'G' : '<span class="long">Ganadas</span><span class="short">G</span>'}</th>
        ${hasAdj ? '<th scope="col" title="Ajustes de puntos">Aj.</th>' : ''}
        <th scope="col">Pts</th>
      </tr></thead>
      <tbody>
      ${list.map((r) => `
        <tr data-row="${r.id}" class="${r.rank === 1 && r.points > 0 ? 'lead' : ''}">
          <td class="pos"><span>${r.rank}</span></td>
          <td class="mvc">${moveIcon(r.id, mv)}</td>
          <td class="name">${esc(r.name)}</td>
          <td>${r.played}</td>
          <td>${r.wins}</td>
          ${hasAdj ? `<td class="${r.adjust ? 'adj' : ''}">${r.adjust ? signed(r.adjust) : '–'}</td>` : ''}
          <td class="pts">${r.points}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

function pointsOf(id, list = rows) {
  return list.find((r) => r.id === id)?.points ?? 0;
}

function name(id) {
  return st.playerById.get(id)?.name ?? '¿?';
}

function tablePlan(n) {
  if (n === 0) return { ok: false, text: 'Elige a los jugadores que juegan.' };
  try {
    const sizes = tableSizes(n);
    const fours = sizes.filter((s) => s === 4).length;
    const threes = sizes.length - fours;
    const parts = [fours && plural(fours, 'mesa de 4', 'mesas de 4'), threes && plural(threes, 'mesa de 3', 'mesas de 3')].filter(Boolean);
    return { ok: true, text: `${plural(n, 'jugador', 'jugadores')} · ${parts.join(' y ')}` };
  } catch {
    return { ok: false, text: n < 3 ? `Con ${n} no alcanza para una mesa: mínimo 3.` : 'Con 5 no se pueden armar mesas de 3 o 4: suma o quita a alguien.' };
  }
}

function pickList(ids, key, list = rows) {
  if (app.pickedFor !== key) {
    app.pickedFor = key;
    app.picked = new Set(ids.default);
  }
  return `
  <div class="tools">
    <button class="btn quiet" data-act="pick-all">Todos</button>
    <button class="btn quiet" data-act="pick-none">Ninguno</button>
  </div>
  <div class="panel"><ul class="pick">
    ${ids.all.map((id) => `
      <li><label>
        <input type="checkbox" data-pick="${id}" ${app.picked.has(id) ? 'checked' : ''} />
        <span class="box">${icon.check()}</span>
        <span class="who">${esc(name(id))}</span>
        <span class="meta">${pts(pointsOf(id, list))}</span>
      </label></li>`).join('')}
  </ul></div>`;
}

function planBox() {
  const plan = tablePlan(app.picked.size);
  return `<div class="plan ${plan.ok ? '' : 'bad'}" id="plan" aria-live="polite"><strong>${esc(plan.text)}</strong></div>`;
}

function stepper(id, value, label) {
  return `
    <div class="stepper">
      <button type="button" class="btn quiet" data-step-for="${id}" data-dir="-1" aria-label="Una ${label} menos">${icon.minus()}</button>
      <input id="${id}" class="field" inputmode="numeric" value="${value}" />
      <button type="button" class="btn quiet" data-step-for="${id}" data-dir="1" aria-label="Una ${label} más">${icon.plus()}</button>
    </div>`;
}

// ——— Vista: Ronda ———
function viewRonda(main) {
  const d = st.open[app.ctx];
  if (d) return roundView(main, d);
  if (app.ctx === 'liga') return leagueHome(main);
  return casualHome(main);
}

function noPlayers(main, title, sub) {
  header(title, sub);
  main.innerHTML = `
    <section class="empty">
      <h2>Ahora, los jugadores</h2>
      <p>Registra a quienes compiten. Los mismos jugadores sirven para la liga y para los días casuales.</p>
      <div class="row"><button class="btn primary" data-go="jugadores">${icon.plus()}Registrar jugadores</button></div>
    </section>`;
  dock('');
}

function newLeagueScreen(main, last) {
  const champ = last?.status === 'finished' ? standings(st, last.id).filter((r) => r.rank === 1 && r.played > 0) : [];
  header(last ? 'Nueva liga' : 'Crea la liga', 'Define cuántas fechas tendrá la liga.');
  main.innerHTML = `
    ${last ? `
    <section class="ended ${last.status}">
      <p class="t">${leagueName(last)} ${leagueStatusText(last)}</p>
      <p>${last.status === 'cancelled'
        ? `Motivo: ${esc(last.cancelReason)}. Sin campeón; su tabla e historial siguen visibles.`
        : `${champ.length > 1 ? 'Campeones' : 'Campeón'}: <strong>${champ.map((r) => esc(r.name)).join(' · ') || '—'}</strong>`}</p>
    </section>` : ''}
    <section class="empty">
      <h2>¿Cuántas fechas se juegan?</h2>
      <p>Cada fecha de liga suma a la tabla de la liga. Los días casuales se juegan aparte y no gastan fechas. Después puedes ampliar la liga, pero no recortarla.</p>
      <label class="label" for="league-dates">Fechas de liga</label>
      <div style="max-width:280px">${stepper('league-dates', app.setupDates, 'fecha')}</div>
      <p class="hint" style="padding-left:0">Entre 1 y 99. ${last ? 'Todos empiezan en 0 puntos.' : ''}</p>
      ${!last && !st.entries.length && !app.demo ? '<div class="row" style="margin-top:18px"><label class="btn secondary">Restaurar copia<input type="file" accept="application/json,.json" data-act="restore" class="vh" /></label></div>' : ''}
    </section>`;
  dock(`<button class="btn primary" data-act="create-league">Crear ${last ? 'nueva ' : ''}liga</button>`);
}

function leagueHome(main) {
  const l = st.activeLeague;
  if (!l) return newLeagueScreen(main, st.leagues.at(-1));
  if (!st.players.length) return noPlayers(main, `${leagueName(l)} · ${plural(l.dates ?? 0, 'fecha', 'fechas')}`, 'Mesas de 3 o 4 · 1.º 4 pts, 2.º 3, 3.º 2, 4.º 1');
  const next = l.dateIds.length + 1;
  const byTable = next > 1;
  header(`Fecha ${next}${l.dates ? ` de ${l.dates}` : ''}`,
    byTable ? 'La ronda 1 se arma por la tabla de la liga.' : 'Primera fecha: la ronda 1 se sortea al azar.');
  main.innerHTML = `
    <h2 class="sec-title">¿Quién juega? <span class="aside">${plural(st.players.length, 'registrado', 'registrados')}</span></h2>
    ${pickList({ all: rows.map((r) => r.id), default: [] }, `open-liga-${l.id}-${next}`)}
    ${planBox()}
    ${byTable ? '<p class="hint">Si hay empate en un corte, desempatan las mesas ganadas y luego un sorteo; quien pierde encabeza la mesa siguiente. Los jugadores nuevos van a las últimas mesas.</p>' : ''}
    <section class="danger-zone">
      <h2>${leagueName(l)} · ${leagueDatesText(l)}</h2>
      <p>Si la liga no puede seguir, puedes cancelarla: archivarla sin campeón o borrarla de este dispositivo.</p>
      <button class="btn secondary" data-act="cancel-league">Cancelar liga</button>
    </section>`;
  dock(`<button class="btn primary" data-act="open-date" ${tablePlan(app.picked.size).ok ? '' : 'disabled'}>${byTable ? 'Armar ronda 1 por la tabla' : 'Sortear ronda 1'}</button>`);
}

function casualHome(main) {
  if (!st.players.length) return noPlayers(main, 'Día casual', 'Tabla propia del día; no suma a la liga.');
  const n = st.dates.filter((x) => x.kind === 'casual').length + 1;
  header(`Día casual ${n}`, 'Los puntos cuentan solo para la tabla del día. Ronda 1 al azar.');
  main.innerHTML = `
    <h2 class="sec-title">¿Quién juega? <span class="aside">${plural(st.players.length, 'registrado', 'registrados')}</span></h2>
    ${pickList({ all: st.players.map((p) => p.id), default: [] }, `open-casual-${n}`)}
    ${planBox()}
    ${st.open.liga ? `<p class="hint">La ${lower(dateTitle(st.open.liga))} de la liga sigue en pausa; vuelve a ella con el menú Liga.</p>` : ''}`;
  dock(`<button class="btn primary" data-act="open-date" ${tablePlan(app.picked.size).ok ? '' : 'disabled'}>Sortear ronda 1</button>`);
}

function roundView(main, d) {
  const scope = d.kind === 'liga' ? d.leagueId : d.id;
  const list = tableFor(scope);
  const round = d.rounds[d.rounds.length - 1];
  const done = round.tables.filter((t) => t.result).length;
  const pending = round.tables.filter((t) => !t.result);
  const playing = new Set(round.tables.flatMap((t) => t.seats));
  header(`${dateTitle(d)} · Ronda ${round.n}`,
    `${plural(playing.size, 'jugador', 'jugadores')} · ${plural(round.tables.length, 'mesa', 'mesas')} · ${plural(done, 'registrada', 'registradas')}`);

  const nextPending = pending[0];
  const fixtures = round.tables.map((t) => {
    if (t.result) {
      return `
      <article class="fixture" data-state="sealed" aria-label="Mesa ${t.n}, registrada">
        <div class="hd">Mesa ${t.n}<span class="state sealed">${icon.lock()}Registrada</span></div>
        ${t.result.order.map((id, i) => `
          <div class="seat"><span class="n">${i + 1}</span><span class="who">${esc(name(id))}</span><span class="pts">+${t.result.points[id]}</span></div>`).join('')}
      </article>`;
    }
    return `
      <article class="fixture" data-state="live" aria-label="Mesa ${t.n}, en juego">
        <div class="hd">Mesa ${t.n}<span class="state live">En juego</span></div>
        ${t.seats.map((id, i) => `
          <div class="seat"><span class="n">${i + 1}</span><span class="who">${esc(name(id))}</span><span class="pts">${pointsOf(id, list)}<small>pts</small></span></div>`).join('')}
        <div class="ft"><button class="btn quiet${t === nextPending ? ' next' : ''} block" data-act="result" data-table="${t.n}">Registrar resultado</button></div>
      </article>`;
  }).join('');

  const roundDone = pending.length === 0;
  const tableName = d.kind === 'liga' ? 'liga acumulada' : 'tabla del día';
  const other = d.kind === 'liga' ? 'casual' : 'liga';
  main.innerHTML = `
    <div class="split">
      <section>
        <h2 class="sec-title">Mesas <span class="aside">${roundDone ? 'Ronda completa' : `${pending.length} en juego`}</span></h2>
        <div class="fixtures">${fixtures}</div>
        ${roundDone ? `<p class="hint">Todas las mesas están registradas. Arma la siguiente ronda por la ${d.kind === 'liga' ? 'tabla de la liga' : 'tabla del día'}, o cierra ${d.kind === 'liga' ? 'la fecha' : 'el día'}.</p>` : ''}
        <div class="tools leave"><button class="btn quiet" data-act="leave">${icon.exit()}Salir ${d.kind === 'liga' ? 'de la fecha' : 'del día'}</button></div>
        ${st.open[other] ? `<p class="hint">${other === 'liga' ? 'Hay una fecha de liga en pausa' : 'Hay un día casual en pausa'}: cámbiate con el menú ${other === 'liga' ? 'Liga' : 'Casual'}.</p>` : ''}
      </section>
      <section>
        <h2 class="sec-title">Tabla <span class="aside">${roundDone ? `orden de la próxima ronda · ${tableName}` : tableName}</span></h2>
        ${standingsTable(list.filter((r) => d.attendees.includes(r.id) || playing.has(r.id)), { compact: true, moves: movesFor(scope) })}
      </section>
    </div>`;

  if (roundDone) {
    dock(`<button class="btn primary" data-act="next-round">Armar ronda ${round.n + 1}</button>
          <button class="btn secondary" data-act="close-date">${d.kind === 'liga' ? 'Cerrar fecha' : 'Cerrar día'}</button>`);
  } else {
    dock(`<button class="btn primary" data-act="result" data-table="${pending[0].n}">Registrar mesa ${pending[0].n}</button>`, { mobileOnly: true });
  }
}

// ——— Vista: Tabla ———
function scopeLabel(d) {
  if (!d) return null;
  const title = dateTitle(d);
  if (d.closed) return `Tras ${d.kind === 'liga' ? 'la' : 'el'} ${lower(title)}`;
  const round = d.rounds[d.rounds.length - 1];
  const recorded = round.tables.filter((t) => t.result).length;
  if (recorded === round.tables.length) return `${title} · tras la ronda ${round.n}`;
  if (recorded === 0 && round.n > 1) return `${title} · tras la ronda ${round.n - 1}`;
  return `${title} · ronda ${round.n} en juego`;
}

function tablaTarget() {
  if (app.ctx === 'liga') {
    const l = st.leagueById.get(app.tablaLeague) ?? st.leagueById.get(st.league.id) ?? null;
    if (!l) return null;
    const lastDate = l.dateIds.length ? st.dateById.get(l.dateIds.at(-1)) : null;
    return { kind: 'liga', scope: l.id, league: l, lastDate };
  }
  const casuals = st.dates.filter((x) => x.kind === 'casual');
  const d = st.dateById.get(app.tablaCasual) ?? casuals.at(-1) ?? null;
  return d ? { kind: 'casual', scope: d.id, date: d, lastDate: d } : null;
}

function viewTabla(main) {
  const target = tablaTarget();
  if (!target || !st.players.length) {
    header(app.ctx === 'liga' ? 'Tabla de la liga' : 'Tabla del día casual', 'Aún no hay resultados');
    main.innerHTML = `<section class="empty"><h2>La tabla está vacía</h2><p>${app.ctx === 'liga' ? 'Cuando haya una liga con resultados, aquí aparece su clasificación.' : 'Cuando juegues un día casual, aquí aparece su tabla.'}</p></section>`;
    dock('');
    return;
  }
  const list = tableFor(target.scope);
  let picker = '';
  let banner = '';
  if (target.kind === 'liga') {
    const l = target.league;
    header(`Tabla · ${leagueName(l)}`, `${l.status === 'active' ? (scopeLabel(target.lastDate) ?? 'Sin fechas todavía') : `Liga ${leagueStatusText(l)}`} · ${leagueDatesText(l)}`);
    if (st.leagues.length > 1) {
      picker = `<label class="label" for="pick-league" style="margin:16px 16px 8px">Liga</label>
        <div style="padding:0 16px"><select id="pick-league" class="field" data-act="pick-league" style="width:100%">
          ${[...st.leagues].reverse().map((x) => `<option value="${x.id}" ${x.id === l.id ? 'selected' : ''}>${leagueName(x)} · ${leagueStatusText(x)} · ${leagueDatesText(x)}</option>`).join('')}
        </select></div>`;
    }
    const leaders = list.filter((r) => r.rank === 1 && r.played > 0);
    if (l.status === 'finished' && leaders.length) {
      banner = `<div class="champ">${icon.trophy()}<p class="n">${leaders.length > 1 ? 'Campeones' : 'Campeón'}: ${leaders.map((r) => esc(r.name)).join(' · ')}</p></div>`;
    } else if (l.status === 'cancelled') {
      banner = `<section class="ended cancelled"><p class="t">Liga cancelada · sin campeón</p><p>Motivo: ${esc(l.cancelReason)}</p></section>`;
    }
  } else {
    const d = target.date;
    header(`Tabla · ${dateTitle(d)}`, `${scopeLabel(d)} · solo puntos del día`);
    const casuals = st.dates.filter((x) => x.kind === 'casual');
    if (casuals.length > 1) {
      picker = `<label class="label" for="pick-casual" style="margin:16px 16px 8px">Día casual</label>
        <div style="padding:0 16px"><select id="pick-casual" class="field" data-act="pick-casual" style="width:100%">
          ${[...casuals].reverse().map((x) => `<option value="${x.id}" ${x.id === d.id ? 'selected' : ''}>${dateTitle(x)} · ${fmtShort.format(new Date(x.at))}${x.closed ? '' : ' · en juego'}</option>`).join('')}
        </select></div>`;
    }
  }
  main.innerHTML = `
    <div class="narrow">
      ${picker}
      ${banner}
      <h2 class="sec-title">Clasificación <span class="aside">puntos, luego mesas ganadas</span></h2>
      ${standingsTable(list, { moves: movesFor(target.scope) })}
      <div class="legend">
        <span>${icon.up()}subió en la última ronda</span>
        <span>${icon.down()}bajó</span>
        <span>1.º 4 pts · 2.º 3 · 3.º 2 · 4.º 1</span>
      </div>
      ${target.kind === 'liga' && target.league.status === 'active' && target.league.dates != null ? `
      <div class="backup" style="margin-top:22px">
        <h2>Fechas de la liga</h2>
        <p>${leagueDatesText(target.league)}. Puedes ampliar la liga; no se puede recortar.</p>
        <div class="row"><button class="btn secondary" data-act="extend-league">${icon.plus()}Ampliar fechas</button></div>
      </div>` : ''}
    </div>`;
  dock(`<button class="btn gold" data-act="export">${icon.share()}Exportar imagen</button>`);
}

// ——— Vista: Jugadores ———
function viewJugadores(main) {
  header('Jugadores', `${plural(st.players.length, 'registrado', 'registrados')} · comunes a liga y casual`);
  const byPts = new Map(rows.map((r) => [r.id, r]));
  main.innerHTML = `
    <div class="narrow">
      <form class="add" data-form="add-player" autocomplete="off">
        <label for="new-player" class="vh">Nombre del jugador</label>
        <input id="new-player" class="field" name="name" placeholder="Nombre del jugador" maxlength="60" enterkeyhint="done" required />
        <button class="btn primary" type="submit">${icon.plus()}Agregar</button>
      </form>
      ${st.players.length ? `
      <div class="panel"><ul class="roster">
        ${[...st.players].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((p) => {
          const r = byPts.get(p.id);
          return `<li><span>${esc(p.name)}</span><span class="meta">${plural(r.played, 'mesa', 'mesas')}</span><span class="pts">${r.points}</span></li>`;
        }).join('')}
      </ul></div>
      <p class="hint">Mesas y puntos de ${st.league.id ? leagueName(st.leagueById.get(st.league.id)) : 'la liga'}. Los jugadores no se eliminan: sus resultados quedan en el historial. Quien se suma a mitad de liga empieza en las últimas mesas.</p>` : '<p class="hint">Agrega a cada competidor una sola vez; luego eliges quién juega cada día.</p>'}
    </div>`;
  dock('');
}

// ——— Vista: Historial ———
function seatedHow(e) {
  const d = st.dateById.get(e.dateId);
  if (e.round > 1) return d.kind === 'liga' ? 'armada por la tabla de la liga' : 'armada por la tabla del día';
  return d.kind === 'liga' && d.leagueN > 1 ? 'armada por la tabla de la liga' : 'sorteada';
}

function viewHistorial(main) {
  const inCtx = (e) => {
    if (e.type === 'player-add') return true;
    const lid = st.entryLeague.get(e.seq);
    if (app.ctx === 'liga') return Boolean(lid);
    if (lid) return false;
    return e.dateId != null;
  };
  const entries = st.entries.filter(inCtx);
  header(`Historial · ${app.ctx === 'liga' ? 'Liga' : 'Casual'}`, `${plural(entries.length, 'registro', 'registros')} · nada se borra ni se edita`);
  const groups = [];
  let current = { title: 'Jugadores y ligas', items: [] };
  groups.push(current);
  for (const e of entries) {
    if (e.type === 'date-open') {
      current = { title: `${dateTitle(st.dateById.get(e.dateId))} · ${fmtDay.format(new Date(e.at))}`, items: [] };
      groups.push(current);
    }
    current.items.push(e);
  }

  const item = (e) => {
    const when = `<p class="when">${esc(fmtTime.format(new Date(e.at)))}</p>`;
    const d = e.dateId ? st.dateById.get(e.dateId) : null;
    const l = st.leagueById.get(e.leagueId ?? st.entryLeague.get(e.seq));
    switch (e.type) {
      case 'player-add':
        return `<li class="item">${icon.jugadores()}<div><p class="t">${esc(e.name)} se registra</p>${when}</div></li>`;
      case 'league-create':
        return `<li class="item">${icon.tabla()}<div><p class="t">${leagueName(l)} creada · ${plural(e.dates, 'fecha', 'fechas')}</p>${when}</div></li>`;
      case 'league-setup':
      case 'league-extend':
        return `<li class="item">${icon.tabla()}<div><p class="t">${leagueName(l)}: ${plural(e.dates, 'fecha', 'fechas')}</p>${when}</div></li>`;
      case 'league-cancel':
        return `<li class="item adjust">${icon.close()}<div><p class="t">${leagueName(l)} cancelada</p><p>${esc(e.reason)}</p>${when}</div></li>`;
      case 'date-open':
        return `<li class="item">${icon.ronda()}<div><p class="t">${esc(dateTitle(d))} abiert${fem(d)} · ${plural(e.attendees.length, 'jugador', 'jugadores')}</p>${when}</div></li>`;
      case 'round-seat':
        return `<li class="item">${icon.ronda()}<div><p class="t">Ronda ${e.round} ${seatedHow(e)} · ${plural(e.tables.length, 'mesa', 'mesas')}</p>${when}</div></li>`;
      case 'result':
        return `<li class="item result">${icon.lock()}<div><p class="t">Mesa ${e.table} · Ronda ${e.round}</p>
          <ol class="order">${e.order.map((id, i) => `<li><b>${i + 1}</b><span>${esc(name(id))}</span><span>+${e.points[id]}</span></li>`).join('')}</ol>${when}</div></li>`;
      case 'adjust':
        return `<li class="item adjust">${icon.scale()}<div><p class="t">Ajuste a ${esc(name(e.playerId))} <span class="delta ${e.delta > 0 ? 'pos' : 'neg'}">${signed(e.delta)}</span></p><p>${esc(e.reason)}</p>${when}</div></li>`;
      case 'date-close':
        return `<li class="item">${icon.check()}<div><p class="t">${esc(dateTitle(d))} cerrad${fem(d)}${e.discarded?.length ? ` antes de tiempo · ${e.discarded.length === 1 ? `mesa ${e.discarded[0]} descartada` : `mesas ${e.discarded.join(', ')} descartadas`}` : ''}</p>${when}</div></li>`;
      default:
        return '';
    }
  };

  main.innerHTML = `
    <div class="narrow">
      ${app.ctx === 'liga' && st.activeLeague ? `<div class="tools" style="padding-top:16px"><button class="btn quiet" data-act="adjust">${icon.scale()}Ajustar puntos</button></div>` : ''}
      ${entries.length ? `
        <ul class="log">
          ${[...groups].reverse().filter((g) => g.items.length).map((g) => `
            <li class="log-date">${esc(g.title)}</li>
            ${[...g.items].reverse().map(item).join('')}`).join('')}
        </ul>` : '<section class="empty"><h2>Sin registros todavía</h2><p>Cada jugador, ronda, resultado y ajuste queda aquí, en orden, y no se puede editar.</p></section>'}
      <section class="backup">
        <h2>Copia de seguridad</h2>
        <p>Los datos viven solo en este dispositivo. Descarga una copia después de cada día de juego.</p>
        <div class="row">
          <button class="btn secondary" data-act="backup" ${st.entries.length ? '' : 'disabled'}>${icon.download()}Descargar copia</button>
          ${!st.entries.length && !app.demo ? '<label class="btn secondary">Restaurar copia<input type="file" accept="application/json,.json" data-act="restore" class="vh" /></label>' : ''}
        </div>
      </section>
    </div>`;
  dock('');
}

// ——— Hojas ———
const sheet = () => $('#sheet');

function openSheet(html, onReady) {
  const el = sheet();
  el.innerHTML = html;
  el.onclick = null;
  el.onchange = null;
  el.oninput = null;
  if (!el.open) el.showModal();
  onReady?.(el);
}

function closeSheet() {
  if (sheet().open) sheet().close();
}

function sheetHead(title) {
  return `<div class="hd"><h2 id="sheet-title">${esc(title)}</h2><button class="x" data-act="close-sheet" aria-label="Cerrar">${icon.close()}</button></div>`;
}

function resultSheet(d, tableN) {
  const round = d.rounds[d.rounds.length - 1];
  const t = round.tables[tableN - 1];
  let order = [];
  let confirming = false;

  const draw = () => {
    const complete = order.length === t.seats.length;
    openSheet(`
      ${sheetHead(`Mesa ${t.n} · Ronda ${round.n}`)}
      <div class="body">
        ${confirming ? `
          <ol class="order-pick" aria-label="Resultado">
            ${order.map((id, i) => `<li><button type="button" aria-pressed="true" disabled style="opacity:1;cursor:default"><span class="slot">${i + 1}</span><span class="who">${esc(name(id))}</span><span class="gain">+${POINTS[i]}</span></button></li>`).join('')}
          </ol>
          <div class="seal">${icon.lock()}<p><strong>Al sellar, este resultado queda fijo en el historial.</strong> No se puede cambiar ni borrar; si hubo un error, se corrige con un ajuste de puntos.</p></div>
        ` : `
          <p>Toca a cada jugador en el orden en que terminó: primero el ganador.</p>
          <div class="order-pick" role="group" aria-label="Orden de llegada">
            ${t.seats.map((id) => {
              const pos = order.indexOf(id);
              return `<button type="button" data-seat="${id}" aria-pressed="${pos >= 0}">
                <span class="slot">${pos >= 0 ? pos + 1 : ''}</span><span class="who">${esc(name(id))}</span>
                <span class="gain">${pos >= 0 ? `+${POINTS[pos]}` : ''}</span></button>`;
            }).join('')}
          </div>`}
      </div>
      <div class="ft">
        ${confirming
          ? '<button class="btn secondary" data-step="back">Volver</button><button class="btn primary" data-step="seal">Sellar resultado</button>'
          : `<button class="btn secondary" data-step="undo" ${order.length ? '' : 'disabled'}>${icon.undo()}Deshacer</button>
             <button class="btn primary" data-step="review" ${complete ? '' : 'disabled'}>Revisar</button>`}
      </div>`, (el) => {
      el.onclick = async (ev) => {
        const seatBtn = ev.target.closest('[data-seat]');
        const step = ev.target.closest('[data-step]')?.dataset.step;
        if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
        if (seatBtn) {
          const id = seatBtn.dataset.seat;
          const at = order.indexOf(id);
          order = at >= 0 ? order.slice(0, at) : [...order, id];
          // Con un jugador por ubicar, su puesto es el último: se completa solo.
          if (order.length === t.seats.length - 1) order.push(t.seats.find((s) => !order.includes(s)));
          draw();
          el.querySelector(`[data-seat="${id}"]`)?.focus();
        } else if (step === 'undo') {
          order = order.slice(0, Math.max(0, order.length - (order.length === t.seats.length ? 2 : 1)));
          draw();
        } else if (step === 'review') {
          confirming = true; draw(); el.querySelector('[data-step="seal"]')?.focus();
        } else if (step === 'back') {
          confirming = false; draw();
        } else if (step === 'seal') {
          const entry = attempt(() => recordResult(st, d.id, round.n, t.n, order));
          if (!entry) return;
          closeSheet();
          await commit(entry, `Mesa ${t.n} sellada. Gana ${name(order[0])}.`);
        }
      };
    });
  };
  draw();
}

function roundSheet(d) {
  const round = d.rounds[d.rounds.length - 1];
  const prev = round.tables.flatMap((t) => t.seats);
  const list = tableFor(d.kind === 'liga' ? d.leagueId : d.id);
  app.pickedFor = null;
  const key = `round-${d.id}-${round.n + 1}`;
  const draw = () => {
    openSheet(`
      ${sheetHead(`Ronda ${round.n + 1}`)}
      <div class="body" style="padding-left:0;padding-right:0">
        <p style="padding:0 20px 12px">Se sienta por la ${d.kind === 'liga' ? 'tabla de la liga' : 'tabla del día'}: los cuatro primeros en la mesa 1, los siguientes en la 2. Desmarca a quien ya no juega.</p>
        ${pickList({ all: list.map((r) => r.id), default: prev }, key, list)}
        ${planBox()}
      </div>
      <div class="ft">
        <button class="btn secondary" data-act="close-sheet">Cancelar</button>
        <button class="btn primary" data-step="seat" ${tablePlan(app.picked.size).ok ? '' : 'disabled'}>Sentar ronda ${round.n + 1}</button>
      </div>`, (el) => {
      el.onclick = async (ev) => {
        if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
        if (handlePickTools(ev, list)) return draw();
        if (ev.target.closest('[data-step="seat"]')) {
          const entry = attempt(() => nextRound(st, d.id, [...app.picked]));
          if (!entry) return;
          closeSheet();
          await commit(entry, `Ronda ${round.n + 1} armada.`);
        }
      };
      el.onchange = (ev) => { if (handlePick(ev)) syncPlan(el, true); };
    });
  };
  draw();
}

function closeDateSheet(d, { early = false } = {}) {
  const round = d.rounds[d.rounds.length - 1];
  const pending = round.tables.filter((t) => !t.result).map((t) => t.n);
  const l = d.leagueId ? st.leagueById.get(d.leagueId) : null;
  const last = l && l.dates != null && d.leagueN >= l.dates;
  openSheet(`
    ${sheetHead(`Cerrar ${lower(dateTitle(d))}`)}
    <div class="body">
      <p>Se jugaron ${plural(round.n, 'ronda', 'rondas')}. Al cerrar no se pueden agregar más rondas; ${d.kind === 'liga' ? 'los puntos sellados quedan en la tabla de la liga.' : 'la tabla del día queda guardada y no suma a la liga.'}</p>
      ${pending.length ? `<div class="seal warn">${icon.close()}<p><strong>${pending.length === 1 ? `La mesa ${pending[0]} no está sellada` : `Las mesas ${pending.join(', ')} no están selladas`}.</strong> Se descartan: no suman puntos y quedan anotadas en el historial.</p></div>` : ''}
      ${last ? `<div class="seal">${icon.trophy()}<p><strong>Es la última fecha.</strong> Al cerrarla termina la liga y se corona al campeón.</p></div>` : ''}
    </div>
    <div class="ft">
      <button class="btn secondary" data-act="close-sheet">Volver</button>
      <button class="btn primary" data-step="close">${pending.length ? 'Descartar y cerrar' : 'Cerrar'}</button>
    </div>`, (el) => {
    el.onclick = async (ev) => {
      if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
      if (ev.target.closest('[data-step="close"]')) {
        const entry = attempt(() => closeDate(st, d.id, { discardPending: early || pending.length > 0 }));
        if (!entry) return;
        closeSheet();
        if (d.kind === 'casual') app.tablaCasual = d.id;
        await commit(entry, `${dateTitle(d)} cerrad${fem(d)}.`);
        go('tabla');
      }
    };
  });
}

function leaveSheet(d) {
  const other = d.kind === 'liga' ? 'casual' : 'liga';
  const otherOpen = st.open[other];
  const otherLabel = other === 'casual'
    ? (otherOpen ? `Ir al ${lower(dateTitle(otherOpen))}` : 'Ir a un día casual')
    : (otherOpen ? `Ir a la ${lower(dateTitle(otherOpen))}` : 'Ir a la liga');
  openSheet(`
    ${sheetHead(`Salir ${d.kind === 'liga' ? 'de la' : 'del'} ${lower(dateTitle(d))}`)}
    <div class="body">
      <div class="choices">
        <button type="button" class="choice" data-step="pause">
          <strong>Pausar</strong>
          <span>${dateTitle(d)} queda abiert${fem(d)} tal cual, con sus mesas. Vuelves con el menú ${d.kind === 'liga' ? 'Liga' : 'Casual'} y sigues donde quedó.</span>
        </button>
        <button type="button" class="choice" data-step="close-now">
          <strong>Cerrar ahora</strong>
          <span>Termina en este punto. Lo sellado cuenta; las mesas sin sellar se descartan.</span>
        </button>
      </div>
    </div>
    <div class="ft">
      <button class="btn secondary" data-act="close-sheet">Volver</button>
    </div>`, (el) => {
    el.onclick = (ev) => {
      if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
      const step = ev.target.closest('[data-step]')?.dataset.step;
      if (step === 'pause') {
        closeSheet();
        setCtx(other);
        go('ronda');
        toast(`${dateTitle(d)} en pausa. ${otherLabel}.`);
      } else if (step === 'close-now') {
        closeDateSheet(d, { early: true });
      }
    };
  });
}

function cancelLeagueSheet() {
  const l = st.activeLeague;
  let mode = 'archive';
  let reason = '';
  const draw = () => {
    openSheet(`
      ${sheetHead(`Cancelar ${leagueName(l)}`)}
      <div class="body">
        <div class="seg" role="radiogroup" aria-label="Cómo cancelar" style="margin:0">
          <button type="button" role="radio" aria-checked="${mode === 'archive'}" data-mode="archive"><strong>Archivar</strong><span>Queda cancelada, sin campeón, con su tabla e historial visibles.</span></button>
          <button type="button" role="radio" aria-checked="${mode === 'delete'}" data-mode="delete"><strong>Borrar</strong><span>Se elimina de este dispositivo con sus fechas, resultados y ajustes.</span></button>
        </div>
        ${mode === 'archive' ? `
          <label class="label" for="cancel-reason">Motivo</label>
          <textarea id="cancel-reason" class="field" style="width:100%" maxlength="160" placeholder="Ej.: la tienda cerró por la temporada">${esc(reason)}</textarea>
        ` : `
          <div class="seal warn">${icon.close()}<p><strong>Esto no se puede deshacer.</strong> Se borran ${leagueName(l)}, sus ${plural(l.dateIds.length, 'fecha', 'fechas')} y sus ajustes. Los jugadores y los días casuales se conservan. Descarga una copia antes si dudas.</p></div>
          <label class="label" for="cancel-confirm">Escribe BORRAR para confirmar</label>
          <input id="cancel-confirm" class="field" style="width:100%" autocomplete="off" autocapitalize="characters" />
        `}
        ${st.open.liga ? `<p class="hint" style="padding-left:0">La ${lower(dateTitle(st.open.liga))} abierta también se cierra; sus mesas sin sellar se descartan.</p>` : ''}
        <p class="err" id="cancel-err" role="alert"></p>
      </div>
      <div class="ft">
        <button class="btn secondary" data-act="close-sheet">Volver</button>
        <button class="btn ${mode === 'delete' ? 'danger' : 'primary'}" data-step="confirm">${mode === 'delete' ? 'Borrar liga' : 'Archivar liga'}</button>
      </div>`, (el) => {
      el.oninput = () => { reason = el.querySelector('#cancel-reason')?.value ?? reason; };
      el.onclick = async (ev) => {
        if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
        const m = ev.target.closest('[data-mode]')?.dataset.mode;
        if (m && m !== mode) { mode = m; draw(); return; }
        if (!ev.target.closest('[data-step="confirm"]')) return;
        const err = el.querySelector('#cancel-err');
        try {
          if (mode === 'archive') {
            const entry = cancelLeague(st, l.id, el.querySelector('#cancel-reason').value);
            closeSheet();
            await commit(entry, `${leagueName(l)} cancelada y archivada.`);
          } else {
            if (el.querySelector('#cancel-confirm').value.trim().toUpperCase() !== 'BORRAR') throw new Error('Escribe BORRAR para confirmar.');
            const next = purgeLeague(app.store.log, l.id);
            closeSheet();
            await app.store.replaceAll(next);
            app.tablaLeague = null;
            refresh();
            render();
            toast(`${leagueName(l)} borrada.`);
          }
        } catch (e) {
          err.textContent = e.message;
        }
      };
    });
  };
  draw();
}

function adjustSheet() {
  let playerId = rows[0]?.id;
  let delta = 0;
  let reason = '';
  openSheet(`
    ${sheetHead('Ajustar puntos')}
    <form class="body" data-form="adjust" novalidate>
      <p>El ajuste se suma a ${leagueName(st.activeLeague)} como un registro nuevo. Los resultados sellados no cambian.</p>
      <label class="label" for="adj-player">Jugador</label>
      <select id="adj-player" class="field" name="player" style="width:100%">
        ${[...st.players].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((p) => `<option value="${p.id}" ${p.id === playerId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
      </select>
      <label class="label" for="adj-delta">Puntos</label>
      <div class="stepper">
        <button type="button" class="btn quiet" data-step="minus" aria-label="Restar un punto">${icon.minus()}</button>
        <input id="adj-delta" class="field" name="delta" inputmode="numeric" value="0" aria-describedby="adj-preview" />
        <button type="button" class="btn quiet" data-step="plus" aria-label="Sumar un punto">${icon.plus()}</button>
      </div>
      <p class="preview" id="adj-preview"></p>
      <label class="label" for="adj-reason">Motivo</label>
      <textarea id="adj-reason" class="field" name="reason" style="width:100%" placeholder="Ej.: se anotó mal el 2.º y el 3.º de la mesa 2, ronda 1" maxlength="160"></textarea>
      <p class="err" id="adj-err" role="alert"></p>
    </form>
    <div class="ft">
      <button class="btn secondary" data-act="close-sheet">Cancelar</button>
      <button class="btn primary" data-step="save">Registrar ajuste</button>
    </div>`, (el) => {
    const read = () => {
      playerId = el.querySelector('#adj-player').value;
      delta = Number.parseInt(el.querySelector('#adj-delta').value.replace('−', '-'), 10) || 0;
      reason = el.querySelector('#adj-reason').value;
    };
    const preview = () => {
      read();
      const c = pointsOf(playerId);
      el.querySelector('#adj-preview').innerHTML = `${esc(name(playerId))}: <b>${c}</b> → <b>${c + delta}</b> pts`;
    };
    preview();
    el.oninput = preview;
    el.onchange = preview;
    el.onclick = async (ev) => {
      if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
      const step = ev.target.closest('[data-step]')?.dataset.step;
      if (step === 'minus' || step === 'plus') {
        read();
        delta += step === 'plus' ? 1 : -1;
        el.querySelector('#adj-delta').value = delta;
        preview();
      } else if (step === 'save') {
        read();
        try {
          const entry = adjust(st, playerId, delta, reason);
          closeSheet();
          await commit(entry, `Ajuste registrado: ${name(playerId)} ${signed(delta)}.`);
        } catch (err) {
          el.querySelector('#adj-err').textContent = err.message;
        }
      }
    };
  });
}

function extendSheet() {
  const l = st.activeLeague;
  openSheet(`
    ${sheetHead(`Ampliar ${leagueName(l)}`)}
    <div class="body">
      <p>Hoy la liga tiene ${plural(l.dates, 'fecha', 'fechas')}. El cambio queda en el historial y no se puede recortar después.</p>
      <label class="label" for="ext-dates">Fechas en total</label>
      ${stepper('ext-dates', l.dates + 1, 'fecha')}
      <p class="err" id="ext-err" role="alert"></p>
    </div>
    <div class="ft">
      <button class="btn secondary" data-act="close-sheet">Cancelar</button>
      <button class="btn primary" data-step="save">Ampliar</button>
    </div>`, (el) => {
    el.onclick = async (ev) => {
      if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
      if (stepClick(ev, l.dates + 1)) return;
      if (ev.target.closest('[data-step="save"]')) {
        try {
          const v = Number(el.querySelector('#ext-dates').value.trim());
          const entry = extendLeague(st, l.id, v);
          closeSheet();
          await commit(entry, `${leagueName(l)} ahora tiene ${plural(v, 'fecha', 'fechas')}.`);
        } catch (err) {
          el.querySelector('#ext-err').textContent = err.message;
        }
      }
    };
  });
}

function stepClick(ev, min = 1) {
  const btn = ev.target.closest('[data-step-for]');
  if (!btn) return false;
  const input = document.getElementById(btn.dataset.stepFor);
  const v = (Number.parseInt(input.value, 10) || 0) + Number(btn.dataset.dir);
  input.value = Math.min(99, Math.max(min, v));
  if (btn.dataset.stepFor === 'league-dates') app.setupDates = Number(input.value);
  return true;
}

// ——— Elegir asistentes ———
function handlePick(ev) {
  const box = ev.target.closest('[data-pick]');
  if (!box) return false;
  if (box.checked) app.picked.add(box.dataset.pick);
  else app.picked.delete(box.dataset.pick);
  return true;
}

function handlePickTools(ev) {
  const act = ev.target.closest('[data-act]')?.dataset.act;
  if (act === 'pick-all') { st.players.forEach((p) => app.picked.add(p.id)); return true; }
  if (act === 'pick-none') { app.picked.clear(); return true; }
  return false;
}

function syncPlan(root, inSheet = false) {
  const plan = tablePlan(app.picked.size);
  const box = root.querySelector('#plan');
  if (box) { box.className = `plan ${plan.ok ? '' : 'bad'}`; box.innerHTML = `<strong>${esc(plan.text)}</strong>`; }
  const btn = inSheet ? root.querySelector('[data-step="seat"]') : $('#dock [data-act="open-date"]');
  if (btn) btn.disabled = !plan.ok;
}

// ——— Exportar y copias ———
async function exportImage() {
  const target = tablaTarget();
  if (!target) return;
  const list = tableFor(target.scope);
  let title;
  let subtitle;
  if (target.kind === 'liga') {
    const l = target.league;
    title = l.status === 'finished' ? `Tabla final · ${leagueName(l)}`
      : l.status === 'cancelled' ? `${leagueName(l)} · cancelada`
        : (scopeLabel(target.lastDate) ?? `Tabla · ${leagueName(l)}`);
    subtitle = `${leagueName(l)} · ${leagueDatesText(l)}`;
  } else {
    title = scopeLabel(target.date);
    subtitle = 'Día casual';
  }
  const when = target.lastDate ? new Date(target.lastDate.at) : new Date();
  const canvas = await renderStandingsImage({
    title,
    subtitle: `${subtitle} · ${fmtShort.format(when)}`,
    rows: list,
    moves: movesFor(target.scope),
    demo: app.demo,
  });
  const slug = title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const how = await shareCanvas(canvas, `liga-commander-${slug}.png`);
  if (how === 'downloaded') toast('Imagen descargada.');
}

function downloadBackup() {
  const blob = new Blob([JSON.stringify({ app: 'liga-commander', version: 2, log: app.store.log }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `liga-commander-copia-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Copia descargada.');
}

async function restoreBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    await app.store.restore(data);
    refresh();
    render();
    toast('Copia restaurada.');
  } catch (err) {
    toast(err instanceof SyntaxError ? 'El archivo no es una copia válida.' : err.message, true);
  }
}

// ——— Eventos globales ———
document.addEventListener('click', async (ev) => {
  if (ev.target.closest('#sheet')) return;
  const ctxBtn = ev.target.closest('[data-ctx]');
  if (ctxBtn) { if (ctxBtn.dataset.ctx !== app.ctx) setCtx(ctxBtn.dataset.ctx); return; }
  const goEl = ev.target.closest('[data-go]');
  if (goEl) { ev.preventDefault(); go(goEl.dataset.go); return; }
  if (stepClick(ev)) return;
  if (handlePickTools(ev)) { render(); return; }
  const actEl = ev.target.closest('[data-act]');
  const act = actEl?.dataset.act;
  if (!act) return;
  const d = st.open[app.ctx];
  if (act === 'result' && d) resultSheet(d, Number(actEl.dataset.table));
  else if (act === 'next-round' && d) roundSheet(d);
  else if (act === 'close-date' && d) closeDateSheet(d);
  else if (act === 'leave' && d) leaveSheet(d);
  else if (act === 'adjust') adjustSheet();
  else if (act === 'cancel-league') cancelLeagueSheet();
  else if (act === 'extend-league') extendSheet();
  else if (act === 'export') exportImage().catch(() => toast('No se pudo crear la imagen.', true));
  else if (act === 'backup') downloadBackup();
  else if (act === 'create-league') {
    const v = Number(String($('#league-dates').value).trim());
    const entry = attempt(() => createLeague(st, v));
    if (entry) { app.tablaLeague = null; await commit(entry, `Liga de ${plural(v, 'fecha', 'fechas')} creada.`); }
  } else if (act === 'open-date') {
    const entries = attempt(() => openDate(st, [...app.picked], Math.random, app.ctx));
    if (entries) { app.pickedFor = null; await commit(entries, 'Ronda 1 lista.'); }
  }
});

document.addEventListener('change', (ev) => {
  if (ev.target.closest('#sheet')) return;
  if (ev.target.matches('[data-act="restore"]') && ev.target.files[0]) { restoreBackup(ev.target.files[0]); return; }
  if (ev.target.matches('[data-act="pick-league"]')) { app.tablaLeague = ev.target.value; render(); return; }
  if (ev.target.matches('[data-act="pick-casual"]')) { app.tablaCasual = ev.target.value; render(); return; }
  if (handlePick(ev)) syncPlan(document);
});

document.addEventListener('submit', async (ev) => {
  const form = ev.target.closest('[data-form="add-player"]');
  if (!form) return;
  ev.preventDefault();
  const input = form.querySelector('input');
  const entry = attempt(() => addPlayer(st, input.value));
  if (!entry) return;
  await commit(entry, `${entry.name} se registra.`);
  $('#new-player')?.focus();
});

sheet().addEventListener('click', (ev) => { if (ev.target === sheet()) closeSheet(); });
window.addEventListener('hashchange', () => go(location.hash.slice(1)));
desktop.addEventListener('change', render);

// ——— Arranque ———
async function boot() {
  const params = new URLSearchParams(location.search);
  if (params.has('demo')) {
    const { demoLog } = await import('./demo.js');
    app.store = createMemoryStore(demoLog());
    app.demo = true;
    const bar = $('#demo-bar');
    bar.hidden = false;
    bar.innerHTML = `<span>Datos de ejemplo · nada se guarda</span><a href="${location.pathname}">Salir</a>`;
  } else {
    try {
      app.store = await createStore();
    } catch {
      app.store = createMemoryStore();
      toast('Este navegador no permite guardar datos: lo que hagas se perderá al cerrar.', true);
    }
  }
  refresh();
  app.view = VIEWS.some(([v]) => v === location.hash.slice(1)) ? location.hash.slice(1) : 'ronda';
  render();
}

boot();
