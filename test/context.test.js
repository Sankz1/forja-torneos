import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  replay, standings, createLeague, extendLeague, cancelLeague, deleteLeague, nextRound,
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

test('deleteLeague hides the league and everything in it; players and casual days stay', () => {
  const log = base();
  apply(log, openDate(replay(log), ids(log), first, 'casual'));
  sealAll(log, replay(log).open.casual);
  apply(log, closeDate(replay(log), replay(log).open.casual.id));
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  sealAll(log, replay(log).open.liga);
  apply(log, adjust(replay(log), 'p2', -1, 'tarde'));
  apply(log, deleteLeague(replay(log), 'l1'));
  const st = replay(log);
  assert.equal(st.leagues.length, 0);
  assert.equal(st.players.length, 6);
  assert.equal(st.dates.length, 1);
  assert.equal(st.dates[0].kind, 'casual');
  assert.equal(st.adjustments.length, 0);
  assert.equal(st.open.liga, null);
  // Una liga nueva tras borrar no queda oculta aunque reciba el mismo id.
  apply(log, createLeague(replay(log), 4));
  assert.equal(replay(log).activeLeague.dates, 4);
});

test('league table lists only players who took part in the league', () => {
  const log = base(8);
  apply(log, openDate(replay(log), ids(log).slice(0, 6), first, 'liga'));
  sealAll(log, replay(log).open.liga);
  apply(log, adjust(replay(log), 'p8', 2, 'bono'));
  const names = standings(replay(log)).map((r) => r.id).sort();
  assert.deepEqual(names, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p8']);
});

test('casual table lists only that day players; casual days have no number', () => {
  const log = base(8);
  apply(log, openDate(replay(log), ids(log).slice(0, 6), first, 'casual'));
  const d = replay(log).open.casual;
  assert.equal(standings(replay(log), d.id).length, 6);
  assert.equal(d.casualN, undefined);
});

test('newcomers still get seated in a league day even though they are not on the table yet', () => {
  const log = base(8);
  apply(log, openDate(replay(log), ids(log).slice(0, 6), first, 'liga'));
  sealAll(log, replay(log).open.liga);
  apply(log, closeDate(replay(log), replay(log).open.liga.id));
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  const seats = replay(log).open.liga.rounds[0].tables.flat().flatMap((t) => t.seats);
  assert.equal(seats.length, 8);
  assert.ok(replay(log).open.liga.rounds[0].tables.at(-1).seats.includes('p8'));
});

test('replay tolerates entries that collide when two organizers write at once', () => {
  const log = base(8);
  const st0 = replay(log);
  const a = openDate(st0, ids(log), first, 'liga');
  const b = openDate(st0, ids(log), () => 0.99, 'liga');
  apply(log, a);
  apply(log, b.map((e) => ({ ...e, dateId: 'dX' })));
  let st = replay(log);
  assert.equal(st.dates.length, 1);
  const d = st.open.liga;
  const t = d.rounds[0].tables[0];
  const r1 = recordResult(st, d.id, 1, 1, t.seats);
  const r2 = recordResult(st, d.id, 1, 1, [...t.seats].reverse());
  apply(log, [r1, r2]);
  st = replay(log);
  assert.deepEqual(st.open.liga.rounds[0].tables[0].result.order, t.seats);
  apply(log, { type: 'player-add', playerId: 'p1', name: 'Duplicado' });
  apply(log, { type: 'result', dateId: 'nada', round: 1, table: 1, order: [], points: {} });
  st = replay(log);
  assert.equal(st.players.length, 8);
});

test('legacy logs: league-setup becomes league l1 and later setups extend it', () => {
  const log = [];
  apply(log, [{ type: 'league-setup', dates: 3 }, { type: 'player-add', playerId: 'p1', name: 'A' }, { type: 'league-setup', dates: 5 }]);
  const st = replay(log);
  assert.equal(st.leagues.length, 1);
  assert.equal(st.activeLeague.id, 'l1');
  assert.equal(st.activeLeague.dates, 5);
});

test('deleting a second league works after an earlier league was deleted', () => {
  const log = base();
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  sealAll(log, replay(log).open.liga);
  apply(log, deleteLeague(replay(log), 'l1'));
  apply(log, createLeague(replay(log), 6));
  const l2 = replay(log).activeLeague.id;
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  sealAll(log, replay(log).open.liga);
  apply(log, closeDate(replay(log), replay(log).open.liga.id));
  apply(log, deleteLeague(replay(log), l2));
  let st = replay(log);
  assert.equal(st.leagues.length, 0);
  assert.equal(st.dates.length, 0);
  assert.equal(st.activeLeague, null);
  apply(log, createLeague(st, 2));
  st = replay(log);
  assert.equal(st.leagues.length, 1);
  assert.equal(st.activeLeague.dates, 2);
  assert.equal(st.activeLeague.n, 1);
});

test('prunable: hidden league entries, delete markers and replaced casual days', async () => {
  const { prunable } = await import('../src/league.js');
  const log = base();
  apply(log, openDate(replay(log), ids(log), first, 'casual'));
  sealAll(log, replay(log).open.casual);
  apply(log, closeDate(replay(log), replay(log).open.casual.id));
  const oldCasual = replay(log).lastCasual.id;
  apply(log, openDate(replay(log), ids(log), first, 'liga'));
  sealAll(log, replay(log).open.liga);
  apply(log, closeDate(replay(log), replay(log).open.liga.id));
  apply(log, deleteLeague(replay(log), 'l1'));
  apply(log, openDate(replay(log), ids(log), first, 'casual'));
  const seqs = prunable(log);
  const kept = log.filter((e) => !seqs.has(e.seq));
  // Quedan: jugadores y el día casual actual.
  assert.ok(kept.every((e) => e.type === 'player-add' || e.dateId === replay(log).lastCasual.id));
  assert.ok(!kept.some((e) => e.dateId === oldCasual));
  const st = replay(kept.map((e, i) => ({ ...e, seq: i + 1 })));
  assert.equal(st.players.length, 6);
  assert.equal(st.leagues.length, 0);
  assert.equal(st.dates.length, 1);
  assert.ok(st.open.casual);
});

test('createLeague stores an optional custom name', () => {
  const log = [];
  const push = (e) => log.push({ ...e, seq: log.length + 1, at: new Date(2026, 0, log.length + 1).toISOString() });
  push(createLeague(replay(log), 4, '  Liga   Commander 2da edición '));
  assert.equal(replay(log).activeLeague.name, 'Liga Commander 2da edición');
  assert.throws(() => createLeague(replay([]), 4, 'x'.repeat(41)), /40/);
  const plain = createLeague(replay([]), 4, '   ');
  assert.equal(plain.name, undefined);
  assert.equal(replay([{ ...plain, seq: 1, at: '2026-01-01' }]).activeLeague.name, null);
});
