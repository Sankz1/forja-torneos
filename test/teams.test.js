import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  replay, standings, createLeague, addPlayer, openDate, recordResult, recordTeamResult,
  nextRound, closeDate, cancelLeague, teamPlan, seatTeams, teamsOf, prunable,
} from '../src/league.js';

const first = () => 0;
function apply(log, entries) {
  for (const e of [].concat(entries)) log.push({ ...e, seq: log.length + 1, at: '2026-12-10T18:00:00Z' });
  return log;
}
function teams2v2(n, dates = 3) {
  const log = [];
  apply(log, createLeague(replay(log), dates, '', '2v2'));
  for (let i = 1; i <= n; i++) apply(log, addPlayer(replay(log), `J${i}`));
  return log;
}
const ids = (log) => replay(log).players.map((p) => p.id);
const open2v2 = (log, who = ids(log), rng = first) => {
  apply(log, openDate(replay(log), who, rng, '2v2'));
  return replay(log).open['2v2'];
};
const sealAll = (log, d, winner = () => 0) => {
  const r = replay(log).dateById.get(d.id).rounds.at(-1);
  for (const t of r.tables) apply(log, recordTeamResult(replay(log), d.id, r.n, t.n, winner(t)));
};

test('teamPlan: mesas de 4, 1vs1 con 2 sobrantes, descansa 1 con 1 o 3 sobrantes', () => {
  assert.throws(() => teamPlan(3), /al menos 4/);
  assert.deepEqual(teamPlan(4), { teams: 1, duel: false, rest: 0 });
  assert.deepEqual(teamPlan(5), { teams: 1, duel: false, rest: 1 });
  assert.deepEqual(teamPlan(6), { teams: 1, duel: true, rest: 0 });
  assert.deepEqual(teamPlan(7), { teams: 1, duel: true, rest: 1 });
  assert.deepEqual(teamPlan(8), { teams: 2, duel: false, rest: 0 });
  assert.deepEqual(teamPlan(11), { teams: 2, duel: true, rest: 1 });
});

test('seatTeams: corta desde arriba; el 1vs1 va al final; descansa el último con menos descansos', () => {
  const order = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const { tables, rest } = seatTeams(order, first);
  assert.deepEqual(rest, ['g']);
  assert.deepEqual(tables.map((t) => [...t].sort()), [['a', 'b', 'c', 'd'], ['e', 'f']]);
  const again = seatTeams(order, first, new Map([['g', 1]]));
  assert.deepEqual(again.rest, ['f']);
});

test('teamsOf: primera mitad contra segunda mitad', () => {
  assert.deepEqual(teamsOf(['a', 'b', 'c', 'd']), [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(teamsOf(['a', 'b']), [['a'], ['b']]);
});

test('2vs2 necesita una liga 2vs2 activa; convive con la liga normal', () => {
  const log = [];
  for (const n of ['A', 'B', 'C', 'D']) apply(log, addPlayer(replay(log), n));
  assert.throws(() => openDate(replay(log), ids(log), first, '2v2'), /liga 2vs2/);
  apply(log, createLeague(replay(log), 4, ''));
  apply(log, createLeague(replay(log), 2, 'Parejas', '2v2'));
  const st = replay(log);
  assert.equal(st.activeLeague.format, 'ffa');
  assert.equal(st.active2v2.format, '2v2');
  assert.equal(st.active2v2.n, 1);
  assert.equal(st.league.id, st.activeLeague.id);
  assert.throws(() => createLeague(st, 3, '', '2v2'), /2vs2 activa/);
  apply(log, openDate(replay(log), ids(log), first, '2v2'));
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  assert.ok(replay(log).open['2v2'] && replay(log).open.liga);
});

test('puntos individuales: pareja ganadora 4 cada uno, perdedora 2, empate 2 a todos', () => {
  const log = teams2v2(8);
  const d = open2v2(log);
  const [t1, t2] = d.rounds[0].tables;
  apply(log, recordTeamResult(replay(log), d.id, 1, 1, 1));
  apply(log, recordTeamResult(replay(log), d.id, 1, 2, null));
  const st = replay(log);
  const [a, b] = teamsOf(t1.seats);
  const rows = new Map(standings(st, st.active2v2.id).map((r) => [r.id, r]));
  for (const id of b) assert.deepEqual([rows.get(id).points, rows.get(id).wins], [4, 1]);
  for (const id of a) assert.deepEqual([rows.get(id).points, rows.get(id).wins], [2, 0]);
  for (const id of t2.seats) assert.deepEqual([rows.get(id).points, rows.get(id).wins], [2, 0]);
  assert.equal(standings(st).length, 0, 'no toca la tabla de la liga normal');
});

test('1vs1 de sobrantes da los mismos puntos; quien descansa suma 0 y no juega mesa', () => {
  const log = teams2v2(7);
  const d = open2v2(log);
  const r = d.rounds[0];
  assert.equal(r.tables.length, 2);
  assert.equal(r.tables[1].seats.length, 2);
  assert.equal(r.rest.length, 1);
  sealAll(log, d);
  const st = replay(log);
  const rows = new Map(standings(st, st.active2v2.id).map((x) => [x.id, x]));
  const [w, l] = teamsOf(r.tables[1].seats);
  assert.equal(rows.get(w[0]).points, 4);
  assert.equal(rows.get(l[0]).points, 2);
  assert.deepEqual([rows.get(r.rest[0]).points, rows.get(r.rest[0]).played], [0, 0]);
});

test('2vs2 no acepta orden de llegada ni otro valor que 0, 1 o empate', () => {
  const log = teams2v2(4);
  const d = open2v2(log);
  const st = replay(log);
  assert.throws(() => recordResult(st, d.id, 1, 1, d.rounds[0].tables[0].seats), /pareja/);
  assert.throws(() => recordTeamResult(st, d.id, 1, 1, 2), /pareja ganadora/);
  apply(log, recordTeamResult(st, d.id, 1, 1, 0));
  assert.throws(() => recordTeamResult(replay(log), d.id, 1, 1, 1), /no se puede cambiar/);
});

test('ronda 2: los ganadores juntos (por orden de llegada), luego los demás; parejas al azar dentro', () => {
  const log = teams2v2(8);
  const d = open2v2(log);
  const [t1, t2] = d.rounds[0].tables;
  // La mesa 2 termina primero.
  apply(log, recordTeamResult(replay(log), d.id, 1, 2, 0));
  apply(log, recordTeamResult(replay(log), d.id, 1, 1, 1));
  apply(log, nextRound(replay(log), d.id, undefined, first));
  const r2 = replay(log).dateById.get(d.id).rounds[1];
  const winners = [...teamsOf(t2.seats)[0], ...teamsOf(t1.seats)[1]];
  assert.deepEqual([...r2.tables[0].seats].sort(), [...winners].sort());
  assert.equal(r2.rest.length, 0);
});

test('el descanso rota: nadie descansa dos veces antes de que descansen todos', () => {
  const log = teams2v2(5);
  const d = open2v2(log);
  const rested = [];
  for (let k = 0; k < 5; k++) {
    const r = replay(log).dateById.get(d.id).rounds.at(-1);
    rested.push(r.rest[0]);
    sealAll(log, d);
    if (k < 4) apply(log, nextRound(replay(log), d.id, undefined, Math.random));
  }
  assert.equal(new Set(rested).size, 5);
});

test('ronda 1 de cada fecha 2vs2 es sorteo; los puntos se acumulan entre fechas y termina la liga', () => {
  const log = teams2v2(4, 2);
  for (let k = 0; k < 2; k++) {
    const d = open2v2(log);
    sealAll(log, d);
    apply(log, closeDate(replay(log), d.id));
  }
  const st = replay(log);
  const l = st.leagues.find((x) => x.format === '2v2');
  assert.equal(l.status, 'finished');
  assert.equal(st.active2v2, null);
  const total = standings(st, l.id).reduce((s, r) => s + r.points, 0);
  assert.equal(total, 2 * (4 + 4 + 2 + 2));
  assert.throws(() => openDate(st, ids(log), first, '2v2'), /termin/);
});

test('cancelar la liga 2vs2 cierra su fecha abierta y no toca la liga normal', () => {
  const log = teams2v2(4);
  apply(log, createLeague(replay(log), 3, ''));
  open2v2(log);
  const st = replay(log);
  apply(log, cancelLeague(st, st.active2v2.id, 'Lluvia'));
  const after = replay(log);
  assert.equal(after.open['2v2'], null);
  assert.equal(after.activeLeague.status, 'active');
});

test('prunable conserva a quien solo jugó 2vs2', () => {
  const log = teams2v2(4);
  const d = open2v2(log);
  sealAll(log, d);
  const p = d.rounds[0].tables[0].seats[0];
  apply(log, { type: 'player-remove', playerId: p });
  const gone = prunable(log);
  assert.ok(!log.some((e) => e.playerId === p && e.type === 'player-add' && gone.has(e.seq)));
});
