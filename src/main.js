import {
  replay, standings, movement, tableSizes, POINTS,
  createLeague, extendLeague, cancelLeague, deleteLeague, setIdFactory, finishOrder, prunable,
  addPlayer, renamePlayer, removePlayer, hasPlayed, openDate, recordResult, nextRound, closeDate, adjust,
  teamPlan, teamsOf, recordTeamResult, reseatRound, TEAM_POINTS, isFfaTable, MIN_TEAMS,
} from './league.js';
import { firebaseConfig, SPACE_ID } from './firebase-config.js';
import { createStore, createMemoryStore } from './store.js';
import { renderStandingsImage, shareCanvas, loadCommanderArt, suggestCards } from './export.js';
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
  ctx: ['casual', '2v2'].includes(localStorage.getItem('liga-ctx')) ? localStorage.getItem('liga-ctx') : 'liga', // menú superior
  tabla2v2: null,           // liga 2vs2 visible en Tabla (null = la actual)
  picked: new Set(),        // asistentes elegidos para abrir un día o armar ronda
  pickedFor: null,          // clave de qué se está eligiendo
  tablaLeague: null,        // liga visible en Tabla (null = la actual)
  tablaCasual: null,        // día casual visible en Tabla (null = el último)
  setupDates: 8,
  cloud: null,              // controlador de Firebase (si hay configuración)
  account: null,            // estado de la sesión en la nube
};

let st;
let rows;     // tabla de la liga actual
let moves;    // movimientos en la liga actual

function refresh() {
  st = replay(app.store.log);
  rows = standings(st);
  moves = movement(app.store.log);
}

/** En la nube, solo los organizadores con sesión registran. */
const canEdit = () => !app.cloud || (app.account?.status === 'ready' && app.account.role !== 'viewer');

/** Jugadores vigentes (sin los eliminados). */
const roster = () => st.players.filter((p) => !p.removed);

const fem = (d) => (d.kind === 'casual' ? 'o' : 'a');
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const is2v2 = () => app.ctx === '2v2';

/** Liga activa del menú actual (la normal o la 2vs2). */
const ctxLeague = () => (is2v2() ? st.active2v2 : st.activeLeague);
const leaguesOf = (format) => st.leagues.filter((l) => l.format === format);

function tableFor(scope) {
  return scope === st.league.id ? rows : standings(st, scope);
}

function movesFor(scope) {
  return scope === st.league.id ? moves : movement(app.store.log, scope);
}

function dateTitle(d) {
  if (d.kind === 'casual') return 'Día casual';
  const l = st.leagueById.get(d.leagueId);
  return `Fecha ${d.leagueN}${l?.dates ? ` de ${l.dates}` : ''}`;
}

function leagueName(l) {
  return l.name || (l.format === '2v2' ? `Liga 2vs2 ${l.n}` : `Liga ${l.n}`);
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
  const types = [].concat(entries).map((e) => e.type);
  if (types.includes('league-delete') || types.includes('date-open') || types.includes('player-remove')) tidy();
}

/** Elimina del almacenamiento lo que ya no aporta (ligas borradas, casual reemplazado). */
let tidying = false;
async function tidy() {
  if (tidying || !canEdit() || !app.store.prune) return;
  const seqs = prunable(app.store.log);
  if (!seqs.size) return;
  tidying = true;
  try {
    await app.store.prune(seqs);
    refresh();
    render();
  } catch {
    // Sin conexión o sin permiso: queda oculto y se intenta otra vez después.
  } finally {
    tidying = false;
  }
}

function attempt(fn) {
  try {
    return fn();
  } catch (err) {
    toast(err.message, true);
    return null;
  }
}
attempt.quiet = (fn) => { try { return fn(); } catch { return null; } };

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
  app.keepNameFocus = false;
  app.justAdded = null;
  app.nameError = '';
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
      <button type="button" role="radio" aria-checked="${app.ctx === '2v2'}" data-ctx="2v2">2vs2${live('2v2')}</button>
    </div>`;
}

function accountBtn() {
  const a = app.account;
  if (!app.cloud || a?.status !== 'ready') return '';
  if (a.role === 'viewer') return `<button type="button" class="btn secondary login" data-act="login">Entrar</button>`;
  return `<button type="button" class="acct" data-act="account" aria-label="Cuenta de ${esc(a.nick)}">${esc(a.nick.charAt(0).toUpperCase())}</button>`;
}

function header(title, sub, { bare = false } = {}) {
  const tabs = $('#tabs');
  $('#dock').after(tabs); // sacar la navegación antes de reescribir la cabecera
  const titles = `<h1>${esc(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}`;
  const sw = bare ? '' : ctxSwitch();
  if (desktop.matches) {
    $('#top').innerHTML = `<div class="bar"><span class="brand">${brandMark()}Liga Commander</span>${sw}${accountBtn()}</div><div class="titles">${titles}</div>`;
    if (!bare) $('#top .bar').insertBefore(tabs, $('#top .bar .acct'));
  } else {
    $('#top').innerHTML = `${sw || accountBtn() ? `<div class="topline">${sw}${accountBtn()}</div>` : ''}${titles}`;
  }
  document.body.classList.toggle('gated', bare);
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
  if (app.gate) return viewGate(main);
  if (app.view === 'ronda') viewRonda(main);
  else if (app.view === 'tabla') viewTabla(main);
  else if (app.view === 'jugadores') viewJugadores(main);
  else viewHistorial(main);

  // Al agregar jugadores, el cursor se queda en el nombre (también cuando la
  // nube vuelve a dibujar la vista) para seguir con Enter.
  const nameInput = $('#new-player');
  if (nameInput) {
    nameInput.value = app.draftName ?? '';
    if (app.keepNameFocus) nameInput.focus({ preventScroll: true });
  }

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
          <td class="pos"><span>${r.played || r.points ? r.rank : "–"}</span></td>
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
  if (is2v2()) {
    try {
      const p = teamPlan(n);
      const parts = [plural(p.teams, 'mesa 2vs2', 'mesas 2vs2'), p.duel && 'un 1vs1', p.ffa && 'una mesa de 3 todos contra todos', p.rest && '1 en BYE'].filter(Boolean);
      return { ok: true, text: `${plural(n, 'jugador', 'jugadores')} · ${parts.join(' · ')}` };
    } catch {
      return { ok: false, text: `Con ${n} no alcanza: en 2vs2 se necesitan al menos ${MIN_TEAMS}.` };
    }
  }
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
  if (!canEdit()) {
    const title = { liga: st.activeLeague ? leagueName(st.activeLeague) : 'Liga Commander', casual: 'Día casual', '2v2': st.active2v2 ? leagueName(st.active2v2) : '2vs2' }[app.ctx];
    const what = { liga: 'fecha de liga', casual: 'día casual', '2v2': 'fecha 2vs2' }[app.ctx];
    header(title, '');
    main.innerHTML = `<section class="empty"><h2>No hay ${what} en juego</h2><p>Mira la tabla para ver cómo va.</p><div class="row"><button class="btn secondary" data-go="tabla">${icon.tabla()}Ver tabla</button></div></section>`;
    dock('');
    return;
  }
  if (app.ctx === 'liga') return leagueHome(main);
  if (is2v2()) return teamsHome(main);
  return casualHome(main);
}

function teamsHome(main) {
  const l = st.active2v2;
  if (!l) return newLeagueScreen(main, leaguesOf('2v2').at(-1));
  if (!roster().length) return noPlayers(main, `${leagueName(l)} · ${plural(l.dates ?? 0, 'fecha', 'fechas')}`, '');
  const next = l.dateIds.length + 1;
  header(`Fecha ${next}${l.dates ? ` de ${l.dates}` : ''} · 2vs2`, 'Ronda 1 al azar · parejas al azar en cada mesa');
  const list = tableFor(l.id);
  main.innerHTML = `
    <h2 class="sec-title">¿Quién juega?</h2>
    ${pickList({ all: roster().sort((a, b) => a.name.localeCompare(b.name, 'es')).map((p) => p.id), default: [] }, `open-2v2-${l.id}-${next}`, list)}
    ${planBox()}`;
  dock(`<button class="btn primary" data-act="open-date" ${tablePlan(app.picked.size).ok ? '' : 'disabled'}>Empezar fecha ${next}</button>`);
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

function restoreRow() {
  if (st.entries.length || app.demo) return '';
  const local = app.localCount ? `<button class="btn secondary" data-act="upload-local">${icon.share()}Subir ${plural(app.localCount, 'registro', 'registros')} de este equipo</button>` : '';
  return `<div class="row" style="margin-top:18px">${local}<label class="btn secondary">Restaurar copia<input type="file" accept="application/json,.json" data-act="restore" class="vh" /></label></div>`;
}

function newLeagueScreen(main, last) {
  const champ = last?.status === 'finished' ? standings(st, last.id).filter((r) => r.rank === 1 && r.played > 0) : [];
  const format = is2v2() ? '2v2' : 'ffa';
  const tag = format === '2v2' ? ' 2vs2' : '';
  header(last ? `Nueva liga${tag}` : `Crea la liga${tag}`, format === '2v2' ? 'Parejas al azar en cada ronda · puntos individuales' : '');
  main.innerHTML = `
    ${last ? `
    <section class="ended ${last.status}">
      <p class="t">${leagueName(last)} ${leagueStatusText(last)}</p>
      ${last.status === 'finished' && champ.length ? `<p>${champ.length > 1 ? 'Campeones' : 'Campeón'}: <strong>${champ.map((r) => esc(r.name)).join(' · ')}</strong></p>` : ''}
      <div class="row" style="margin-top:12px"><button class="btn secondary" data-act="delete-league" data-league="${last.id}">${icon.close()}Borrar esta liga</button></div>
    </section>` : ''}
    <section class="empty">
      <h2>Nombre de la liga</h2>
      <p>Aparece en la tabla y en la imagen. Si lo dejas vacío, se llama Liga${tag} ${leaguesOf(format).length + 1}.</p>
      ${format === '2v2' ? `<p>Cada jugador de la pareja ganadora suma ${TEAM_POINTS.win}; cada uno de la perdedora, ${TEAM_POINTS.lose}; un empate da ${TEAM_POINTS.draw} a todos. Si sobran 2, juegan un 1vs1; si sobran 3, una mesa todos contra todos (${POINTS.slice(0, 3).join(', ')}); si sobra 1, queda en BYE (rota) y suma ${TEAM_POINTS.bye} como partida ganada.</p>` : ''}
      <div style="max-width:420px"><input id="league-name" class="field wide" maxlength="40" autocomplete="off" placeholder="Ej. Liga Commander 2da edición" value="${esc(app.setupName ?? '')}"></div>
      <h2 style="margin-top:28px">¿Cuántas fechas se juegan?</h2>
      <p>Se puede ampliar después, no recortar.</p>
      <div style="max-width:280px">${stepper('league-dates', app.setupDates, 'fecha')}</div>
      ${restoreRow()}
    </section>`;
  dock(`<button class="btn primary" data-act="create-league">Crear liga</button>`);
}

function leagueHome(main) {
  const l = st.activeLeague;
  if (!l) return newLeagueScreen(main, st.leagues.at(-1));
  if (!roster().length) return noPlayers(main, `${leagueName(l)} · ${plural(l.dates ?? 0, 'fecha', 'fechas')}`, '');
  const next = l.dateIds.length + 1;
  const byTable = next > 1;
  header(`Fecha ${next}${l.dates ? ` de ${l.dates}` : ''}`, byTable ? 'Ronda 1 por la tabla de la liga' : 'Ronda 1 al azar');
  main.innerHTML = `
    <h2 class="sec-title">¿Quién juega?</h2>
    ${pickList({ all: roster().sort((a, b) => a.name.localeCompare(b.name, 'es')).map((p) => p.id), default: [] }, `open-liga-${l.id}-${next}`)}
    ${planBox()}`;
  dock(`<button class="btn primary" data-act="open-date" ${tablePlan(app.picked.size).ok ? '' : 'disabled'}>Empezar fecha ${next}</button>`);
}

function casualHome(main) {
  if (!roster().length) return noPlayers(main, 'Día casual', '');
  header('Día casual', st.lastCasual ? 'Al empezar, la tabla del día anterior se reemplaza' : 'Tabla propia del día; no suma a la liga');
  main.innerHTML = `
    <h2 class="sec-title">¿Quién juega?</h2>
    ${pickList({ all: roster().sort((a, b) => a.name.localeCompare(b.name, 'es')).map((p) => p.id), default: [] }, 'open-casual')}
    ${planBox()}`;
  dock(`<button class="btn primary" data-act="open-date" ${tablePlan(app.picked.size).ok ? '' : 'disabled'}>Empezar día casual</button>`);
}

function teamFixture(t, arrival, nextPending) {
  const teams = teamsOf(t.seats);
  const kind = t.seats.length === 2 ? '1vs1' : '2vs2';
  const side = (team, k) => {
    const won = t.result && t.result.winner === k;
    const tag = !t.result ? '' : t.result.winner === null ? 'Empate' : won ? 'Gana' : '';
    return `
      <div class="team${won ? ' won' : ''}">
        <span class="n">${k === 0 ? 'A' : 'B'}</span>
        <span class="who">${team.map((id) => esc(name(id))).join(' · ')}${tag ? ` <small>${tag}</small>` : ''}</span>
        <span class="pts">${t.result ? `+${t.result.points[team[0]]}` : ''}</span>
      </div>`;
  };
  const head = t.result
    ? `<div class="hd">Mesa ${t.n} · ${kind}<span class="state sealed">${icon.lock()}Terminó ${arrival.get(t.n)}.ª</span></div>`
    : `<div class="hd">Mesa ${t.n} · ${kind}<span class="state live">En juego</span></div>`;
  return `
    <article class="fixture teams" data-state="${t.result ? 'sealed' : 'live'}" aria-label="Mesa ${t.n}, ${kind}, ${t.result ? `terminó ${arrival.get(t.n)}.ª` : 'en juego'}">
      ${head}
      ${side(teams[0], 0)}
      <div class="vs" aria-hidden="true">vs</div>
      ${side(teams[1], 1)}
      ${!t.result && canEdit() ? `<div class="ft"><button class="btn quiet${t === nextPending ? ' next' : ''} block" data-act="result" data-table="${t.n}">Registrar resultado</button></div>` : ''}
    </article>`;
}

function roundView(main, d) {
  const scope = d.kind === 'casual' ? d.id : d.leagueId;
  const list = tableFor(scope);
  const round = d.rounds[d.rounds.length - 1];
  const done = round.tables.filter((t) => t.result).length;
  const pending = round.tables.filter((t) => !t.result);
  header(d.kind === '2v2' ? `${dateTitle(d)} · 2vs2` : dateTitle(d), `Ronda ${round.n} · ${done} de ${round.tables.length} mesas registradas`);

  const nextPending = pending[0];
  const arrival = new Map(finishOrder(round).map((t, k) => [t.n, k + 1]));
  const fixtures = round.tables.map((t) => {
    if (d.kind === '2v2' && !isFfaTable(t.seats)) return teamFixture(t, arrival, nextPending);
    if (t.result) {
      return `
      <article class="fixture" data-state="sealed" aria-label="Mesa ${t.n}, terminó ${arrival.get(t.n)}.ª">
        <div class="hd">Mesa ${t.n}${d.kind === '2v2' ? ' · todos contra todos' : ''}<span class="state sealed">${icon.lock()}Terminó ${arrival.get(t.n)}.ª</span></div>
        ${t.result.order.map((id, i) => `
          <div class="seat"><span class="n">${i + 1}</span><span class="who">${esc(name(id))}</span><span class="pts">+${t.result.points[id]}</span></div>`).join('')}
      </article>`;
    }
    return `
      <article class="fixture" data-state="live" aria-label="Mesa ${t.n}, en juego">
        <div class="hd">Mesa ${t.n}${d.kind === '2v2' ? ' · todos contra todos' : ''}<span class="state live">En juego</span></div>
        ${t.seats.map((id, i) => `
          <div class="seat"><span class="n">${i + 1}</span><span class="who">${esc(name(id))}</span><span class="pts">${pointsOf(id, list)}<small>pts</small></span></div>`).join('')}
        ${canEdit() ? `<div class="ft"><button class="btn quiet${t === nextPending ? ' next' : ''} block" data-act="result" data-table="${t.n}">Registrar resultado</button></div>` : ''}
      </article>`;
  }).join('');

  const roundDone = pending.length === 0;
  main.innerHTML = `
    <div class="split">
      <section>
        <h2 class="sec-title">Mesas</h2>
        <div class="fixtures">${fixtures}</div>
        ${round.rest?.length ? `<p class="hint rest">${round.byePoints ? 'BYE' : 'Descansa'} esta ronda: <strong>${round.rest.map((id) => esc(name(id))).join(' · ')}</strong> (${round.byePoints ? `+${round.byePoints}` : '0 puntos'})</p>` : ''}
        ${round.n > 1 ? prevRoundView(d.rounds[round.n - 2]) : ''}
        ${canEdit() ? `<div class="tools leave">${d.kind === '2v2' && done === 0 ? `<button class="btn quiet" data-act="reseat">${icon.ronda()}Rearmar ronda ${round.n}</button>` : ''}<button class="btn quiet" data-act="leave">${icon.exit()}Pausar o cerrar</button></div>` : ''}
      </section>
      <section>
        <h2 class="sec-title">Tabla</h2>
        ${standingsTable(list, { compact: true, moves: movesFor(scope) })}
      </section>
    </div>`;

  if (!canEdit()) {
    dock('');
  } else if (roundDone) {
    dock(`<button class="btn primary" data-act="next-round">Armar ronda ${round.n + 1}</button>
          <button class="btn secondary" data-act="close-date">${d.kind === 'casual' ? 'Cerrar día' : 'Cerrar fecha'}</button>`);
  } else {
    dock(`<button class="btn primary" data-act="result" data-table="${pending[0].n}">Registrar mesa ${pending[0].n}</button>`, { mobileOnly: true });
  }
}

/** Lista de un resultado: FFA por orden de llegada; 2vs2 por pareja (ganadora primero). */
function teamOrder(seats, result) {
  if (result.winner === undefined) {
    return `<ol class="order">${result.order.map((id, i) => `<li><b>${i + 1}</b><span>${esc(name(id))}</span><span>+${result.points[id]}</span></li>`).join('')}</ol>`;
  }
  const teams = teamsOf(seats);
  const sides = result.winner === 1 ? [teams[1], teams[0]] : teams;
  const mark = (k) => (result.winner === null ? '=' : k === 0 ? 'G' : 'P');
  return `<ol class="order">${sides.map((team, k) => `<li><b>${mark(k)}</b><span>${team.map((id) => esc(name(id))).join(' · ')}</span><span>+${result.points[team[0]]}</span></li>`).join('')}</ol>`;
}

/** Resultados de la ronda anterior, en el orden en que terminaron las mesas. */
function prevRoundView(r) {
  const tables = finishOrder(r);
  if (!tables.length) return '';
  return `
    <details class="prev-round">
      <summary>Resultados de la ronda ${r.n}</summary>
      <ol class="prev-list">
        ${tables.map((t, k) => `
          <li>
            <p class="t">Mesa ${t.n} · terminó ${k + 1}.ª</p>
            ${teamOrder(t.seats, t.result)}
          </li>`).join('')}
      </ol>
    </details>`;
}

// ——— Vista: Tabla ———
function scopeLabel(d) {
  if (!d) return null;
  const title = dateTitle(d);
  if (d.closed) return `Tras ${d.kind === 'casual' ? 'el' : 'la'} ${lower(title)}`;
  const round = d.rounds[d.rounds.length - 1];
  const recorded = round.tables.filter((t) => t.result).length;
  if (recorded === round.tables.length) return `${title} · tras la ronda ${round.n}`;
  if (recorded === 0 && round.n > 1) return `${title} · tras la ronda ${round.n - 1}`;
  return `${title} · ronda ${round.n} en juego`;
}

function tablaTarget() {
  if (app.ctx === 'liga' || is2v2()) {
    const l = is2v2()
      ? st.leagueById.get(app.tabla2v2) ?? st.active2v2 ?? leaguesOf('2v2').at(-1) ?? null
      : st.leagueById.get(app.tablaLeague) ?? st.leagueById.get(st.league.id) ?? null;
    if (!l) return null;
    const lastDate = l.dateIds.length ? st.dateById.get(l.dateIds.at(-1)) : null;
    return { kind: app.ctx, scope: l.id, league: l, lastDate };
  }
  const d = st.lastCasual;
  return d ? { kind: 'casual', scope: d.id, date: d, lastDate: d } : null;
}

function viewTabla(main) {
  const target = tablaTarget();
  const list = target ? tableFor(target.scope) : [];
  if (!target || (!list.length && target.kind === 'casual')) {
    header({ liga: 'Tabla de la liga', casual: 'Tabla del día casual', '2v2': 'Tabla 2vs2' }[app.ctx], '');
    main.innerHTML = `<section class="empty"><h2>Sin tabla todavía</h2><p>${{ liga: 'Crea la liga y juega la primera fecha.', casual: 'Empieza un día casual desde Ronda.', '2v2': 'Crea la liga 2vs2 y juega la primera fecha.' }[app.ctx]}</p></section>`;
    dock('');
    return;
  }
  let picker = '';
  let banner = '';
  let panel = '';
  if (target.kind !== 'casual') {
    const l = target.league;
    const same = leaguesOf(l.format);
    header(`Tabla · ${leagueName(l)}`, l.status === 'active' ? leagueDatesText(l) : `Liga ${leagueStatusText(l)} · ${leagueDatesText(l)}`);
    if (same.length > 1) {
      picker = `<div style="padding:16px 16px 0"><label class="vh" for="pick-league">Liga</label><select id="pick-league" class="field" data-act="pick-league" style="width:100%">
          ${[...same].reverse().map((x) => `<option value="${x.id}" ${x.id === l.id ? 'selected' : ''}>${leagueName(x)} · ${leagueStatusText(x)}</option>`).join('')}
        </select></div>`;
    }
    const leaders = list.filter((r) => r.rank === 1 && r.played > 0);
    if (l.status === 'finished' && leaders.length) {
      banner = `<div class="champ">${icon.trophy()}<p class="n">${leaders.length > 1 ? 'Campeones' : 'Campeón'}: ${leaders.map((r) => esc(r.name)).join(' · ')}</p></div>`;
    } else if (l.status === 'cancelled') {
      banner = `<section class="ended cancelled"><p class="t">Liga cancelada</p><p>${esc(l.cancelReason)}</p></section>`;
    }
    if (l.status !== 'active' && canEdit()) {
      panel = `<div class="row league-tools"><button class="btn secondary" data-act="delete-league" data-league="${l.id}">${icon.close()}Borrar liga</button></div>`;
    }
    if (l.status === 'active' && canEdit()) {
      panel = `
      <div class="row league-tools">
        <button class="btn secondary" data-act="extend-league">${icon.plus()}Ampliar fechas</button>
        <button class="btn secondary" data-act="cancel-league">Cancelar liga</button>
      </div>`;
    }
  } else {
    header('Tabla · Día casual', `${fmtShort.format(new Date(target.date.at))}${target.date.closed ? '' : ' · en juego'}`);
  }
  main.innerHTML = `
    <div class="narrow">
      ${picker}
      ${banner}
      ${list.length ? standingsTable(list, { moves: movesFor(target.scope) }) : '<section class="empty"><h2>Sin resultados todavía</h2><p>La tabla aparece al jugar la primera fecha.</p></section>'}
      ${panel}
    </div>`;
  dock(list.length ? `<button class="btn gold" data-act="export">${icon.share()}Exportar imagen</button>` : '');
}

// ——— Vista: Jugadores ———
function viewJugadores(main) {
  header('Jugadores', plural(roster().length, 'registrado', 'registrados'));
  main.innerHTML = `
    <div class="narrow">
      ${canEdit() ? `<form class="add" data-form="add-player" autocomplete="off">
        <label for="new-player" class="vh">Nombre del jugador</label>
        <input id="new-player" class="field" name="name" placeholder="Nombre del jugador" maxlength="60" enterkeyhint="done" required />
        <button class="btn primary" type="submit">${icon.plus()}Agregar</button>
      </form>
      <p class="err add-err" role="alert">${esc(app.nameError ?? '')}</p>` : ''}
      ${roster().length ? `
      <div class="panel"><ul class="roster">
        ${roster().sort((a, b) => a.name.localeCompare(b.name, 'es')).map((p) => {
          return `<li${p.id === app.justAdded && Date.now() - app.justAddedAt < 600 ? ' class="fresh"' : ''}><span>${esc(p.name)}</span>${canEdit() ? `<button type="button" class="btn quiet edit-player" data-act="edit-player" data-player="${p.id}" aria-label="Editar a ${esc(p.name)}">${icon.edit()}</button>` : ''}</li>`;
        }).join('')}
      </ul></div>
` : '<p class="hint">Agrega a cada jugador una vez; cada día eliges quién juega.</p>'}
    </div>`;
  dock('');
}

// ——— Vista: Historial ———
function seatedHow(e) {
  const d = st.dateById.get(e.dateId);
  // Antes, desde la ronda 3 se armaba por la ronda anterior; ahora todas llevan `random`.
  if (d.kind === '2v2') return e.round > 2 && !e.random ? 'armada por la ronda anterior' : 'sorteada';
  if (e.round > 1) return d.kind === 'liga' ? 'armada por la tabla de la liga' : 'armada por la tabla del día';
  return d.kind === 'liga' && d.leagueN > 1 ? 'armada por la tabla de la liga' : 'sorteada';
}

function viewHistorial(main) {
  const casualId = st.lastCasual?.id;
  const inCtx = (e) => {
    if (!st.applied.has(e.seq)) return false;
    if (app.ctx !== 'casual') {
      const l = st.leagueById.get(st.entryLeague.get(e.seq));
      return Boolean(l) && l.format === (is2v2() ? '2v2' : 'ffa');
    }
    return casualId != null && e.dateId === casualId;
  };
  const entries = st.entries.filter(inCtx);
  header(`Historial · ${{ liga: 'Liga', casual: 'Día casual', '2v2': '2vs2' }[app.ctx]}`, 'Los resultados no se editan');
  const groups = [];
  let current = { title: 'Liga', items: [] };
  groups.push(current);
  for (const e of entries) {
    if (e.type === 'date-open') {
      current = { title: `${dateTitle(st.dateById.get(e.dateId))} · ${fmtDay.format(new Date(e.at))}`, items: [] };
      groups.push(current);
    }
    current.items.push(e);
  }

  const item = (e) => {
    const when = `<p class="when">${esc(fmtTime.format(new Date(e.at)))}${e.by && app.cloud ? ` · ${esc(e.by.split('@')[0])}` : ''}</p>`;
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
      case 'round-reseat':
        return `<li class="item">${icon.ronda()}<div><p class="t">Ronda ${e.round} rearmada (sorteo nuevo) · ${plural(e.tables.length, 'mesa', 'mesas')}${e.rest?.length ? ` · BYE +${e.byePoints}: ${e.rest.map((id) => esc(name(id))).join(', ')}` : ''}</p>${when}</div></li>`;
      case 'round-seat':
        return `<li class="item">${icon.ronda()}<div><p class="t">Ronda ${e.round} ${seatedHow(e)} · ${plural(e.tables.length, 'mesa', 'mesas')}${e.rest?.length ? ` · ${e.byePoints ? `BYE +${e.byePoints}:` : 'descansa'} ${e.rest.map((id) => esc(name(id))).join(', ')}` : ''}</p>${when}</div></li>`;
      case 'result': {
        const seats = d?.rounds[e.round - 1]?.tables[e.table - 1]?.seats ?? [];
        return `<li class="item result">${icon.lock()}<div><p class="t">Mesa ${e.table} · Ronda ${e.round}${e.winner === null ? ' · empate' : ''}</p>
          ${teamOrder(seats, e)}${when}</div></li>`;
      }
      case 'adjust':
        return `<li class="item adjust">${icon.scale()}<div><p class="t">Ajuste a ${esc(name(e.playerId))}${e.delta ? ` <span class="delta ${e.delta > 0 ? 'pos' : 'neg'}">${signed(e.delta)} pts</span>` : ''}${e.wins ? ` <span class="delta ${e.wins > 0 ? 'pos' : 'neg'}">${signed(e.wins)} ${Math.abs(e.wins) === 1 ? 'ganada' : 'ganadas'}</span>` : ''}</p><p>${esc(e.reason)}</p>${when}</div></li>`;
      case 'date-close':
        return `<li class="item">${icon.check()}<div><p class="t">${esc(dateTitle(d))} cerrad${fem(d)}${e.discarded?.length ? ` antes de tiempo · ${e.discarded.length === 1 ? `mesa ${e.discarded[0]} descartada` : `mesas ${e.discarded.join(', ')} descartadas`}` : ''}</p>${when}</div></li>`;
      default:
        return '';
    }
  };

  main.innerHTML = `
    <div class="narrow">
      ${app.ctx !== 'casual' && ctxLeague() && roster().length && canEdit() ? `<div class="tools" style="padding-top:16px"><button class="btn quiet" data-act="adjust">${icon.scale()}Ajustar puntos y victorias</button></div>` : ''}
      ${entries.length ? `
        <ul class="log">
          ${[...groups].reverse().filter((g) => g.items.length).map((g) => `
            <li class="log-date">${esc(g.title)}</li>
            ${[...g.items].reverse().map(item).join('')}`).join('')}
        </ul>` : '<section class="empty"><h2>Sin registros todavía</h2><p>Cada jugador, ronda, resultado y ajuste queda aquí, en orden, y no se puede editar.</p></section>'}
      <section class="backup">
        <h2>Copia de seguridad</h2>
        <p>${app.cloud ? 'Los datos están en la nube. La copia es un respaldo extra.' : 'Los datos viven solo en este navegador. Descarga una copia después de cada día.'}</p>
        <div class="row">
          <button class="btn secondary" data-act="backup" ${st.entries.length ? '' : 'disabled'}>${icon.download()}Descargar copia</button>
          
        </div>
      </section>
    </div>`;
  dock('');
}

// ——— Acceso (nube) ———
function viewGate(main) {
  const g = app.gate;
  if (g.status === 'no-space') {
    header('Liga nueva en la nube', '', { bare: true });
    main.innerHTML = `
      <section class="empty">
        <h2>Crea la cuenta del dueño</h2>
        <p>Quien la crea queda como dueño y luego agrega a los demás organizadores.</p>
        ${credsForm('create-space', 'Crear liga')}
      </section>`;
    dock('');
    return;
  }
  const screens = {
    loading: ['Conectando…', ''],
    error: ['No se pudo conectar', `${esc(g.message ?? '')}<div class="row" style="margin-top:18px"><button class="btn secondary" data-act="reload">Reintentar</button></div>`],
  };
  const [title, body] = screens[g.status] ?? screens.loading;
  header(title, '', { bare: true });
  main.innerHTML = body ? `<section class="empty"><p>${body}</p></section>` : '';
  dock('');
}

function credsForm(form, label) {
  return `
    <form class="creds" data-form="${form}" autocomplete="on" novalidate>
      <label class="label" for="${form}-nick">Nick</label>
      <input id="${form}-nick" class="field" name="nick" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required />
      <label class="label" for="${form}-pass">Contraseña</label>
      <input id="${form}-pass" class="field" name="password" type="password" autocomplete="${form === 'login' ? 'current-password' : 'new-password'}" minlength="6" required />
      <p class="err" role="alert"></p>
      <button class="btn primary block" type="submit">${label}</button>
    </form>`;
}

async function submitCreds(form, fn) {
  const err = form.querySelector('.err');
  const btn = form.querySelector('[type="submit"]');
  err.textContent = '';
  btn.disabled = true;
  try {
    await fn(form.nick.value, form.password.value);
    return true;
  } catch (e) {
    err.textContent = e.message;
    return false;
  } finally {
    btn.disabled = false;
  }
}

function loginSheet() {
  openSheet(`
    ${sheetHead('Entrar como organizador')}
    <div class="body">${credsForm('login', 'Entrar')}</div>`, (el) => {
    el.onclick = (ev) => { if (ev.target.closest('[data-act="close-sheet"]')) closeSheet(); };
    el.onsubmit = async (ev) => {
      ev.preventDefault();
      if (await submitCreds(ev.target, (n, p) => app.cloud.signIn(n, p))) { closeSheet(); toast('Sesión iniciada.'); }
    };
    el.querySelector('#login-nick').focus();
  });
}

function accountSheet() {
  const a = app.account;
  const isOwner = a.role === 'owner';
  openSheet(`
    ${sheetHead(a.nick)}
    <div class="body">
      <h3 class="label">Organizadores</h3>
      <ul class="editors">
        ${a.editors.map((n) => `<li><span>${esc(n)}${n === a.owner ? ' · dueño' : ''}</span>${isOwner && n !== a.owner ? `<button class="btn quiet" data-rm="${esc(n)}" aria-label="Quitar a ${esc(n)}">${icon.close()}</button>` : ''}</li>`).join('')}
      </ul>
      ${isOwner ? `<h3 class="label" style="margin-top:20px">Agregar organizador</h3>${credsForm('add-editor', 'Agregar')}` : ''}
    </div>
    <div class="ft">
      <button class="btn secondary" data-step="sign-out">Cerrar sesión</button>
      <button class="btn primary" data-act="close-sheet">Listo</button>
    </div>`, (el) => {
    el.onclick = async (ev) => {
      if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
      if (ev.target.closest('[data-step="sign-out"]')) { closeSheet(); await app.cloud.signOut(); toast('Sesión cerrada.'); return; }
      const rm = ev.target.closest('[data-rm]')?.dataset.rm;
      if (rm) {
        try { await app.cloud.removeEditor(rm); toast(`${rm} ya no es organizador.`); accountSheet(); } catch (err) { toast(err.message, true); }
      }
    };
    el.onsubmit = async (ev) => {
      ev.preventDefault();
      const nick = ev.target.nick.value.trim().toLowerCase();
      let existed = false;
      if (await submitCreds(ev.target, async (n, p) => { ({ existed } = await app.cloud.addEditor(n, p)); })) {
        toast(existed ? `${nick} vuelve a ser organizador con su contraseña anterior.` : `${nick} ahora es organizador.`);
        accountSheet();
      }
    };
  });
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

function teamResultSheet(d, tableN) {
  const round = d.rounds[d.rounds.length - 1];
  const t = round.tables[tableN - 1];
  const teams = teamsOf(t.seats);
  const label = (k) => teams[k].map((id) => esc(name(id))).join(' · ');
  let pick; // 0, 1, null (empate) o undefined (sin elegir)
  let confirming = false;
  const gain = (k) => (pick === undefined ? '' : `+${pick === null ? TEAM_POINTS.draw : pick === k ? TEAM_POINTS.win : TEAM_POINTS.lose}`);
  const draw = () => {
    openSheet(`
      ${sheetHead(`Mesa ${t.n} · Ronda ${round.n}`)}
      <div class="body">
        ${confirming ? `
          <ol class="order-pick" aria-label="Resultado">
            ${[0, 1].map((k) => `<li><button type="button" aria-pressed="${pick === k || pick === null}" disabled style="opacity:1;cursor:default"><span class="slot">${pick === null ? '=' : pick === k ? 'G' : 'P'}</span><span class="who">${label(k)}</span><span class="gain">${gain(k)}</span></button></li>`).join('')}
          </ol>
          <div class="seal">${icon.lock()}<p><strong>Al sellar, este resultado queda fijo en el historial.</strong> No se puede cambiar ni borrar; si hubo un error, se corrige con un ajuste de puntos.</p></div>
        ` : `
          <p>Toca la pareja que ganó, o empate. Cada jugador de la pareja ganadora suma ${TEAM_POINTS.win}; cada uno de la perdedora, ${TEAM_POINTS.lose}.</p>
          <div class="order-pick" role="radiogroup" aria-label="Resultado">
            ${[0, 1].map((k) => `<button type="button" role="radio" data-win="${k}" aria-pressed="${pick === k}" aria-checked="${pick === k}"><span class="slot">${k === 0 ? 'A' : 'B'}</span><span class="who">${label(k)}</span><span class="gain">${gain(k)}</span></button>`).join('')}
            <button type="button" role="radio" data-win="draw" aria-pressed="${pick === null}" aria-checked="${pick === null}"><span class="slot">=</span><span class="who">Empate</span><span class="gain">${pick === null ? `+${TEAM_POINTS.draw} c/u` : ''}</span></button>
          </div>`}
      </div>
      <div class="ft">
        ${confirming
          ? '<button class="btn secondary" data-step="back">Volver</button><button class="btn primary" data-step="seal">Sellar resultado</button>'
          : `<button class="btn primary" data-step="review" ${pick === undefined ? 'disabled' : ''}>Revisar</button>`}
      </div>`, (el) => {
      el.onclick = async (ev) => {
        if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
        const win = ev.target.closest('[data-win]')?.dataset.win;
        const step = ev.target.closest('[data-step]')?.dataset.step;
        if (win !== undefined) {
          pick = win === 'draw' ? null : Number(win);
          draw();
          el.querySelector(`[data-win="${win}"]`)?.focus();
        } else if (step === 'review') {
          confirming = true; draw(); el.querySelector('[data-step="seal"]')?.focus();
        } else if (step === 'back') {
          confirming = false; draw();
        } else if (step === 'seal') {
          const entry = attempt(() => recordTeamResult(st, d.id, round.n, t.n, pick));
          if (!entry) return;
          closeSheet();
          await commit(entry, pick === null ? `Mesa ${t.n} sellada. Empate.` : `Mesa ${t.n} sellada. Gana ${teams[pick].map(name).join(' y ')}.`);
        }
      };
    });
  };
  draw();
}

function resultSheet(d, tableN) {
  const round = d.rounds[d.rounds.length - 1];
  const t = round.tables[tableN - 1];
  if (d.kind === '2v2' && !isFfaTable(t.seats)) return teamResultSheet(d, tableN);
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

function seeded(seed) {
  let a = Math.floor(seed * 2 ** 31);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundSheet(d) {
  const round = d.rounds[d.rounds.length - 1];
  const prev = [...round.tables.flatMap((t) => t.seats), ...(round.rest ?? [])];
  const list = tableFor(d.kind === 'casual' ? d.id : d.leagueId);
  const inList = new Set(list.map((r) => r.id));
  const all = [...list.map((r) => r.id), ...roster().filter((p) => !inList.has(p.id)).map((p) => p.id)].filter((id) => !st.playerById.get(id).removed);
  const seed = Math.random(); // la vista previa y lo que se guarda usan el mismo sorteo de desempates
  const plan = () => attempt.quiet(() => nextRound(st, d.id, [...app.picked], seeded(seed)));
  app.pickedFor = null;
  const key = `round-${d.id}-${round.n + 1}`;
  const preview = () => {
    const e = plan();
    if (!e) return '';
    const who = (ids) => ids.map((id) => esc(name(id))).join(' · ');
    const row = (seats) => (d.kind === '2v2' && !isFfaTable(seats) ? teamsOf(seats).map(who).join(' <i>vs</i> ') : who(seats));
    return `<ol class="seat-preview" aria-label="Mesas de la ronda ${round.n + 1}">${e.tables.map((seats, k) => `<li><b>Mesa ${k + 1}</b><span>${row(seats)}</span></li>`).join('')}${e.rest?.length ? `<li><b>BYE +${TEAM_POINTS.bye}</b><span>${who(e.rest)}</span></li>` : ''}</ol>`;
  };
  const draw = () => {
    openSheet(`
      ${sheetHead(`Ronda ${round.n + 1}`)}
      <div class="body" style="padding-left:0;padding-right:0">
        <p style="padding:0 20px 12px">${{
          liga: `Por la ronda ${round.n}: primero todos los 1.º (según qué mesa terminó antes), luego los 2.º, 3.º y 4.º.`,
          casual: 'Por la tabla del día.',
          '2v2': `Ronda ${round.n + 1} al azar. Las parejas se sortean en cada mesa; si sobran 3, juegan todos contra todos; si sobra uno, queda en BYE (+${TEAM_POINTS.bye}) quien menos puntos tiene entre los que nunca lo tuvieron en la liga. Nadie repite compañero de pareja en la fecha.`,
        }[d.kind]} Desmarca a quien ya no juega.</p>
        ${pickList({ all, default: prev }, key, list)}
        ${planBox()}
        <div id="seat-preview">${preview()}</div>
      </div>
      <div class="ft">
        <button class="btn secondary" data-act="close-sheet">Cancelar</button>
        <button class="btn primary" data-step="seat" ${tablePlan(app.picked.size).ok ? '' : 'disabled'}>Sentar ronda ${round.n + 1}</button>
      </div>`, (el) => {
      el.onclick = async (ev) => {
        if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
        if (handlePickTools(ev, list)) return draw();
        if (ev.target.closest('[data-step="seat"]')) {
          const entry = attempt(() => nextRound(st, d.id, [...app.picked], seeded(seed)));
          if (!entry) return;
          closeSheet();
          await commit(entry, `Ronda ${round.n + 1} armada.`);
        }
      };
      el.onchange = (ev) => {
        if (!handlePick(ev)) return;
        syncPlan(el, true);
        el.querySelector('#seat-preview').innerHTML = preview();
      };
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
      <p>Se jugaron ${plural(round.n, 'ronda', 'rondas')}. Al cerrar no se pueden agregar más rondas; ${{ liga: 'los puntos sellados quedan en la tabla de la liga.', casual: 'la tabla del día queda guardada y no suma a la liga.', '2v2': 'los puntos sellados quedan en la tabla 2vs2.' }[d.kind]}</p>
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
    ${sheetHead(`Salir ${d.kind === 'casual' ? 'del' : 'de la'} ${lower(dateTitle(d))}${d.kind === '2v2' ? ' 2vs2' : ''}`)}
    <div class="body">
      <div class="choices">
        <button type="button" class="choice" data-step="pause">
          <strong>Pausar</strong>
          <span>${dateTitle(d)} queda abiert${fem(d)} tal cual, con sus mesas. Vuelves con el menú ${{ liga: 'Liga', casual: 'Casual', '2v2': '2vs2' }[d.kind]} y sigues donde quedó.</span>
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

function deleteLeagueSheet(l) {
  openSheet(`
    ${sheetHead(`Borrar ${leagueName(l)}`)}
    <div class="body">
      <div class="seal warn">${icon.close()}<p><strong>Esto no se puede deshacer.</strong> Se borran ${leagueName(l)}, sus ${plural(l.dateIds.length, 'fecha', 'fechas')}, resultados y ajustes. Los jugadores se conservan.</p></div>
      <label class="label" for="delete-confirm">Escribe BORRAR para confirmar</label>
      <input id="delete-confirm" class="field" style="width:100%" autocomplete="off" autocapitalize="characters" />
      <p class="err" id="delete-err" role="alert"></p>
    </div>
    <div class="ft">
      <button class="btn secondary" data-act="close-sheet">Volver</button>
      <button class="btn danger" data-step="confirm">Borrar liga</button>
    </div>`, (el) => {
    el.onclick = async (ev) => {
      if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
      if (!ev.target.closest('[data-step="confirm"]')) return;
      try {
        if (el.querySelector('#delete-confirm').value.trim().toUpperCase() !== 'BORRAR') throw new Error('Escribe BORRAR para confirmar.');
        const entry = deleteLeague(st, l.id);
        closeSheet();
        app.tablaLeague = null;
        app.tabla2v2 = null;
        await commit(entry, `${leagueName(l)} borrada.`);
      } catch (e) {
        el.querySelector('#delete-err').textContent = e.message;
      }
    };
  });
}

function cancelLeagueSheet() {
  const l = ctxLeague();
  const openD = st.open[l.format === '2v2' ? '2v2' : 'liga'];
  let mode = 'archive';
  let reason = '';
  const draw = () => {
    openSheet(`
      ${sheetHead(`Cancelar ${leagueName(l)}`)}
      <div class="body">
        <div class="seg" role="radiogroup" aria-label="Cómo cancelar" style="margin:0">
          <button type="button" role="radio" aria-checked="${mode === 'archive'}" data-mode="archive"><strong>Archivar</strong><span>Queda cancelada, sin campeón, con su tabla e historial visibles.</span></button>
          <button type="button" role="radio" aria-checked="${mode === 'delete'}" data-mode="delete"><strong>Borrar</strong><span>Desaparece con sus fechas, resultados y ajustes.</span></button>
        </div>
        ${mode === 'archive' ? `
          <label class="label" for="cancel-reason">Motivo</label>
          <textarea id="cancel-reason" class="field" style="width:100%" maxlength="160" placeholder="Ej.: la tienda cerró por la temporada">${esc(reason)}</textarea>
        ` : `
          <div class="seal warn">${icon.close()}<p><strong>Esto no se puede deshacer.</strong> Se borran ${leagueName(l)}, sus ${plural(l.dateIds.length, 'fecha', 'fechas')} y sus ajustes. Los jugadores y el día casual se conservan.</p></div>
          <label class="label" for="cancel-confirm">Escribe BORRAR para confirmar</label>
          <input id="cancel-confirm" class="field" style="width:100%" autocomplete="off" autocapitalize="characters" />
        `}
        ${openD ? `<p class="hint" style="padding-left:0">La ${lower(dateTitle(openD))} abierta también se cierra; sus mesas sin sellar se descartan.</p>` : ''}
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
            const entry = deleteLeague(st, l.id);
            closeSheet();
            app.tablaLeague = null;
            app.tabla2v2 = null;
            await commit(entry, `${leagueName(l)} borrada.`);
          }
        } catch (e) {
          err.textContent = e.message;
        }
      };
    });
  };
  draw();
}

function playerSheet(p) {
  const played = hasPlayed(st, p.id);
  let confirming = false;
  const draw = () => {
    openSheet(`
      ${sheetHead('Editar jugador')}
      <form class="body" data-form="rename" novalidate autocomplete="off">
        <label class="label" for="rename-name">Nombre</label>
        <input id="rename-name" class="field" style="width:100%" maxlength="60" value="${esc(p.name)}" enterkeyhint="done" />
        <p class="err" id="rename-err" role="alert"></p>
        ${confirming ? `
          <div class="seal warn">${icon.trash()}<p><strong>¿Eliminar a ${esc(p.name)}?</strong> ${played
            ? 'Sale de la lista y no se puede volver a sentar. Sus resultados se conservan en las tablas y el historial.'
            : 'Nunca jugó: se borra por completo.'}</p></div>` : ''}
      </form>
      <div class="ft">
        ${confirming
          ? '<button class="btn secondary" data-step="back">Volver</button><button class="btn danger" data-step="remove">Sí, eliminar</button>'
          : `<button class="btn secondary" data-step="ask-remove">${icon.trash()}Eliminar</button><button class="btn primary" data-step="rename">Guardar</button>`}
      </div>`, (el) => {
      const save = async () => {
        try {
          const entry = renamePlayer(st, p.id, el.querySelector('#rename-name').value);
          closeSheet();
          await commit(entry, `Ahora se llama ${entry.name}.`);
        } catch (err) {
          el.querySelector('#rename-err').textContent = err.message;
        }
      };
      el.onsubmit = (ev) => { ev.preventDefault(); save(); };
      el.onclick = async (ev) => {
        if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
        const step = ev.target.closest('[data-step]')?.dataset.step;
        if (step === 'rename') save();
        else if (step === 'ask-remove') { confirming = true; draw(); }
        else if (step === 'back') { confirming = false; draw(); }
        else if (step === 'remove') {
          try {
            const entry = removePlayer(st, p.id);
            closeSheet();
            await commit(entry, `${p.name} eliminado.`);
          } catch (err) {
            el.querySelector('#rename-err').textContent = err.message;
          }
        }
      };
      if (!confirming) el.querySelector('#rename-name').select();
    });
  };
  draw();
}

function adjustSheet() {
  const l = ctxLeague();
  const list = tableFor(l.id);
  let playerId = list.find((r) => !st.playerById.get(r.id).removed)?.id ?? roster()[0]?.id;
  let delta = 0;
  let wins = 0;
  let reason = '';
  openSheet(`
    ${sheetHead('Ajustar puntos y victorias')}
    <form class="body" data-form="adjust" novalidate>
      <p>El ajuste se suma a ${leagueName(l)} como un registro nuevo. Los resultados sellados no cambian.</p>
      <label class="label" for="adj-player">Jugador</label>
      <select id="adj-player" class="field" name="player" style="width:100%">
        ${roster().sort((a, b) => a.name.localeCompare(b.name, 'es')).map((p) => `<option value="${p.id}" ${p.id === playerId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
      </select>
      <label class="label" for="adj-delta">Puntos</label>
      <div class="stepper">
        <button type="button" class="btn quiet" data-step="minus" aria-label="Restar un punto">${icon.minus()}</button>
        <input id="adj-delta" class="field" name="delta" inputmode="numeric" value="0" aria-describedby="adj-preview" />
        <button type="button" class="btn quiet" data-step="plus" aria-label="Sumar un punto">${icon.plus()}</button>
      </div>
      <label class="label" for="adj-wins">Victorias (partidas ganadas)</label>
      <div class="stepper">
        <button type="button" class="btn quiet" data-step="wins-minus" aria-label="Restar una victoria">${icon.minus()}</button>
        <input id="adj-wins" class="field" name="wins" inputmode="numeric" value="0" aria-describedby="adj-preview" />
        <button type="button" class="btn quiet" data-step="wins-plus" aria-label="Sumar una victoria">${icon.plus()}</button>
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
      wins = Number.parseInt(el.querySelector('#adj-wins').value.replace('−', '-'), 10) || 0;
      reason = el.querySelector('#adj-reason').value;
    };
    const preview = () => {
      read();
      const c = pointsOf(playerId, list);
      const w = list.find((r) => r.id === playerId)?.wins ?? 0;
      el.querySelector('#adj-preview').innerHTML = `${esc(name(playerId))}: <b>${c}</b> → <b>${c + delta}</b> pts · <b>${w}</b> → <b>${w + wins}</b> ${w + wins === 1 ? 'ganada' : 'ganadas'}`;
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
      } else if (step === 'wins-minus' || step === 'wins-plus') {
        read();
        wins += step === 'wins-plus' ? 1 : -1;
        el.querySelector('#adj-wins').value = wins;
        preview();
      } else if (step === 'save') {
        read();
        try {
          const entry = adjust(st, playerId, delta, reason, l.id, wins);
          const parts = [delta ? `${signed(delta)} pts` : '', wins ? `${signed(wins)} ${Math.abs(wins) === 1 ? 'ganada' : 'ganadas'}` : ''].filter(Boolean).join(', ');
          closeSheet();
          await commit(entry, `Ajuste registrado: ${name(playerId)} ${parts}.`);
        } catch (err) {
          el.querySelector('#adj-err').textContent = err.message;
        }
      }
    };
  });
}

function extendSheet() {
  const l = ctxLeague();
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
  if (act === 'pick-all') { roster().forEach((p) => app.picked.add(p.id)); return true; }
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
// Comandantes y pie de la imagen: se recuerdan en este equipo para la próxima vez.
const EXPORT_KEY = 'liga-export';
function exportPrefs() {
  try { return JSON.parse(localStorage.getItem(EXPORT_KEY)) ?? {}; } catch { return {}; }
}
function saveExportPrefs(p) {
  try { localStorage.setItem(EXPORT_KEY, JSON.stringify(p)); } catch { /* sin almacenamiento: no se recuerda */ }
}

function exportSheet() {
  const target = tablaTarget();
  if (!target) return;
  const list = tableFor(target.scope);
  const top = list.slice(0, 3);
  const prefs = exportPrefs();
  const cmd = prefs.commanders ?? {};
  const medal = ['oro', 'plata', 'bronce'];
  openSheet(`
    ${sheetHead('Exportar imagen')}
    <div class="body">
      <p>Escribe el comandante de cada jugador del podio para poner su arte de fondo. Puedes dejarlo vacío.</p>
      <datalist id="cmd-list"></datalist>
      ${top.map((r, i) => `
        <label class="label cmd-label" for="cmd-${i}"><span class="podium-dot ${medal[i]}" aria-hidden="true"></span>${r.rank}.º · ${esc(r.name)}</label>
        <input class="field wide" id="cmd-${i}" data-player="${r.id}" list="cmd-list" autocomplete="off" spellcheck="false" placeholder="Nombre del comandante (en inglés)" value="${esc(cmd[r.id] ?? '')}">`).join('')}
      <label class="label" for="exp-footer">Texto del pie (opcional)</label>
      <input class="field wide" id="exp-footer" maxlength="40" placeholder="Ej. Premiación a Top 4" value="${esc(prefs.footer ?? '')}">
      <p class="err" id="exp-err" role="alert"></p>
    </div>
    <div class="ft">
      <button class="btn secondary" data-act="close-sheet">Cancelar</button>
      <button class="btn gold" data-step="go">${icon.share()}Crear imagen</button>
    </div>`, (el) => {
    const dl = el.querySelector('#cmd-list');
    let timer;
    el.oninput = (ev) => {
      if (!ev.target.matches('[data-player]')) return;
      clearTimeout(timer);
      const q = ev.target.value;
      timer = setTimeout(async () => {
        const names = await suggestCards(q);
        dl.innerHTML = names.map((n) => `<option value="${esc(n)}"></option>`).join('');
      }, 220);
    };
    el.onclick = async (ev) => {
      if (ev.target.closest('[data-act="close-sheet"]')) return closeSheet();
      const go = ev.target.closest('[data-step="go"]');
      if (!go || go.disabled) return;
      const err = el.querySelector('#exp-err');
      err.textContent = '';
      const inputs = [...el.querySelectorAll('[data-player]')];
      const footer = el.querySelector('#exp-footer').value.trim();
      for (const inp of inputs) cmd[inp.dataset.player] = inp.value.trim();
      saveExportPrefs({ commanders: cmd, footer });
      go.disabled = true;
      go.lastChild.textContent = 'Buscando arte…';
      const missing = [];
      const podium = await Promise.all(inputs.map((inp) => loadCommanderArt(inp.value).catch(() => { missing.push(inp.value.trim()); return null; })));
      if (missing.length) {
        go.disabled = false;
        go.lastChild.textContent = 'Crear imagen';
        err.textContent = `No encontré: ${missing.join(', ')}. Revisa el nombre o déjalo vacío.`;
        return;
      }
      try {
        await exportImage(target, list, podium, footer);
        closeSheet();
      } catch {
        go.disabled = false;
        go.lastChild.textContent = 'Crear imagen';
        err.textContent = 'No se pudo crear la imagen.';
      }
    };
  });
}

function splitTitle(name) {
  const words = name.split(' ');
  if (name.length <= 16 || words.length < 2) return [name, undefined];
  let best = 1;
  let gap = Infinity;
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
    if (d < gap) { gap = d; best = i; }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

async function exportImage(target, list, podium, footer) {
  let title = 'Liga Commander';
  let edition;
  let info;
  if (target.kind !== 'casual') {
    const l = target.league;
    const state = l.status === 'finished' ? 'Tabla final' : l.status === 'cancelled' ? 'Cancelada' : null;
    if (l.name) {
      // Nombre propio: va en el título, partido en dos líneas si es largo.
      [title, edition] = splitTitle(l.name);
    } else {
      edition = leagueName(l);
    }
    info = [state, scopeLabel(target.lastDate), leagueDatesText(l)].filter(Boolean).join(' · ');
  } else {
    edition = 'Día casual';
  }
  const when = target.lastDate ? new Date(target.lastDate.at) : target.date ? new Date(target.date.at) : new Date();
  info = [info, fmtShort.format(when)].filter(Boolean).join(' · ');
  const canvas = await renderStandingsImage({ title, edition, info, footer, rows: list, podium, demo: app.demo });
  const name = `${title} ${edition}`;
  const slug = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const how = await shareCanvas(canvas, `${slug}.png`);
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
  const readOnlyOk = ['export', 'backup', 'login', 'account', 'reload', 'pick-league'];
  if (!canEdit() && !readOnlyOk.includes(act)) return;
  const d = st?.open[app.ctx];
  if (act === 'result' && d) resultSheet(d, Number(actEl.dataset.table));
  else if (act === 'next-round' && d) roundSheet(d);
  else if (act === 'reseat' && d) {
    const entry = attempt(() => reseatRound(st, d.id));
    if (entry) await commit(entry, `Ronda ${entry.round} rearmada.`);
  }
  else if (act === 'close-date' && d) closeDateSheet(d);
  else if (act === 'leave' && d) leaveSheet(d);
  else if (act === 'adjust') adjustSheet();
  else if (act === 'account') accountSheet();
  else if (act === 'login') loginSheet();
  else if (act === 'reload') location.reload();
  else if (act === 'upload-local') {
    try { await app.store.restore(app.localStore.log); toast('Datos de este equipo subidos.'); } catch (err) { toast(err.message, true); }
  }
  else if (act === 'cancel-league') cancelLeagueSheet();
  else if (act === 'edit-player') { const p = st.playerById.get(actEl.dataset.player); if (p) playerSheet(p); }
  else if (act === 'delete-league') { const l = st.leagueById.get(actEl.dataset.league); if (l) deleteLeagueSheet(l); }
  else if (act === 'extend-league') extendSheet();
  else if (act === 'export') exportSheet();
  else if (act === 'backup') downloadBackup();
  else if (act === 'create-league') {
    const v = Number(String($('#league-dates').value).trim());
    const name = $('#league-name')?.value ?? '';
    const entry = attempt(() => createLeague(st, v, name, is2v2() ? '2v2' : 'ffa'));
    if (entry) { app.tablaLeague = null; app.tabla2v2 = null; app.setupName = ''; await commit(entry, `${entry.name ?? (is2v2() ? 'Liga 2vs2' : 'Liga')} creada con ${plural(v, 'fecha', 'fechas')}.`); }
  } else if (act === 'open-date') {
    const entries = attempt(() => openDate(st, [...app.picked], Math.random, app.ctx));
    if (entries) { app.pickedFor = null; await commit(entries, 'Ronda 1 lista.'); }
  }
});

document.addEventListener('change', (ev) => {
  if (ev.target.closest('#sheet')) return;
  if (ev.target.matches('[data-act="restore"]') && ev.target.files[0]) { restoreBackup(ev.target.files[0]); return; }
  if (ev.target.matches('[data-act="pick-league"]')) { app[is2v2() ? 'tabla2v2' : 'tablaLeague'] = ev.target.value; render(); return; }
  if (handlePick(ev)) syncPlan(document);
});

document.addEventListener('input', (ev) => {
  if (ev.target.id === 'new-player') {
    app.draftName = ev.target.value;
    app.keepNameFocus = true;
    if (app.nameError) { app.nameError = ''; document.querySelector('.add-err').textContent = ''; }
  }
  if (ev.target.id === 'league-name') app.setupName = ev.target.value;
});
document.addEventListener('focusout', (ev) => {
  // Si el usuario sale del campo a propósito, no se le devuelve el foco.
  if (ev.target.id === 'new-player' && ev.relatedTarget && !ev.relatedTarget.closest('[data-form="add-player"]')) app.keepNameFocus = false;
});

document.addEventListener('submit', async (ev) => {
  if (ev.target.closest('#sheet')) return;
  const space = ev.target.closest('[data-form="create-space"]');
  if (space) {
    ev.preventDefault();
    await submitCreds(space, (n, p) => app.cloud.createSpace(n, p));
    return;
  }
  const form = ev.target.closest('[data-form="add-player"]');
  if (!form) return;
  ev.preventDefault();
  const input = form.querySelector('input');
  let entry;
  try {
    entry = addPlayer(st, input.value);
  } catch (err) {
    app.nameError = err.message;
    document.querySelector('.add-err').textContent = err.message;
    return;
  }
  app.nameError = '';
  app.draftName = '';
  app.keepNameFocus = true;
  app.justAdded = entry.playerId;
  app.justAddedAt = Date.now();
  input.value = '';
  // Sin alerta: el jugador aparece resaltado en la lista.
  await commit(entry);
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
  } else if (firebaseConfig) {
    return bootCloud();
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
  if (!app.demo) tidy();
}

async function bootCloud() {
  const rnd = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 10);
  setIdFactory(rnd);
  app.view = VIEWS.some(([v]) => v === location.hash.slice(1)) ? location.hash.slice(1) : 'ronda';
  app.store = createMemoryStore();
  app.gate = { status: 'loading' };
  refresh();
  render();
  try {
    app.localStore = await createStore();
    app.localCount = app.localStore.log.length;
  } catch {
    app.localCount = 0;
  }
  const { connectCloud } = await import('./cloud.js');
  let wired = null;
  app.cloud = connectCloud(firebaseConfig, SPACE_ID, (state) => {
    const prevRole = app.account?.role;
    app.account = state;
    if (state.status === 'ready') {
      if (wired !== state.store) {
        wired = state.store;
        state.store.onWriteError((err) => toast(`No se guardó en la nube: ${err.message}`, true));
      }
      app.store = state.store;
      app.gate = state.ready ? null : { status: 'loading' };
      if (prevRole && prevRole !== state.role && sheet().open && !sheet().querySelector('[data-form="add-editor"], [data-form="login"]')) closeSheet();
    } else {
      app.store = createMemoryStore();
      app.gate = state;
      if (sheet().open) closeSheet();
    }
    refresh();
    render();
    if (state.status === 'ready' && state.ready && state.role !== 'viewer') tidy();
  });
}

boot();
