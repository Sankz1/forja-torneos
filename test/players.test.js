import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  replay, standings, createLeague, addPlayer, renamePlayer, removePlayer, openDate, recordResult, closeDate, prunable,
} from '../src/league.js';

const first = () => 0;
function apply(log, entries) {
  for (const e of [].concat(entries)) log.push({ ...e, seq: log.length + 1, at: '2026-12-06T18:00:00Z' });
  return log;
}
function base(n = 7) {
  const log = [];
  apply(log, createLeague(replay(log), 4));
  for (const name of 'ABCDEFGH'.slice(0, n)) apply(log, addPlayer(replay(log), name));
  return log;
}
const sealAll = (log, d) => {
  for (const t of replay(log).dateById.get(d.id).rounds.at(-1).tables) apply(log, recordResult(replay(log), d.id, d.rounds.length, t.n, t.seats));
};

test('rename changes the name everywhere and keeps names unique', () => {
  const log = base();
  apply(log, renamePlayer(replay(log), 'p1', '  Ana  María '));
  const st = replay(log);
  assert.equal(st.playerById.get('p1').name, 'Ana María');
  assert.throws(() => renamePlayer(st, 'p2', 'ana maría'), /Ya existe/);
  assert.throws(() => renamePlayer(st, 'p2', '  '), /nombre/);
  apply(log, addPlayer(replay(log), 'A')); // el nombre viejo queda libre
  assert.equal(replay(log).players.filter((p) => !p.removed).length, 8);
});

test('removing a player who never played deletes them completely (prunable)', () => {
  const log = base();
  apply(log, removePlayer(replay(log), 'p7'));
  const st = replay(log);
  assert.equal(st.playerById.get('p7').removed, true);
  assert.equal(st.players.filter((p) => !p.removed).length, 6);
  const seqs = prunable(log);
  const kept = log.filter((e) => !seqs.has(e.seq)).map((e, i) => ({ ...e, seq: i + 1 }));
  assert.equal(replay(kept).players.length, 6);
  apply(log, addPlayer(replay(log), 'G')); // el nombre queda libre
});

test('removing a player who played keeps their results but they cannot be seated again', () => {
  const log = base(6);
  const ids = replay(log).players.map((p) => p.id);
  apply(log, openDate(replay(log), ids, first, 'liga'));
  let d = replay(log).open.liga;
  assert.throws(() => removePlayer(replay(log), d.rounds[0].tables[0].seats[0]), /mesa en juego/);
  sealAll(log, d);
  apply(log, closeDate(replay(log), d.id));
  const gone = 'p1';
  apply(log, removePlayer(replay(log), gone));
  const st = replay(log);
  assert.ok(standings(st).some((r) => r.id === gone));
  assert.equal(prunable(log).size, 0);
  assert.throws(() => openDate(st, ids, first, 'liga'), /eliminado/);
});
