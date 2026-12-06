import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  tableSizes, seat, POINTS, replay, standings, movement,
  addPlayer, openDate, recordResult, nextRound, closeDate, adjust, createLeague,
} from '../src/league.js';

const fixedRng = () => 0; // deterministic shuffle

function apply(log, entries) {
  for (const e of [].concat(entries)) log.push({ ...e, seq: log.length + 1, at: '2026-12-06T18:00:00Z' });
  return log;
}

function league(names) {
  const log = [];
  apply(log, createLeague(replay(log), 99));
  for (const n of names) apply(log, addPlayer(replay(log), n));
  return log;
}

test('table sizes prefer 4 and fill with 3, never 5', () => {
  assert.deepEqual(tableSizes(3), [3]);
  assert.deepEqual(tableSizes(4), [4]);
  assert.deepEqual(tableSizes(6), [3, 3]);
  assert.deepEqual(tableSizes(7), [4, 3]);
  assert.deepEqual(tableSizes(8), [4, 4]);
  assert.deepEqual(tableSizes(9), [3, 3, 3]);
  assert.deepEqual(tableSizes(10), [4, 3, 3]);
  assert.deepEqual(tableSizes(11), [4, 4, 3]);
  assert.deepEqual(tableSizes(13), [4, 3, 3, 3]);
  for (let n = 6; n <= 40; n++) {
    const s = tableSizes(n);
    assert.equal(s.reduce((a, b) => a + b, 0), n);
    assert.ok(s.every((x) => x === 3 || x === 4), `n=${n}`);
  }
  assert.throws(() => tableSizes(5));
  assert.throws(() => tableSizes(2));
});

test('seat fills tables in order', () => {
  assert.deepEqual(seat(['a', 'b', 'c', 'd', 'e', 'f', 'g']), [['a', 'b', 'c', 'd'], ['e', 'f', 'g']]);
});

test('points by position: 4/3/2/1, tables of 3 award 4/3/2', () => {
  assert.deepEqual(POINTS, [4, 3, 2, 1]);
});

test('addPlayer rejects empty and duplicate names', () => {
  const log = league(['Camila']);
  assert.throws(() => addPlayer(replay(log), '  '), /nombre/i);
  assert.throws(() => addPlayer(replay(log), 'camila '), /existe/i);
});

test('openDate needs at least 3 players and not 5', () => {
  const log = league(['A', 'B', 'C', 'D', 'E']);
  const ids = replay(log).players.map((p) => p.id);
  assert.throws(() => openDate(replay(log), ids, fixedRng));
  assert.throws(() => openDate(replay(log), ids.slice(0, 2), fixedRng));
});

test('full date flow: random round 1, results, round 2 seated by standings', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  const ids = replay(log).players.map((p) => p.id);
  apply(log, openDate(replay(log), ids, fixedRng));
  let st = replay(log);
  const date = st.currentDate;
  assert.equal(date.rounds.length, 1);
  const r1 = date.rounds[0];
  assert.deepEqual(r1.tables.map((t) => t.seats.length), [4, 3]);
  assert.deepEqual(r1.tables.flatMap((t) => t.seats).sort(), [...ids].sort());

  // cannot open next round while tables are pending
  assert.throws(() => nextRound(st, date.id), /pendiente/i);

  const [t1, t2] = r1.tables;
  apply(log, recordResult(st, date.id, 1, 1, [...t1.seats].reverse()));
  st = replay(log);
  // results are immutable
  assert.throws(() => recordResult(st, date.id, 1, 1, t1.seats), /registrad/i);
  // order must be exactly the table's players
  assert.throws(() => recordResult(st, date.id, 1, 2, [t2.seats[0], t2.seats[0], t2.seats[1]]));
  apply(log, recordResult(st, date.id, 1, 2, t2.seats));
  st = replay(log);

  const table = standings(st);
  const pts = Object.fromEntries(table.map((r) => [r.id, r.points]));
  assert.equal(pts[t1.seats[3]], 4);
  assert.equal(pts[t1.seats[0]], 1);
  assert.equal(pts[t2.seats[0]], 4);
  assert.equal(pts[t2.seats[2]], 2);

  apply(log, nextRound(st, date.id));
  st = replay(log);
  const r2 = st.currentDate.rounds[1];
  const byId = new Map(standings(st).map((r) => [r.id, r]));
  const seated = r2.tables.flatMap((t) => t.seats).map((id) => byId.get(id));
  for (let i = 1; i < seated.length; i++) {
    const [p, q] = [seated[i - 1], seated[i]];
    assert.ok(p.points > q.points || (p.points === q.points && p.wins >= q.wins));
  }
});

test('standings tiebreak: points, then wins, then name', () => {
  const log = league(['Zoe', 'Ana', 'Beto', 'Caro', 'Dani', 'Eli']);
  const ids = replay(log).players.map((p) => p.id);
  apply(log, openDate(replay(log), ids, fixedRng));
  let st = replay(log);
  const [t1, t2] = st.currentDate.rounds[0].tables;
  apply(log, recordResult(st, st.currentDate.id, 1, 1, t1.seats));
  st = replay(log);
  apply(log, recordResult(st, st.currentDate.id, 1, 2, t2.seats));
  st = replay(log);
  const rows = standings(st);
  // two players with 4, two with 3, two with 2: ties broken by name
  assert.deepEqual(rows.map((r) => r.points), [4, 4, 3, 3, 2, 2]);
  for (let i = 0; i < rows.length; i += 2) assert.ok(rows[i].name.localeCompare(rows[i + 1].name, 'es') < 0);
  assert.equal(rows[0].rank, 1);
});

test('adjustments add a logged entry and need a reason', () => {
  const log = league(['A', 'B', 'C']);
  const [a] = replay(log).players;
  assert.throws(() => adjust(replay(log), a.id, 2, ''), /motivo/i);
  assert.throws(() => adjust(replay(log), a.id, 0, 'x'));
  assert.throws(() => adjust(replay(log), a.id, 1.5, 'x'));
  apply(log, adjust(replay(log), a.id, -2, 'Llegó tarde'));
  const row = standings(replay(log)).find((r) => r.id === a.id);
  assert.equal(row.points, -2);
  assert.equal(replay(log).adjustments.length, 1);
});

test('closeDate requires every table recorded; points accumulate across dates', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F']);
  const ids = replay(log).players.map((p) => p.id);
  for (let d = 0; d < 2; d++) {
    apply(log, openDate(replay(log), ids, fixedRng));
    let st = replay(log);
    assert.throws(() => openDate(st, ids, fixedRng), /abierta/i);
    assert.throws(() => closeDate(st, st.currentDate.id), /pendiente/i);
    for (const t of st.currentDate.rounds[0].tables) {
      apply(log, recordResult(replay(log), st.currentDate.id, 1, t.n, t.seats));
    }
    st = replay(log);
    apply(log, closeDate(st, st.currentDate.id));
  }
  const st = replay(log);
  assert.equal(st.currentDate, null);
  assert.equal(st.dates.length, 2);
  const total = standings(st).reduce((s, r) => s + r.points, 0);
  assert.equal(total, 2 * 2 * (4 + 3 + 2));
});

test('movement compares with standings before the latest round', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F']);
  const ids = replay(log).players.map((p) => p.id);
  apply(log, openDate(replay(log), ids, fixedRng));
  let st = replay(log);
  for (const t of st.currentDate.rounds[0].tables) apply(log, recordResult(replay(log), st.currentDate.id, 1, t.n, t.seats));
  st = replay(log);
  apply(log, nextRound(st, st.currentDate.id));
  st = replay(log);
  for (const t of st.currentDate.rounds[1].tables) apply(log, recordResult(replay(log), st.currentDate.id, 2, t.n, [...t.seats].reverse()));
  const mv = movement(log);
  assert.equal(Object.keys(mv).length, 6);
  assert.ok(Object.values(mv).some((v) => v !== 0));
});

test('replay ignores nothing: log is append-only and seq is preserved', () => {
  const log = league(['A', 'B', 'C']);
  const st = replay(log);
  assert.equal(st.entries.length, 4);
  assert.deepEqual(st.entries.map((e) => e.seq), [1, 2, 3, 4]);
});

test('movement still shows the last results after the next round is seated', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F']);
  const ids = replay(log).players.map((p) => p.id);
  apply(log, openDate(replay(log), ids, fixedRng));
  let st = replay(log);
  for (const t of st.currentDate.rounds[0].tables) apply(log, recordResult(replay(log), st.currentDate.id, 1, t.n, t.seats));
  st = replay(log);
  apply(log, nextRound(st, st.currentDate.id));
  st = replay(log);
  for (const t of st.currentDate.rounds[1].tables) apply(log, recordResult(replay(log), st.currentDate.id, 2, t.n, [...t.seats].reverse()));
  const afterResults = movement(log);
  apply(log, nextRound(replay(log), replay(log).currentDate.id));
  assert.deepEqual(movement(log), afterResults);
});
