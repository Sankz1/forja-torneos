import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  replay, standings, movement, setupLeague, addPlayer, openDate, recordResult,
  nextRound, closeDate, seatingOrder,
} from '../src/league.js';

const first = () => 0;
function apply(log, entries) {
  for (const e of [].concat(entries)) log.push({ ...e, seq: log.length + 1, at: '2026-12-06T18:00:00Z' });
  return log;
}
function league(names, dates = 3) {
  const log = [];
  apply(log, setupLeague(replay(log), dates));
  for (const n of names) apply(log, addPlayer(replay(log), n));
  return log;
}
const ids = (log) => replay(log).players.map((p) => p.id);
function playDate(log, kind, order = (s) => s, rng = first) {
  apply(log, openDate(replay(log), ids(log), rng, kind));
  const d = replay(log).currentDate;
  for (const t of d.rounds[0].tables) apply(log, recordResult(replay(log), d.id, 1, t.n, order(t.seats)));
  apply(log, closeDate(replay(log), d.id));
  return replay(log).dates.at(-1);
}

test('setupLeague: positive integer, only grows, never below played dates', () => {
  const log = [];
  assert.throws(() => setupLeague(replay(log), 0));
  assert.throws(() => setupLeague(replay(log), 2.5));
  apply(log, setupLeague(replay(log), 4));
  assert.equal(replay(log).league.dates, 4);
  assert.throws(() => setupLeague(replay(log), 3), /menos/i);
  apply(log, setupLeague(replay(log), 6));
  assert.equal(replay(log).league.dates, 6);
});

test('league ends after X league dates; casual days do not consume dates', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F'], 2);
  playDate(log, 'liga');
  playDate(log, 'casual');
  let st = replay(log);
  assert.equal(st.league.played, 1);
  assert.equal(st.league.finished, false);
  const d2 = playDate(log, 'liga');
  assert.equal(d2.leagueN, 2);
  st = replay(log);
  assert.equal(st.league.finished, true);
  assert.throws(() => openDate(st, ids(log), first, 'liga'), /termin/i);
  assert.doesNotThrow(() => openDate(st, ids(log), first, 'casual'));
});

test('casual points stay in the day table and never reach the league table', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F']);
  const casual = playDate(log, 'casual');
  const st = replay(log);
  assert.ok(standings(st).every((r) => r.points === 0));
  const day = standings(st, casual.id);
  assert.equal(day.reduce((s, r) => s + r.points, 0), 2 * (4 + 3 + 2));
  assert.equal(casual.casualN, undefined);
});

test('round 1 of the first league date is random; later league dates seat round 1 by the league table', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
  playDate(log, 'liga', (s) => [...s].reverse());
  const st = replay(log);
  apply(log, openDate(st, ids(log), first, 'liga'));
  const r1 = replay(log).currentDate.rounds[0];
  const table = standings(replay(log));
  // ties broken by wins first, then a draw inside each tie group
  const seated = r1.tables.flatMap((t) => t.seats);
  const byPts = (id) => table.find((r) => r.id === id);
  for (let i = 1; i < seated.length; i++) {
    const a = byPts(seated[i - 1]);
    const b = byPts(seated[i]);
    assert.ok(a.points > b.points || (a.points === b.points && a.wins >= b.wins), `order broken at ${i}`);
  }
});

test('casual day round 1 is random even after league dates', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F']);
  playDate(log, 'liga');
  const order = ['p6', 'p5', 'p4', 'p3', 'p2', 'p1'];
  let k = 0;
  const rng = () => [0.99, 0, 0.5, 0.2, 0.7][k++ % 5];
  apply(log, openDate(replay(log), order, rng, 'casual'));
  const seated = replay(log).currentDate.rounds[0].tables.flatMap((t) => t.seats);
  const leagueOrder = standings(replay(log)).map((r) => r.id);
  assert.notDeepEqual(seated, leagueOrder);
});

test('seatingOrder: tie at the cut is decided by wins; the loser heads the next table', () => {
  const rows = [
    { id: 'a', points: 15, wins: 3 }, { id: 'b', points: 13, wins: 2 }, { id: 'c', points: 12, wins: 2 },
    { id: 'd', points: 10, wins: 1 }, { id: 'e', points: 10, wins: 2 }, { id: 'f', points: 9, wins: 0 },
    { id: 'g', points: 8, wins: 0 }, { id: 'h', points: 7, wins: 0 },
  ];
  const order = seatingOrder(rows, first);
  assert.deepEqual(order.slice(0, 5), ['a', 'b', 'c', 'e', 'd']);
});

test('seatingOrder: full tie (points and wins) is drawn at random', () => {
  const rows = ['a', 'b', 'c', 'd'].map((id) => ({ id, points: 5, wins: 1 }));
  const seen = new Set();
  for (const seed of [0, 0.3, 0.6, 0.99]) seen.add(seatingOrder(rows, () => seed).join(''));
  assert.ok(seen.size > 1);
});

test('standings share the rank on a full tie', () => {
  const log = league(['Zoe', 'Ana', 'Beto', 'Caro', 'Dani', 'Eli']);
  const st = replay(log);
  assert.ok(standings(st).every((r) => r.rank === 1));
});

test('movement is scoped: casual results do not move the league table', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F']);
  playDate(log, 'liga', (s) => [...s].reverse());
  const before = movement(log);
  playDate(log, 'casual');
  assert.deepEqual(movement(log), before);
});

test('logs without league setup or date kind still replay as league dates', () => {
  const log = [];
  apply(log, addPlayer(replay(log), 'A'));
  apply(log, addPlayer(replay(log), 'B'));
  apply(log, addPlayer(replay(log), 'C'));
  log.push({ type: 'date-open', dateId: 'd1', n: 1, attendees: ['p1', 'p2', 'p3'], seq: 4, at: 'x' });
  const st = replay(log);
  assert.equal(st.currentDate.kind, 'liga');
  assert.equal(st.league.dates, null);
});

test('seatingOrder: players with no league tables go to the last tables, even below negative points', () => {
  const rows = [
    { id: 'a', points: 6, wins: 1, played: 2 }, { id: 'new1', points: 0, wins: 0, played: 0 },
    { id: 'b', points: -1, wins: 0, played: 2 }, { id: 'c', points: 3, wins: 0, played: 2 },
    { id: 'new2', points: 0, wins: 0, played: 0 }, { id: 'd', points: 2, wins: 0, played: 1 },
  ];
  const order = seatingOrder(rows, first);
  assert.deepEqual(order.slice(0, 4), ['a', 'c', 'd', 'b']);
  assert.deepEqual(order.slice(4).sort(), ['new1', 'new2']);
});

test('a player added mid-league is seated in the last table of the next league date', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  playDate(log, 'liga');
  apply(log, addPlayer(replay(log), 'Nuevo'));
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  const tables = replay(log).currentDate.rounds[0].tables;
  assert.ok(tables.at(-1).seats.includes('p8'));
});

test('movement is zero after the first round of a scope (no previous table)', () => {
  const log = league(['A', 'B', 'C', 'D', 'E', 'F']);
  playDate(log, 'liga', (s) => [...s].reverse());
  assert.ok(Object.values(movement(log)).every((v) => v === 0));
  const casual = playDate(log, 'casual');
  assert.ok(Object.values(movement(log, casual.id)).every((v) => v === 0));
});
