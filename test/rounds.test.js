import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  replay, createLeague, addPlayer, openDate, recordResult, nextRound, roundOrder,
} from '../src/league.js';

const first = () => 0;
function apply(log, entries) {
  for (const e of [].concat(entries)) log.push({ ...e, seq: log.length + 1, at: '2026-12-06T18:00:00Z' });
  return log;
}
function day(n, kind = 'liga') {
  const log = [];
  apply(log, createLeague(replay(log), 8));
  for (let i = 1; i <= n; i++) apply(log, addPlayer(replay(log), `J${i}`));
  apply(log, openDate(replay(log), replay(log).players.map((p) => p.id), first, kind));
  return log;
}
const open = (log, kind = 'liga') => replay(log).open[kind];
// Sella las mesas de la ronda en el orden de mesas dado (orden en que terminan).
function finish(log, tableOrder, kind = 'liga') {
  const d = open(log, kind);
  const r = d.rounds.at(-1);
  for (const n of tableOrder) apply(log, recordResult(replay(log), d.id, r.n, n, r.tables[n - 1].seats));
}

test('league round 2: all firsts by finishing order, then seconds… in cascade (3 tables of 4)', () => {
  const log = day(12);
  const r1 = open(log).rounds[0].tables;
  finish(log, [2, 3, 1]); // termina primero la mesa 2, luego la 3, luego la 1
  const pos = (t, p) => r1[t - 1].seats[p];
  apply(log, nextRound(replay(log), open(log).id));
  const r2 = open(log).rounds[1].tables.map((t) => t.seats);
  assert.deepEqual(r2[0], [pos(2, 0), pos(3, 0), pos(1, 0), pos(2, 1)]);
  assert.deepEqual(r2[1], [pos(3, 1), pos(1, 1), pos(2, 2), pos(3, 2)]);
  assert.deepEqual(r2[2], [pos(1, 2), pos(2, 3), pos(3, 3), pos(1, 3)]);
});

test('league round 2 with 5 tables: the last first heads table 2', () => {
  const log = day(20);
  const r1 = open(log).rounds[0].tables;
  finish(log, [1, 2, 3, 4, 5]);
  apply(log, nextRound(replay(log), open(log).id));
  const r2 = open(log).rounds[1].tables.map((t) => t.seats);
  assert.deepEqual(r2[0], r1.slice(0, 4).map((t) => t.seats[0]));
  assert.equal(r2[1][0], r1[4].seats[0]);
  assert.equal(r2[1][1], r1[0].seats[1]);
});

test('league round 2 with tables of 3 and 4: positions only exist where the table has them', () => {
  const log = day(7); // 4 + 3
  const r1 = open(log).rounds[0].tables;
  finish(log, [2, 1]);
  apply(log, nextRound(replay(log), open(log).id));
  const r2 = open(log).rounds[1].tables.map((t) => t.seats);
  const [a, b] = [r1[0].seats, r1[1].seats]; // a: mesa de 4, b: mesa de 3
  assert.deepEqual(r2[0], [b[0], a[0], b[1], a[1]]);
  assert.deepEqual(r2[1], [b[2], a[2], a[3]]);
});

test('roundOrder skips players who leave and appends players who join', () => {
  const log = day(8);
  const r1 = open(log).rounds[0].tables;
  finish(log, [1, 2]);
  const st = replay(log);
  const leaving = r1[0].seats[0];
  const playing = new Set(st.players.map((p) => p.id));
  playing.delete(leaving);
  const order = roundOrder(st, open(log).rounds[0], playing);
  assert.equal(order.includes(leaving), false);
  assert.equal(order[0], r1[1].seats[0]);
  assert.equal(order.length, 7);
});

test('casual days still seat later rounds by the day table', () => {
  const log = day(8, 'casual');
  finish(log, [2, 1], 'casual');
  const r1 = open(log, 'casual').rounds[0].tables;
  apply(log, nextRound(replay(log), open(log, 'casual').id, undefined, first));
  const r2 = open(log, 'casual').rounds[1].tables.map((t) => t.seats);
  // Por tabla: los dos ganadores (4 pts) primero, sin importar qué mesa terminó antes.
  assert.deepEqual(new Set(r2[0].slice(0, 2)), new Set([r1[0].seats[0], r1[1].seats[0]]));
});
