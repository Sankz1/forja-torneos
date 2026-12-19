// Núcleo de la liga: el registro (log) es la única fuente de verdad.
// Cada acción produce una entrada nueva; nada se edita ni se borra.
// Los comandos validan contra el estado reconstruido y devuelven entradas
// sin `seq` ni `at`: quien las guarda las sella.

export const POINTS = [4, 3, 2, 1];
export const MIN_TABLE = 3;
export const MAX_TABLE = 4;
export const KINDS = { liga: 'Día de liga', casual: 'Día casual', '2v2': 'Fecha 2vs2' };

// ——— 2vs2 ———
// Mesas de dos parejas (o un 1vs1 con los que sobran). Puntos individuales:
// cada jugador de la pareja ganadora suma 4, cada uno de la perdedora 1;
// un empate da 2 a todos. Si sobra 1, queda en BYE: cuenta como partida
// ganada y suma 4. Si sobran 3, juegan una mesa todos contra todos con los
// puntos de la liga normal (4, 3, 2). Todas las rondas se sortean.
// El BYE no se repite en toda la liga: quien ya lo tuvo no vuelve a tenerlo
// (ni en otra ronda ni en otra fecha) mientras quede alguien sin BYE.
// En una misma fecha nadie repite compañero de pareja.
export const TEAM_POINTS = { win: 4, lose: 1, draw: 2, bye: 4 };
export const MIN_TEAMS = 3;

/** Formato de una liga: 'ffa' (Commander de 3-4) o '2v2'. */
const formatOf = (kind) => (kind === '2v2' ? '2v2' : 'ffa');

/** En una fecha 2vs2, la mesa de 3 se juega todos contra todos. */
export const isFfaTable = (seats) => seats.length === MIN_TABLE;

/** Parejas de una mesa 2vs2 (o 1vs1): primera mitad contra segunda mitad. */
export function teamsOf(seats) {
  const half = seats.length / 2;
  return [seats.slice(0, half), seats.slice(half)];
}

/** Ganadores de un resultado sellado (FFA: el 1.º; 2vs2: la pareja ganadora). */
function winnersOf(t) {
  if (t.result.winner === undefined) return [t.result.order[0]];
  return t.result.winner === null ? [] : teamsOf(t.seats)[t.result.winner];
}

/** Plan de mesas 2vs2 para n jugadores. */
export function teamPlan(n) {
  if (!Number.isInteger(n) || n < MIN_TEAMS) throw new Error(`En 2vs2 se necesitan al menos ${MIN_TEAMS} jugadores.`);
  const r = n % 4;
  return { teams: Math.floor(n / 4), duel: r === 2, ffa: r === 3, rest: r === 1 ? 1 : 0 };
}

/** Campo de puntos del BYE para una entrada round-seat 2vs2. */
const byeOf = (rest) => (rest.length ? { byePoints: TEAM_POINTS.bye } : {});

/** Cuántas veces tuvo BYE cada jugador en una liga 2vs2 (todas sus fechas y rondas). */
export function byeCount(st, leagueId) {
  const count = new Map();
  for (const d of st.dates) {
    if (d.leagueId !== leagueId) continue;
    for (const r of d.rounds) for (const id of r.rest) count.set(id, (count.get(id) ?? 0) + 1);
  }
  return count;
}

/** Puntos de cada jugador en una liga (resultados, BYE y ajustes). */
export function leaguePoints(st, leagueId) {
  return new Map(allRows(st, leagueId).map((r) => [r.id, r.points]));
}

/**
 * Sienta una ronda 2vs2 en el orden dado: si sobra uno, queda en BYE alguien
 * que nunca lo tuvo en la liga (si ya lo tuvieron todos, quien menos veces);
 * entre ellos, el que menos puntos tiene en la liga, y si empatan, el último
 * del orden. Luego mesas de 4
 * desde arriba, cada una partida al azar en dos parejas; al final, un 1vs1
 * si sobran dos o una mesa todos contra todos si sobran tres.
 */
const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
/** Las 3 formas de partir una mesa de 4 en dos parejas (posiciones). */
const SPLITS = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]];

/** Parejas (compañeros) ya formadas en las primeras `upto` rondas de una fecha. */
export function partnersOf(d, upto = d.rounds.length) {
  const set = new Set();
  for (const r of d.rounds.slice(0, upto)) {
    for (const t of r.tables) {
      if (t.seats.length !== 4) continue;
      for (const [a, b] of teamsOf(t.seats)) set.add(pairKey(a, b));
    }
  }
  return set;
}

export function seatTeams(orderedIds, rng = Math.random, restCount = new Map(), points = new Map(), partners = new Set()) {
  const plan = teamPlan(orderedIds.length);
  let list = [...orderedIds];
  const rest = [];
  if (plan.rest) {
    const min = Math.min(...list.map((id) => restCount.get(id) ?? 0));
    const eligible = list.filter((id) => (restCount.get(id) ?? 0) === min);
    const low = Math.min(...eligible.map((id) => points.get(id) ?? 0));
    const k = list.findLastIndex((id) => (restCount.get(id) ?? 0) === min && (points.get(id) ?? 0) === low);
    rest.push(...list.splice(k, 1));
  }
  const tables = [];
  let repeats = 0;
  for (let i = 0; i < plan.teams; i++) {
    const g = shuffle(list.slice(i * 4, i * 4 + 4), rng);
    // Entre las 3 formas de armar las parejas, la que menos compañeros repite.
    let best = null;
    for (const sp of SPLITS) {
      const seats = sp.map((k) => g[k]);
      const rep = teamsOf(seats).filter(([a, b]) => partners.has(pairKey(a, b))).length;
      if (!best || rep < best.rep) best = { seats, rep };
    }
    tables.push(best.seats);
    repeats += best.rep;
  }
  if (plan.duel || plan.ffa) tables.push(shuffle(list.slice(plan.teams * 4), rng));
  return { tables, rest, repeats };
}

/** Intentos de sorteo para no repetir compañero de pareja en la fecha. */
const PAIR_ATTEMPTS = 300;

/**
 * Sortea una ronda 2vs2: BYE sin repetir en la liga (por menos puntos) y
 * sin repetir compañero en la fecha. Si no hay forma de evitar repetir,
 * se queda con el sorteo que menos repite.
 */
function drawTeams(ids, rng, restCount, points, partners) {
  let best = null;
  for (let i = 0; i < PAIR_ATTEMPTS; i++) {
    const s = seatTeams(shuffle(ids, rng), rng, restCount, points, partners);
    if (!best || s.repeats < best.repeats) best = s;
    if (!best.repeats || !partners.size) break;
  }
  return { tables: best.tables, rest: best.rest };
}

/** Tamaños de mesa para n jugadores: prioriza mesas de 4 y completa con 3. */
export function tableSizes(n) {
  if (!Number.isInteger(n) || n < MIN_TABLE || n === 5) {
    throw new Error(`Con ${n} jugadores no se pueden armar mesas de 3 o 4.`);
  }
  const tables = Math.ceil(n / MAX_TABLE);
  const threes = tables * MAX_TABLE - n;
  return Array.from({ length: tables }, (_, i) => (i < tables - threes ? 4 : 3));
}

/** Sienta a los jugadores en el orden dado: los primeros a la mesa 1. */
export function seat(orderedIds) {
  const out = [];
  let i = 0;
  for (const size of tableSizes(orderedIds.length)) {
    out.push(orderedIds.slice(i, i + size));
    i += size;
  }
  return out;
}

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Orden para sentar por la tabla: puntos, luego mesas ganadas; un empate
 * total se sortea. Así, si el 4.º y el 5.º empatan, el que pierde el
 * desempate encabeza la mesa siguiente. Quien todavía no ha jugado
 * (jugador nuevo) va siempre a las últimas mesas.
 */
export function seatingOrder(rows, rng = Math.random) {
  const veterans = rows.filter((r) => r.played !== 0)
    .sort((a, b) => b.points - a.points || b.wins - a.wins);
  const out = [];
  for (let i = 0; i < veterans.length;) {
    let j = i;
    while (j < veterans.length && veterans[j].points === veterans[i].points && veterans[j].wins === veterans[i].wins) j++;
    out.push(...shuffle(veterans.slice(i, j).map((r) => r.id), rng));
    i = j;
  }
  out.push(...shuffle(rows.filter((r) => r.played === 0).map((r) => r.id), rng));
  return out;
}

const normalize = (s) => s.trim().replace(/\s+/g, ' ');
const key = (s) => normalize(s).toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');

// ——— Identificadores ———
// Por defecto, secuenciales (p1, d1, l1…). La app instala un generador
// aleatorio para que dos organizadores no choquen al escribir a la vez.
let makeId = null;
export function setIdFactory(fn) { makeId = fn; }
const nextId = (prefix, n) => (makeId ? `${prefix}${makeId()}` : `${prefix}${n}`);

/**
 * Reconstruye el estado completo a partir del registro.
 * - Puede haber varias ligas (una activa a la vez); los jugadores son comunes.
 * - Puede haber abiertos a la vez un día de liga y un día casual.
 * - Tolera entradas que chocan (dos organizadores a la vez): la primera gana
 *   y las que ya no tienen sentido se ignoran.
 * - `league-delete` oculta todo lo anterior de esa liga.
 */
export function replay(log) {
  const deletes = log.filter((e) => e.type === 'league-delete');
  if (!deletes.length) return replayCore(log);
  // Cada borrado se aplica sobre el estado que dejaron los borrados anteriores,
  // en orden: así una liga creada después de borrar otra también se puede borrar.
  let kept = log.filter((e) => e.type !== 'league-delete');
  for (const x of deletes) {
    const before = replayCore(kept.filter((e) => e.seq < x.seq));
    const gone = new Set();
    for (const [seq, leagueId] of before.entryLeague) if (leagueId === x.leagueId) gone.add(seq);
    if (gone.size) kept = kept.filter((e) => !gone.has(e.seq));
  }
  const st = replayCore(kept);
  st.entries = log;
  return st;
}

function replayCore(log) {
  const st = {
    entries: log, players: [], dates: [], adjustments: [], leagues: [],
    open: { liga: null, casual: null, '2v2': null }, activeLeague: null, active2v2: null,
  };
  const byId = new Map();
  const nameKeys = new Set();
  const dateById = new Map();
  const leagueById = new Map();
  const entryLeague = new Map(); // seq -> leagueId
  const applied = new Set();     // seq de entradas que sí cuentan

  const active = (format = 'ffa') => st.leagues.find((l) => l.status === 'active' && l.format === format) ?? null;
  const newLeague = (id, dates, e, format = 'ffa') => {
    const n = st.leagues.filter((l) => l.format === format).length + 1;
    const l = { id, n, format, name: e.name ?? null, dates, status: 'active', dateIds: [], played: 0, seq: e.seq, at: e.at };
    st.leagues.push(l);
    leagueById.set(id, l);
    return l;
  };
  const refreshStatus = (l) => {
    if (l.status === 'cancelled') return;
    l.status = l.dates != null && l.played >= l.dates ? 'finished' : 'active';
  };
  const openDateOf = (id) => {
    const d = dateById.get(id);
    return d && !d.closed ? d : null;
  };

  const apply = (e) => {
    switch (e.type) {
      case 'league-setup': { // formato anterior: la primera crea, las siguientes amplían
        const l = active() ?? newLeague('l1', e.dates, e);
        l.dates = e.dates;
        refreshStatus(l);
        entryLeague.set(e.seq, l.id);
        return true;
      }
      case 'league-create': {
        const format = e.format === '2v2' ? '2v2' : 'ffa';
        if (active(format) || leagueById.has(e.leagueId)) return false;
        newLeague(e.leagueId, e.dates, e, format);
        entryLeague.set(e.seq, e.leagueId);
        return true;
      }
      case 'league-extend': {
        const l = leagueById.get(e.leagueId);
        if (!l || l.status !== 'active' || (l.dates != null && e.dates <= l.dates)) return false;
        l.dates = e.dates;
        refreshStatus(l);
        entryLeague.set(e.seq, l.id);
        return true;
      }
      case 'league-cancel': {
        const l = leagueById.get(e.leagueId);
        if (!l || l.status !== 'active') return false;
        l.status = 'cancelled';
        l.cancelReason = e.reason;
        l.cancelledAt = e.at;
        const slot = l.format === '2v2' ? '2v2' : 'liga';
        const d = st.open[slot];
        if (d && d.leagueId === l.id) {
          const last = d.rounds[d.rounds.length - 1];
          d.closed = true;
          d.cancelled = true;
          d.discarded = last ? last.tables.filter((t) => !t.result).map((t) => t.n) : [];
          st.open[slot] = null;
        }
        entryLeague.set(e.seq, l.id);
        return true;
      }
      case 'player-add': {
        const k = key(e.name);
        if (byId.has(e.playerId) || nameKeys.has(k)) return false;
        const p = { id: e.playerId, name: e.name, seq: e.seq, at: e.at };
        st.players.push(p);
        byId.set(p.id, p);
        nameKeys.add(k);
        return true;
      }
      case 'player-rename': {
        const p = byId.get(e.playerId);
        const k = key(e.name);
        if (!p || p.removed || (nameKeys.has(k) && key(p.name) !== k)) return false;
        nameKeys.delete(key(p.name));
        nameKeys.add(k);
        p.name = e.name;
        return true;
      }
      case 'player-remove': {
        const p = byId.get(e.playerId);
        if (!p || p.removed) return false;
        p.removed = true;
        nameKeys.delete(key(p.name));
        return true;
      }
      case 'date-open': {
        const kind = e.kind === 'casual' || e.kind === '2v2' ? e.kind : 'liga';
        if (st.open[kind] || dateById.has(e.dateId)) return false;
        const d = { id: e.dateId, n: e.n, kind, attendees: e.attendees.filter((id) => byId.has(id)), rounds: [], closed: false, discarded: [], seq: e.seq, at: e.at };
        if (kind === '2v2') {
          const l = e.leagueId && leagueById.get(e.leagueId);
          if (!l || l.status !== 'active' || l.format !== '2v2') return false;
          d.leagueId = l.id;
          l.dateIds.push(d.id);
          d.leagueN = l.dateIds.length;
          entryLeague.set(e.seq, l.id);
        } else if (kind === 'liga') {
          const l = (e.leagueId && leagueById.get(e.leagueId)) || active() || (st.leagues.length ? null : newLeague('l1', null, e));
          if (!l || l.status !== 'active' || l.format !== 'ffa') return false;
          d.leagueId = l.id;
          l.dateIds.push(d.id);
          d.leagueN = l.dateIds.length;
          entryLeague.set(e.seq, l.id);
        }
        st.dates.push(d);
        dateById.set(d.id, d);
        st.open[kind] = d;
        return true;
      }
      case 'round-seat': {
        const d = openDateOf(e.dateId);
        if (!d || e.round !== d.rounds.length + 1) return false;
        const prev = d.rounds.at(-1);
        if (prev && prev.tables.some((t) => !t.result)) return false;
        d.rounds.push({
          n: e.round,
          seq: e.seq,
          at: e.at,
          tables: e.tables.map((seats, i) => ({ n: i + 1, seats, result: null })),
          rest: d.kind === '2v2' ? (e.rest ?? []) : [],
          // Puntos del BYE sellados al sentar la ronda (antes del BYE, descansar daba 0).
          byePoints: d.kind === '2v2' ? (e.byePoints ?? 0) : 0,
        });
        if (d.leagueId) entryLeague.set(e.seq, d.leagueId);
        return true;
      }
      case 'round-reseat': {
        const d = openDateOf(e.dateId);
        const r = d?.rounds.at(-1);
        if (!r || d.kind !== '2v2' || e.round !== r.n || r.tables.some((t) => t.result)) return false;
        r.tables = e.tables.map((seats, i) => ({ n: i + 1, seats, result: null }));
        r.rest = e.rest ?? [];
        r.byePoints = e.byePoints ?? 0;
        r.reseats = (r.reseats ?? 0) + 1;
        if (d.leagueId) entryLeague.set(e.seq, d.leagueId);
        return true;
      }
      case 'result': {
        const d = openDateOf(e.dateId);
        const t = d?.rounds[e.round - 1]?.tables[e.table - 1];
        if (!t || t.result || e.round !== d.rounds.length) return false;
        if (d.kind === '2v2' && !isFfaTable(t.seats)) {
          if (e.winner !== 0 && e.winner !== 1 && e.winner !== null) return false;
          t.result = { winner: e.winner, points: e.points, seq: e.seq, at: e.at };
        } else {
          if (e.order.length !== t.seats.length || !e.order.every((id) => t.seats.includes(id))) return false;
          t.result = { order: e.order, points: e.points, seq: e.seq, at: e.at };
        }
        if (d.leagueId) entryLeague.set(e.seq, d.leagueId);
        return true;
      }
      case 'adjust': {
        const leagueId = e.leagueId ?? active()?.id ?? st.leagues.at(-1)?.id;
        if (!byId.has(e.playerId) || !leagueById.has(leagueId)) return false;
        st.adjustments.push({ playerId: e.playerId, delta: e.delta ?? 0, wins: e.wins ?? 0, reason: e.reason, leagueId, seq: e.seq, at: e.at });
        entryLeague.set(e.seq, leagueId);
        return true;
      }
      case 'date-close': {
        const d = openDateOf(e.dateId);
        if (!d) return false;
        d.closed = true;
        d.closedAt = e.at;
        d.discarded = e.discarded ?? [];
        if (st.open[d.kind] === d) st.open[d.kind] = null;
        if (d.leagueId) {
          const l = leagueById.get(d.leagueId);
          l.played += 1;
          refreshStatus(l);
          entryLeague.set(e.seq, l.id);
        }
        return true;
      }
      default:
        return false;
    }
  };

  for (const e of log) {
    try {
      if (apply(e)) applied.add(e.seq);
    } catch {
      // Entrada mal formada: se ignora.
    }
  }

  st.activeLeague = active();
  st.active2v2 = active('2v2');
  const current = st.activeLeague ?? st.leagues.filter((l) => l.format === 'ffa').at(-1) ?? null;
  // Vista de la liga actual (activa, o la última si no hay activa).
  st.league = current
    ? { id: current.id, n: current.n, dates: current.dates, played: current.played, status: current.status, finished: current.status === 'finished', cancelled: current.status === 'cancelled' }
    : { id: null, n: 0, dates: null, played: 0, status: 'none', finished: false, cancelled: false };
  st.currentDate = st.open.liga ?? st.open.casual ?? st.open['2v2'];
  st.lastCasual = st.dates.filter((d) => d.kind === 'casual').at(-1) ?? null;
  st.playerById = byId;
  st.dateById = dateById;
  st.leagueById = leagueById;
  st.entryLeague = entryLeague;
  st.applied = applied;
  return st;
}

function resolveScope(st, scope) {
  return scope === 'league' ? st.league.id : scope;
}

/** Filas de todos los jugadores (también quien aún no juega en el alcance). */
function allRows(st, sc) {
  const isLeague = st.leagueById.has(sc);
  const inScope = (d) => (isLeague ? d.leagueId === sc : d.id === sc);
  const rows = new Map(st.players.map((p) => [p.id, { id: p.id, name: p.name, points: 0, wins: 0, played: 0, adjust: 0, adjustWins: 0, member: false }]));
  for (const d of st.dates) {
    if (!inScope(d)) continue;
    for (const id of d.attendees) if (rows.has(id)) rows.get(id).member = true;
    for (const r of d.rounds) {
      for (const id of r.rest) {
        const row = rows.get(id);
        if (!row) continue;
        row.member = true;
        if (!r.byePoints) continue;
        row.points += r.byePoints;
        row.played += 1;
        row.wins += 1;
      }
      for (const t of r.tables) {
        for (const id of t.seats) if (rows.has(id)) rows.get(id).member = true;
        if (!t.result) continue;
        const winners = winnersOf(t);
        for (const id of t.seats) {
          const row = rows.get(id);
          if (!row) continue;
          row.points += t.result.points[id] ?? 0;
          row.played += 1;
          if (winners.includes(id)) row.wins += 1;
        }
      }
    }
  }
  if (isLeague) {
    for (const a of st.adjustments) {
      if (a.leagueId !== sc) continue;
      const row = rows.get(a.playerId);
      row.points += a.delta;
      row.adjust += a.delta;
      row.wins += a.wins;
      row.adjustWins += a.wins;
      row.member = true;
    }
  }
  return [...rows.values()];
}

function rank(list) {
  const out = list.sort(
    (a, b) => b.points - a.points || b.wins - a.wins || a.name.localeCompare(b.name, 'es'),
  );
  out.forEach((r, i) => {
    const prev = out[i - 1];
    r.rank = prev && prev.points === r.points && prev.wins === r.wins ? prev.rank : i + 1;
  });
  return out;
}

/**
 * Tabla de posiciones. `scope` es el id de una liga ('l1'…), 'league' para la
 * liga actual, o el id de un día casual. Solo lista a quienes participan en
 * ese alcance. Orden: puntos, mesas ganadas, nombre; un empate en puntos y
 * ganadas comparte el puesto.
 */
export function standings(st, scope = 'league') {
  return rank(allRows(st, resolveScope(st, scope)).filter((r) => r.member));
}

/**
 * Cambio de puesto (positivo = subió) que produjo la última ronda con
 * resultados dentro del alcance: compara con la tabla de justo antes de
 * sentar esa ronda.
 */
export function movement(log, scope = 'league') {
  const st = replay(log);
  const sc = resolveScope(st, scope);
  const isLeague = st.leagueById.has(sc);
  const inScope = (dateId) => {
    const d = st.dateById.get(dateId);
    return isLeague ? d?.leagueId === sc : dateId === sc;
  };
  let lastResult = -1;
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].type === 'result' && inScope(log[i].dateId)) { lastResult = i; break; }
  }
  let cut = -1;
  for (let i = lastResult; i >= 0; i--) {
    if (log[i].type === 'round-seat' && log[i].dateId === log[lastResult].dateId) { cut = i; break; }
  }
  const now = standings(st, sc);
  if (cut < 0) return Object.fromEntries(now.map((r) => [r.id, 0]));
  const prev = standings(replay(log.slice(0, cut)), sc);
  // Sin resultados previos en este alcance no hay contra qué comparar.
  if (prev.every((r) => r.played === 0)) return Object.fromEntries(now.map((r) => [r.id, 0]));
  const before = new Map(prev.map((r) => [r.id, r.rank]));
  return Object.fromEntries(now.map((r) => [r.id, before.has(r.id) ? before.get(r.id) - r.rank : 0]));
}

function pendingTables(round) {
  return round.tables.filter((t) => !t.result);
}

function requireOpenDate(st, dateId) {
  const d = st.dates.find((x) => x.id === dateId);
  if (!d) throw new Error('La fecha no existe.');
  if (d.closed) throw new Error('La fecha ya está cerrada.');
  return d;
}

function checkDates(dates) {
  if (!Number.isInteger(dates) || dates < 1 || dates > 99) throw new Error('El número de fechas debe ser un entero entre 1 y 99.');
}

// ——— Comandos ———

export function createLeague(st, dates, name = '', format = 'ffa') {
  checkDates(dates);
  if (format !== 'ffa' && format !== '2v2') throw new Error('Formato de liga desconocido.');
  if (format === '2v2' ? st.active2v2 : st.activeLeague) throw new Error(`Ya hay una liga${format === '2v2' ? ' 2vs2' : ''} activa. Termínala o cancélala antes de crear otra.`);
  const clean = normalize(String(name ?? ''));
  if (clean.length > 40) throw new Error('El nombre de la liga puede tener hasta 40 caracteres.');
  const entry = { type: 'league-create', leagueId: nextId('l', st.leagues.length + 1), dates };
  if (format === '2v2') entry.format = '2v2';
  if (clean) entry.name = clean;
  return entry;
}

export function extendLeague(st, leagueId, dates) {
  checkDates(dates);
  const l = st.leagueById.get(leagueId);
  if (!l || l.status !== 'active') throw new Error('Solo se amplía una liga activa.');
  if (dates < l.dateIds.length) throw new Error(`Ya se jugaron ${l.dateIds.length} fechas de liga: no puede haber menos.`);
  if (l.dates != null && dates <= l.dates) throw new Error(`La liga tiene ${l.dates} fechas: no puede quedar con menos, solo aumentar.`);
  return { type: 'league-extend', leagueId, dates };
}

/** Compatibilidad: crea la liga si no hay una activa; si la hay, la amplía. */
export function setupLeague(st, dates) {
  checkDates(dates);
  const l = st.activeLeague;
  if (!l) return createLeague(st, dates);
  if (dates < l.dateIds.length) throw new Error(`Ya se jugaron ${l.dateIds.length} fechas de liga: no puede haber menos.`);
  if (l.dates != null && dates < l.dates) throw new Error(`La liga tiene ${l.dates} fechas: no puede quedar con menos, solo aumentar.`);
  return { type: 'league-extend', leagueId: l.id, dates };
}

export function cancelLeague(st, leagueId, reason) {
  const l = st.leagueById.get(leagueId);
  if (!l || l.status !== 'active') throw new Error('Solo se cancela una liga activa.');
  const why = normalize(String(reason ?? ''));
  if (!why) throw new Error('Escribe el motivo de la cancelación.');
  return { type: 'league-cancel', leagueId, reason: why };
}

/**
 * Borra una liga: agrega una marca que oculta su creación, ampliaciones,
 * cancelación, fechas, rondas, resultados y ajustes. Conserva jugadores y
 * días casuales. El registro sigue siendo solo de agregar.
 */
export function deleteLeague(st, leagueId) {
  if (!st.leagueById.has(leagueId)) throw new Error('La liga no existe.');
  return { type: 'league-delete', leagueId };
}

/**
 * Entradas que ya no aportan nada y se pueden eliminar del almacenamiento:
 * todo lo de ligas borradas (y sus marcas de borrado) y los días casuales
 * cerrados que ya fueron reemplazados por uno más nuevo. Devuelve sus seq.
 */
export function prunable(log) {
  const out = new Set();
  const deletes = log.filter((e) => e.type === 'league-delete');
  let kept = log.filter((e) => e.type !== 'league-delete');
  for (const x of deletes) {
    out.add(x.seq);
    const before = replayCore(kept.filter((e) => e.seq < x.seq));
    for (const [seq, leagueId] of before.entryLeague) if (leagueId === x.leagueId) out.add(seq);
    kept = kept.filter((e) => !out.has(e.seq));
  }
  const st = replayCore(kept);
  // Jugadores eliminados que nunca jugaron (contando solo lo que se conserva): se borran del todo.
  const keptCasual = new Set([st.lastCasual?.id, st.open.casual?.id].filter(Boolean));
  for (const p of st.players) {
    if (!p.removed) continue;
    const played = st.dates.some((d) => (d.kind !== 'casual' || keptCasual.has(d.id)) && (d.attendees.includes(p.id) || d.rounds.some((r) => r.tables.some((t) => t.seats.includes(p.id)))))
      || st.adjustments.some((a) => a.playerId === p.id);
    if (!played) for (const e of kept) if (e.playerId === p.id && e.type.startsWith('player-')) out.add(e.seq);
  }
  const keepCasual = new Set([st.lastCasual?.id, st.open.casual?.id].filter(Boolean));
  const oldCasual = new Set(st.dates.filter((d) => d.kind === 'casual' && !keepCasual.has(d.id)).map((d) => d.id));
  for (const e of kept) if (e.dateId && oldCasual.has(e.dateId)) out.add(e.seq);
  return out;
}

export function addPlayer(st, name) {
  const clean = normalize(String(name ?? ''));
  if (!clean) throw new Error('Escribe un nombre.');
  if (st.players.some((p) => !p.removed && key(p.name) === key(clean))) throw new Error(`Ya existe un jugador llamado ${clean}.`);
  return { type: 'player-add', playerId: nextId('p', st.players.length + 1), name: clean };
}

export function renamePlayer(st, playerId, name) {
  const p = st.playerById.get(playerId);
  if (!p || p.removed) throw new Error('Jugador desconocido.');
  const clean = normalize(String(name ?? ''));
  if (!clean) throw new Error('Escribe un nombre.');
  if (clean === p.name) throw new Error('El nombre es el mismo.');
  if (st.players.some((x) => x.id !== playerId && !x.removed && key(x.name) === key(clean))) throw new Error(`Ya existe un jugador llamado ${clean}.`);
  return { type: 'player-rename', playerId, name: clean };
}

/** ¿Jugó alguna mesa o está anotado en algún día? (decide si se borra del todo). */
export function hasPlayed(st, playerId) {
  return st.dates.some((d) => d.attendees.includes(playerId) || d.rounds.some((r) => r.tables.some((t) => t.seats.includes(playerId))))
    || st.adjustments.some((a) => a.playerId === playerId);
}

export function removePlayer(st, playerId) {
  const p = st.playerById.get(playerId);
  if (!p || p.removed) throw new Error('Jugador desconocido.');
  for (const d of Object.values(st.open)) {
    const r = d?.rounds.at(-1);
    if (r?.tables.some((t) => !t.result && t.seats.includes(playerId))) throw new Error(`${p.name} está sentado en una mesa en juego.`);
  }
  return { type: 'player-remove', playerId };
}

export function openDate(st, attendeeIds, rng = Math.random, kind = 'liga') {
  if (!(kind in KINDS)) throw new Error('Tipo de día desconocido.');
  if (kind === 'liga' && st.open.liga) throw new Error('Ya hay una fecha de liga abierta. Ciérrala antes de abrir otra.');
  if (kind === 'casual' && st.open.casual) throw new Error('Ya hay un día casual abierto. Ciérralo antes de abrir otro.');
  if (kind === '2v2' && st.open['2v2']) throw new Error('Ya hay una fecha 2vs2 abierta. Ciérrala antes de abrir otra.');
  const ids = [...new Set(attendeeIds)];
  for (const id of ids) {
    if (!st.playerById.has(id)) throw new Error('Jugador desconocido.');
    if (st.playerById.get(id).removed) throw new Error(`${st.playerById.get(id).name} fue eliminado.`);
  }
  if (kind === '2v2') {
    const league = st.active2v2;
    if (!league) {
      const last = st.leagues.filter((l) => l.format === '2v2').at(-1);
      if (last?.status === 'finished') throw new Error(`La liga 2vs2 ya terminó: se jugaron sus ${last.dates} fechas.`);
      throw new Error('No hay una liga 2vs2 activa. Crea una para jugar fechas 2vs2.');
    }
    // Todas las rondas 2vs2 se sortean; el BYE no repite en la liga.
    const { tables, rest } = drawTeams(ids, rng, byeCount(st, league.id), leaguePoints(st, league.id), new Set());
    const n = st.dates.length + 1;
    const dateId = nextId('d', n);
    return [
      { type: 'date-open', dateId, n, kind, leagueId: league.id, attendees: ids },
      { type: 'round-seat', dateId, round: 1, tables, rest, ...byeOf(rest), random: true },
    ];
  }
  let league = null;
  if (kind === 'liga') {
    league = st.activeLeague;
    if (!league) {
      const last = st.leagues.at(-1);
      if (last?.status === 'finished') throw new Error(`La liga ya terminó: se jugaron sus ${last.dates} fechas.`);
      throw new Error('No hay una liga activa. Crea una liga para jugar fechas de liga.');
    }
  }
  // Primera fecha de una liga y días casuales: sorteo. Después, la ronda 1 sigue la tabla de esa liga.
  const present = new Set(ids);
  const order = league && league.dateIds.length > 0
    ? seatingOrder(rank(allRows(st, league.id)).filter((r) => present.has(r.id)), rng)
    : shuffle(ids, rng);
  const tables = seat(order);
  const n = st.dates.length + 1;
  const dateId = nextId('d', n);
  return [
    { type: 'date-open', dateId, n, kind, ...(league ? { leagueId: league.id } : {}), attendees: ids },
    { type: 'round-seat', dateId, round: 1, tables },
  ];
}

export function recordResult(st, dateId, roundN, tableN, order) {
  const d = requireOpenDate(st, dateId);
  const round = d.rounds[roundN - 1];
  if (!round) throw new Error('La ronda no existe.');
  if (roundN !== d.rounds.length) throw new Error('Solo se registra la ronda en curso.');
  const table = round.tables[tableN - 1];
  if (!table) throw new Error('La mesa no existe.');
  if (table.result) throw new Error(`La mesa ${tableN} ya está registrada y no se puede cambiar.`);
  if (d.kind === '2v2' && !isFfaTable(table.seats)) throw new Error('En 2vs2 se registra qué pareja ganó o si hubo empate.');
  const same = order.length === table.seats.length
    && new Set(order).size === order.length
    && order.every((id) => table.seats.includes(id));
  if (!same) throw new Error('El orden debe incluir a cada jugador de la mesa una sola vez.');
  const points = Object.fromEntries(order.map((id, pos) => [id, POINTS[pos]]));
  return { type: 'result', dateId, round: roundN, table: tableN, order: [...order], points };
}

/**
 * Resultado de una mesa 2vs2 (o 1vs1): `winner` es 0 (primera pareja),
 * 1 (segunda) o null (empate).
 */
export function recordTeamResult(st, dateId, roundN, tableN, winner) {
  const d = requireOpenDate(st, dateId);
  if (d.kind !== '2v2') throw new Error('Esta fecha no es 2vs2.');
  const round = d.rounds[roundN - 1];
  if (!round) throw new Error('La ronda no existe.');
  if (roundN !== d.rounds.length) throw new Error('Solo se registra la ronda en curso.');
  const table = round.tables[tableN - 1];
  if (!table) throw new Error('La mesa no existe.');
  if (table.result) throw new Error(`La mesa ${tableN} ya está registrada y no se puede cambiar.`);
  if (isFfaTable(table.seats)) throw new Error('La mesa de 3 es todos contra todos: se registra el orden de llegada.');
  if (winner !== 0 && winner !== 1 && winner !== null) throw new Error('Elige la pareja ganadora o empate.');
  const teams = teamsOf(table.seats);
  const points = {};
  teams.forEach((team, k) => {
    const p = winner === null ? TEAM_POINTS.draw : winner === k ? TEAM_POINTS.win : TEAM_POINTS.lose;
    for (const id of team) points[id] = p;
  });
  return { type: 'result', dateId, round: roundN, table: tableN, winner, points };
}

export function nextRound(st, dateId, attendeeIds, rng = Math.random) {
  const d = requireOpenDate(st, dateId);
  const last = d.rounds[d.rounds.length - 1];
  if (pendingTables(last).length) throw new Error('Hay mesas pendientes por registrar.');
  const playing = new Set(attendeeIds ?? d.attendees);
  if (d.kind === '2v2') {
    // Todas las rondas 2vs2 se sortean; el BYE no repite en la liga.
    const { tables, rest } = drawTeams([...playing], rng, byeCount(st, d.leagueId), leaguePoints(st, d.leagueId), partnersOf(d));
    return { type: 'round-seat', dateId, round: d.rounds.length + 1, tables, rest, ...byeOf(rest), random: true };
  }
  const scope = d.kind === 'liga' ? d.leagueId : d.id;
  // Liga: por la ronda anterior. Casual: por la tabla del día.
  const order = d.kind === 'liga'
    ? roundOrder(st, last, playing, rng)
    : seatingOrder(rank(allRows(st, scope)).filter((r) => playing.has(r.id)), rng);
  return { type: 'round-seat', dateId, round: d.rounds.length + 1, tables: seat(order) };
}

/**
 * Rearma (vuelve a sortear) la ronda 2vs2 en curso con los mismos jugadores,
 * si todavía no tiene ningún resultado. Aplica las mismas reglas que al
 * sentarla: BYE sin repetir y por menos puntos, sin repetir compañero.
 */
export function reseatRound(st, dateId, rng = Math.random) {
  const d = requireOpenDate(st, dateId);
  if (d.kind !== '2v2') throw new Error('Solo se rearman rondas 2vs2.');
  const r = d.rounds.at(-1);
  if (!r) throw new Error('La ronda no existe.');
  if (r.tables.some((t) => t.result)) throw new Error('La ronda ya tiene resultados: no se puede rearmar.');
  const ids = [...r.tables.flatMap((t) => t.seats), ...r.rest];
  // Lo de esta ronda no cuenta: se va a reemplazar.
  const restCount = byeCount(st, d.leagueId);
  const points = leaguePoints(st, d.leagueId);
  for (const id of r.rest) {
    restCount.set(id, restCount.get(id) - 1);
    points.set(id, (points.get(id) ?? 0) - r.byePoints);
  }
  const { tables, rest } = drawTeams(ids, rng, restCount, points, partnersOf(d, d.rounds.length - 1));
  return { type: 'round-reseat', dateId, round: r.n, tables, rest, ...byeOf(rest), random: true };
}

/** Mesas de una ronda en el orden en que terminaron (la primera sellada, primero). */
export function finishOrder(round) {
  return round.tables.filter((t) => t.result).sort((a, b) => a.result.seq - b.result.seq);
}

/**
 * Orden para sentar la siguiente ronda de una fecha de liga: todos los 1.º
 * de la ronda anterior, luego los 2.º, 3.º y 4.º; dentro de cada puesto, en
 * el orden en que terminaron sus mesas. Se corta en mesas en cascada. Quien
 * no juega se salta; quien se suma va al final, por la tabla de la liga.
 */
export function roundOrder(st, round, playing, rng = Math.random) {
  const tables = finishOrder(round);
  const out = [];
  for (let pos = 0; pos < MAX_TABLE; pos++) {
    for (const t of tables) {
      const id = t.result.order[pos];
      if (id && playing.has(id)) out.push(id);
    }
  }
  const seen = new Set(out);
  const d = st.dates.find((x) => x.rounds.includes(round));
  const extra = [...playing].filter((id) => !seen.has(id));
  if (extra.length) {
    const rows = d?.leagueId ? rank(allRows(st, d.leagueId)) : st.players.map((p) => ({ id: p.id, points: 0, wins: 0, played: 0 }));
    out.push(...seatingOrder(rows.filter((r) => extra.includes(r.id)), rng));
  }
  return out;
}

/**
 * (Ya no se usa para sentar: las rondas 2vs2 se sortean.)
 * Orden para la siguiente ronda 2vs2 ("los primeros con los primeros"):
 * todos los ganadores de la ronda anterior, en el orden en que terminaron sus
 * mesas; luego quien tuvo BYE (sin BYE con puntos, va después de todos); luego
 * los demás (perdedores y empates; en la mesa de 3, por puesto); al
 * final quien se suma, por la tabla de la liga 2vs2.
 */
export function teamRoundOrder(st, round, playing, rng = Math.random) {
  const tables = finishOrder(round);
  const out = [];
  const push = (id) => { if (playing.has(id) && !out.includes(id)) out.push(id); };
  for (const t of tables) winnersOf(t).forEach(push);
  if (round.byePoints) round.rest.forEach(push);
  for (const t of tables) (t.result.order ?? t.seats).forEach(push);
  round.rest.forEach(push);
  const extra = [...playing].filter((id) => !out.includes(id));
  if (extra.length) {
    const d = st.dates.find((x) => x.rounds.includes(round));
    out.push(...seatingOrder(rank(allRows(st, d.leagueId)).filter((r) => extra.includes(r.id)), rng));
  }
  return out;
}

/**
 * Cierra un día. Con mesas sin sellar exige `discardPending`: esas mesas no
 * cuentan y quedan anotadas como descartadas.
 */
export function closeDate(st, dateId, { discardPending = false } = {}) {
  const d = requireOpenDate(st, dateId);
  const last = d.rounds[d.rounds.length - 1];
  const pending = last ? pendingTables(last).map((t) => t.n) : [];
  if (pending.length && !discardPending) throw new Error('Hay mesas pendientes por registrar.');
  return { type: 'date-close', dateId, ...(pending.length ? { discarded: pending } : {}) };
}

/**
 * Ajuste manual de puntos (`delta`) y/o partidas ganadas (`wins`) en una liga
 * activa. Al menos uno de los dos debe ser distinto de cero; las ganadas no
 * pueden quedar en negativo.
 */
export function adjust(st, playerId, delta, reason, leagueId = st.activeLeague?.id, wins = 0) {
  if (!st.playerById.has(playerId)) throw new Error('Jugador desconocido.');
  const l = leagueId && st.leagueById.get(leagueId);
  if (!l || l.status !== 'active') throw new Error('Los ajustes se hacen sobre la liga activa.');
  if (!Number.isInteger(delta) || !Number.isInteger(wins)) throw new Error('El ajuste debe ser un número entero.');
  if (delta === 0 && wins === 0) throw new Error('El ajuste debe cambiar los puntos o las partidas ganadas.');
  if (wins < 0) {
    const row = allRows(st, l.id).find((r) => r.id === playerId);
    if ((row?.wins ?? 0) + wins < 0) throw new Error('Las partidas ganadas no pueden quedar en negativo.');
  }
  const why = normalize(String(reason ?? ''));
  if (!why) throw new Error('Escribe el motivo del ajuste.');
  const entry = { type: 'adjust', leagueId: l.id, playerId, delta, reason: why };
  if (wins) entry.wins = wins;
  return entry;
}
