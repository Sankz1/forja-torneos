import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  replay, standings, createLeague, extendLeague, cancelLeague, purgeLeague,
  addPlayer, openDate, recordResult, closeDate, adjust,
} from '../src/league.js';

const first = () => 0;
function apply(log, entries) {
  for (const e of [].concat(entries)) log.push({ ...e, seq: log.length + 1, at: '2026-12-06T18:00:00Z' });
  return log;
}
function base(n = 6) {
  const log = [];
  apply(log, createLeague(replay(log), 3));
  for (const name of 'ABCDEFGH'.slice(0, n)) apply(log, addPlayer(replay(log), name));
  return log;
}
const ids = (log) => replay(log).players.map((p) => p.id);
const sealAll = (log, d, roundN = 1) => {
  for (const t of replay(log).dateById.get(d.id).rounds[roundN - 1].tables) {
    apply(log, recordResult(replay(log), d.id, roundN, t.n, t.seats));
  }
};

test('a league date and a casual day can be open at the same time; one of each kind', () => {
  const log = base();
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  apply(log, openDate(replay(log), ids(log), first, 'casual'));
  const st = replay(log);
  assert.equal(st.open.liga.kind, 'liga');
  assert.equal(st.open.casual.kind, 'casual');
  assert.throws(() => openDate(st, ids(log), first, 'liga'), /abierta/i);
  assert.throws(() => openDate(st, ids(log), first, 'casual'), /abierto/i);
});

test('closing a date early discards pending tables and records them', () => {
  const log = base(8);
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  let st = replay(log);
  const d = st.open.liga;
  const [t1] = d.rounds[0].tables;
  apply(log, recordResult(st, d.id, 1, 1, t1.seats));
  st = replay(log);
  assert.throws(() => closeDate(st, d.id), /pendiente/i);
  apply(log, closeDate(st, d.id, { discardPending: true }));
  st = replay(log);
  const closed = st.dateById.get(d.id);
  assert.equal(closed.closed, true);
  assert.deepEqual(closed.discarded, [2]);
  assert.equal(st.open.liga, null);
  assert.equal(standings(st).reduce((s, r) => s + r.points, 0), 4 + 3 + 2 + 1);
});

test('cancel league: archived, no champion, open league date closed, new league allowed', () => {
  const log = base();
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  let st = replay(log);
  assert.throws(() => createLeague(st, 4), /activa/i);
  apply(log, cancelLeague(st, st.activeLeague.id, 'Se fue la luz'));
  st = replay(log);
  const l1 = st.leagues[0];
  assert.equal(l1.status, 'cancelled');
  assert.equal(l1.cancelReason, 'Se fue la luz');
  assert.equal(st.activeLeague, null);
  assert.equal(st.open.liga, null);
  assert.throws(() => openDate(st, ids(log), first, 'liga'), /liga/i);
  apply(log, createLeague(st, 5));
  st = replay(log);
  assert.equal(st.activeLeague.id, 'l2');
  assert.equal(st.activeLeague.n, 2);
  assert.ok(standings(st, 'l2').every((r) => r.points === 0));
});

test('cancel requires a reason; only an active league can be cancelled', () => {
  const log = base();
  const st = replay(log);
  assert.throws(() => cancelLeague(st, 'l1', '  '), /motivo/i);
  apply(log, cancelLeague(st, 'l1', 'x'));
  assert.throws(() => cancelLeague(replay(log), 'l1', 'x'), /activa/i);
});

test('points and adjustments are scoped per league', () => {
  const log = base();
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  sealAll(log, replay(log).open.liga);
  apply(log, adjust(replay(log), 'p1', 5, 'bono'));
  apply(log, closeDate(replay(log), replay(log).open.liga.id));
  apply(log, cancelLeague(replay(log), 'l1', 'fin'));
  apply(log, createLeague(replay(log), 2));
  const st = replay(log);
  assert.ok(standings(st, 'l1').some((r) => r.points > 0));
  assert.ok(standings(st, 'l2').every((r) => r.points === 0 && r.adjust === 0));
  assert.throws(() => adjust(replay([...log.slice(0, 7)].concat()), 'p1', 1, 'x', 'l9'));
});

test('extendLeague only grows the active league', () => {
  const log = base();
  assert.throws(() => extendLeague(replay(log), 'l1', 2));
  apply(log, extendLeague(replay(log), 'l1', 6));
  assert.equal(replay(log).activeLeague.dates, 6);
});

test('purgeLeague removes the league and everything in it, keeps players and casual days, renumbers seq', () => {
  const log = base();
  apply(log, openDate(replay(log), ids(log), first, 'casual'));
  sealAll(log, replay(log).open.casual);
  apply(log, closeDate(replay(log), replay(log).open.casual.id));
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  sealAll(log, replay(log).open.liga);
  apply(log, adjust(replay(log), 'p2', -1, 'tarde'));
  const out = purgeLeague(log, 'l1');
  out.forEach((e, i) => assert.equal(e.seq, i + 1));
  const st = replay(out);
  assert.equal(st.leagues.length, 0);
  assert.equal(st.players.length, 6);
  assert.equal(st.dates.length, 1);
  assert.equal(st.dates[0].kind, 'casual');
  assert.equal(st.adjustments.length, 0);
});

test('legacy logs: league-setup becomes league l1 and later setups extend it', () => {
  const log = [];
  apply(log, [{ type: 'league-setup', dates: 3 }, { type: 'player-add', playerId: 'p1', name: 'A' }, { type: 'league-setup', dates: 5 }]);
  const st = replay(log);
  assert.equal(st.leagues.length, 1);
  assert.equal(st.activeLeague.id, 'l1');
  assert.equal(st.activeLeague.dates, 5);
});
