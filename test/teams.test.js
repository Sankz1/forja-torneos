import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  replay, standings, createLeague, addPlayer, openDate, recordResult, recordTeamResult, adjust,
  nextRound, closeDate, cancelLeague, teamPlan, seatTeams, teamsOf, prunable, teamRoundOrder, reseatRound, partnersOf,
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

test('teamPlan: mesas de 4, 1vs1 con 2 sobrantes, todos contra todos con 3, descansa 1 con 1', () => {
  assert.throws(() => teamPlan(2), /al menos 3/);
  assert.deepEqual(teamPlan(3), { teams: 0, duel: false, ffa: true, rest: 0 });
  assert.deepEqual(teamPlan(4), { teams: 1, duel: false, ffa: false, rest: 0 });
  assert.deepEqual(teamPlan(5), { teams: 1, duel: false, ffa: false, rest: 1 });
  assert.deepEqual(teamPlan(6), { teams: 1, duel: true, ffa: false, rest: 0 });
  assert.deepEqual(teamPlan(7), { teams: 1, duel: false, ffa: true, rest: 0 });
  assert.deepEqual(teamPlan(8), { teams: 2, duel: false, ffa: false, rest: 0 });
  assert.deepEqual(teamPlan(11), { teams: 2, duel: false, ffa: true, rest: 0 });
});

test('seatTeams: corta desde arriba; 1vs1 o mesa de 3 al final; descansa el último con menos descansos', () => {
  const seven = seatTeams(['a', 'b', 'c', 'd', 'e', 'f', 'g'], first);
  assert.deepEqual(seven.rest, []);
  assert.deepEqual(seven.tables.map((t) => [...t].sort()), [['a', 'b', 'c', 'd'], ['e', 'f', 'g']]);
  const six = seatTeams(['a', 'b', 'c', 'd', 'e', 'f'], first);
  assert.deepEqual(six.tables.map((t) => [...t].sort()), [['a', 'b', 'c', 'd'], ['e', 'f']]);
  const order = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(seatTeams(order, first).rest, ['e']);
  assert.deepEqual(seatTeams(order, first, new Map([['e', 1]])).rest, ['d']);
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

test('puntos individuales: pareja ganadora 4 cada uno, perdedora 1, empate 2 a todos', () => {
  const log = teams2v2(8);
  const d = open2v2(log);
  const [t1, t2] = d.rounds[0].tables;
  apply(log, recordTeamResult(replay(log), d.id, 1, 1, 1));
  apply(log, recordTeamResult(replay(log), d.id, 1, 2, null));
  const st = replay(log);
  const [a, b] = teamsOf(t1.seats);
  const rows = new Map(standings(st, st.active2v2.id).map((r) => [r.id, r]));
  for (const id of b) assert.deepEqual([rows.get(id).points, rows.get(id).wins], [4, 1]);
  for (const id of a) assert.deepEqual([rows.get(id).points, rows.get(id).wins], [1, 0]);
  for (const id of t2.seats) assert.deepEqual([rows.get(id).points, rows.get(id).wins], [2, 0]);
  assert.equal(standings(st).length, 0, 'no toca la tabla de la liga normal');
});

test('1vs1 de sobrantes da los mismos puntos', () => {
  const log = teams2v2(6);
  const d = open2v2(log);
  const r = d.rounds[0];
  assert.equal(r.tables.length, 2);
  assert.equal(r.tables[1].seats.length, 2);
  assert.equal(r.rest.length, 0);
  sealAll(log, d);
  const st = replay(log);
  const rows = new Map(standings(st, st.active2v2.id).map((x) => [x.id, x]));
  const [w, l] = teamsOf(r.tables[1].seats);
  assert.equal(rows.get(w[0]).points, 4);
  assert.equal(rows.get(l[0]).points, 1);
});

test('si sobra 1 queda en BYE: suma 4 como partida ganada, sin jugar mesa', () => {
  const log = teams2v2(5);
  const d = open2v2(log);
  const r = d.rounds[0];
  assert.deepEqual([r.tables.length, r.rest.length, r.byePoints], [1, 1, 4]);
  assert.ok(!r.tables[0].seats.includes(r.rest[0]));
  const st = replay(log);
  const row = standings(st, st.active2v2.id).find((x) => x.id === r.rest[0]);
  assert.deepEqual([row.points, row.wins, row.played], [4, 1, 1]);
});

test('BYE registrado antes del cambio (sin byePoints) sigue sumando 0', () => {
  const log = teams2v2(5);
  const st0 = replay(log);
  const who = ids(log);
  apply(log, { type: 'date-open', dateId: 'dx', n: 1, kind: '2v2', leagueId: st0.active2v2.id, attendees: who });
  apply(log, { type: 'round-seat', dateId: 'dx', round: 1, tables: [who.slice(0, 4)], rest: [who[4]] });
  const st = replay(log);
  const row = standings(st, st.active2v2.id).find((x) => x.id === who[4]);
  assert.deepEqual([row.points, row.played], [0, 0]);
});

test('por la ronda anterior: quien tuvo BYE va después de los ganadores y antes de los perdedores', () => {
  const log = teams2v2(9);
  const d = open2v2(log);
  const r1 = d.rounds[0];
  apply(log, recordTeamResult(replay(log), d.id, 1, 1, 0));
  apply(log, recordTeamResult(replay(log), d.id, 1, 2, 0));
  const order = teamRoundOrder(replay(log), replay(log).dateById.get(d.id).rounds[0], new Set(ids(log)), first);
  const winners = [...teamsOf(r1.tables[0].seats)[0], ...teamsOf(r1.tables[1].seats)[0]];
  assert.deepEqual(order.slice(0, 4).sort(), [...winners].sort());
  assert.equal(order[4], r1.rest[0]);
});

test('con 3 sobrantes: mesa todos contra todos con orden de llegada y puntos 4, 3, 2', () => {
  const log = teams2v2(7);
  const d = open2v2(log);
  const r = d.rounds[0];
  assert.equal(r.rest.length, 0);
  const ffa = r.tables[1];
  assert.equal(ffa.seats.length, 3);
  assert.throws(() => recordTeamResult(replay(log), d.id, 1, 2, 0), /orden de llegada/);
  const order = [ffa.seats[2], ffa.seats[0], ffa.seats[1]];
  apply(log, recordResult(replay(log), d.id, 1, 2, order));
  apply(log, recordTeamResult(replay(log), d.id, 1, 1, 0));
  const st = replay(log);
  const rows = new Map(standings(st, st.active2v2.id).map((x) => [x.id, x]));
  assert.deepEqual(order.map((id) => rows.get(id).points), [4, 3, 2]);
  assert.deepEqual(order.map((id) => rows.get(id).wins), [1, 0, 0]);
  // Por la ronda anterior: la mesa de 3 terminó primero, así que su ganador va en la primera mesa.
  const next = teamRoundOrder(replay(log), replay(log).dateById.get(d.id).rounds[0], new Set(ids(log)), first);
  assert.equal(next[0], order[0]);
  apply(log, nextRound(replay(log), d.id, undefined, first));
  const r2 = replay(log).dateById.get(d.id).rounds[1];
  assert.deepEqual(r2.tables.map((t) => t.seats.length), [4, 3]);
});

test('con 3 jugadores en total se juega una sola mesa todos contra todos', () => {
  const log = teams2v2(3);
  const d = open2v2(log);
  assert.deepEqual(d.rounds[0].tables.map((t) => t.seats.length), [3]);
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

test('ronda 2 es sorteo: no depende de quién ganó la ronda 1', () => {
  const round2 = (winner) => {
    const log = teams2v2(8);
    const d = open2v2(log);
    sealAll(log, d, () => winner);
    apply(log, nextRound(replay(log), d.id, undefined, first));
    return replay(log).dateById.get(d.id).rounds[1];
  };
  const a = round2(0);
  const b = round2(1);
  assert.deepEqual(a.tables, b.tables);
});

test('ronda 3 y siguientes también son sorteo: no dependen de quién ganó', () => {
  const round3 = (winner) => {
    const log = teams2v2(8);
    const d = open2v2(log);
    sealAll(log, d, () => winner);
    apply(log, nextRound(replay(log), d.id, undefined, first));
    sealAll(log, d, () => winner);
    apply(log, nextRound(replay(log), d.id, undefined, first));
    return replay(log).dateById.get(d.id).rounds[2];
  };
  assert.deepEqual(round3(0).tables, round3(1).tables);
});

test('el BYE no se repite entre fechas: quien ya lo tuvo en la liga no vuelve a tenerlo', () => {
  const log = teams2v2(5, 5);
  const rested = [];
  for (let k = 0; k < 5; k++) {
    const d = open2v2(log, ids(log), Math.random);
    rested.push(replay(log).dateById.get(d.id).rounds[0].rest[0]);
    sealAll(log, d);
    apply(log, closeDate(replay(log), d.id));
  }
  assert.equal(new Set(rested).size, 5);
});

test('el BYE no se repite mezclando rondas y fechas', () => {
  const log = teams2v2(9, 3);
  const rested = [];
  for (let k = 0; k < 3; k++) {
    const d = open2v2(log, ids(log), Math.random);
    for (let r = 0; r < 3; r++) {
      rested.push(replay(log).dateById.get(d.id).rounds.at(-1).rest[0]);
      sealAll(log, d);
      if (r < 2) apply(log, nextRound(replay(log), d.id, undefined, Math.random));
    }
    apply(log, closeDate(replay(log), d.id));
  }
  assert.equal(new Set(rested).size, 9);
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
  assert.equal(total, 2 * (4 + 4 + 1 + 1));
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

test('ajuste de victorias: suma partidas ganadas, con o sin puntos', () => {
  const log = teams2v2(4);
  const d = open2v2(log);
  sealAll(log, d);
  const st = replay(log);
  const l = st.active2v2.id;
  const p = d.rounds[0].tables[0].seats[0];
  assert.throws(() => adjust(st, p, 0, 'x', l, 0), /puntos o las partidas/);
  assert.throws(() => adjust(st, p, 0, 'x', l, -5), /negativo/);
  const e = adjust(st, p, 0, 'Se anotó mal la mesa 1', l, 1);
  assert.deepEqual([e.delta, e.wins], [0, 1]);
  apply(log, e);
  apply(log, adjust(replay(log), p, 3, 'bono', l));
  const row = standings(replay(log), l).find((r) => r.id === p);
  assert.deepEqual([row.points, row.wins, row.adjust, row.adjustWins], [4 + 3, 2, 3, 1]);
});

test('el BYE va a quien menos puntos tiene entre los que nunca lo tuvieron', () => {
  const order = ['a', 'b', 'c', 'd', 'e'];
  const pts = new Map([['a', 9], ['b', 1], ['c', 5], ['d', 7], ['e', 3]]);
  assert.deepEqual(seatTeams(order, first, new Map(), pts).rest, ['b']);
  assert.deepEqual(seatTeams(order, first, new Map([['b', 1]]), pts).rest, ['e']);
  // En la app: tras la ronda 1, el BYE de la ronda 2 es el de menos puntos sin BYE.
  const log = teams2v2(5);
  const d = open2v2(log);
  sealAll(log, d);
  apply(log, nextRound(replay(log), d.id, undefined, Math.random));
  const st = replay(log);
  const r2 = st.dateById.get(d.id).rounds[1];
  const rows = standings(replay(log.filter((e) => !(e.type === 'round-seat' && e.round === 2))), st.active2v2.id);
  const before = new Map(rows.map((r) => [r.id, r.points]));
  const r1rest = d.rounds[0].rest[0];
  const low = Math.min(...[...before].filter(([id]) => id !== r1rest).map(([, p]) => p));
  assert.equal(before.get(r2.rest[0]), low);
  assert.notEqual(r2.rest[0], r1rest);
});

const pairsOf = (r) => r.tables.filter((t) => t.seats.length === 4).flatMap((t) => teamsOf(t.seats).map((p) => [...p].sort().join('|')));

test('en una fecha nadie repite compañero de pareja', () => {
  for (let k = 0; k < 20; k++) {
    const log = teams2v2(13);
    const d = open2v2(log, ids(log), Math.random);
    for (let r = 0; r < 4; r++) {
      sealAll(log, d);
      apply(log, nextRound(replay(log), d.id, undefined, Math.random));
    }
    const all = replay(log).dateById.get(d.id).rounds.flatMap(pairsOf);
    assert.equal(new Set(all).size, all.length, 'pareja repetida');
  }
});

test('la pareja sí puede repetirse en otra fecha (la regla es por fecha)', () => {
  const log = teams2v2(4);
  const d = open2v2(log);
  sealAll(log, d);
  apply(log, closeDate(replay(log), d.id));
  const d2 = open2v2(log);
  assert.equal(partnersOf(replay(log).dateById.get(d2.id), 0).size, 0);
});

test('rearmar ronda: sorteo nuevo con los mismos jugadores, solo sin resultados', () => {
  const log = teams2v2(13);
  const d = open2v2(log, ids(log), Math.random);
  sealAll(log, d);
  apply(log, nextRound(replay(log), d.id, undefined, Math.random));
  const before = replay(log).dateById.get(d.id).rounds[1];
  const who = (r) => [...r.tables.flatMap((t) => t.seats), ...r.rest].sort();
  apply(log, reseatRound(replay(log), d.id, Math.random));
  const after = replay(log).dateById.get(d.id).rounds[1];
  assert.deepEqual(who(after), who(before));
  assert.equal(after.reseats, 1);
  assert.equal(replay(log).dateById.get(d.id).rounds.length, 2);
  // BYE: no repite al de la ronda 1 y sigue siendo de quien menos puntos tiene.
  assert.notEqual(after.rest[0], d.rounds[0].rest[0]);
  // Parejas: no repite las de la ronda 1.
  const r1 = new Set(pairsOf(replay(log).dateById.get(d.id).rounds[0]));
  assert.ok(pairsOf(after).every((p) => !r1.has(p)));
  // Con un resultado ya no se puede.
  apply(log, recordTeamResult(replay(log), d.id, 2, 1, 0));
  assert.throws(() => reseatRound(replay(log), d.id), /resultados/);
});

test('rearmar no cuenta el BYE de la ronda que se reemplaza', () => {
  const log = teams2v2(5);
  const d = open2v2(log, ids(log), first);
  const was = d.rounds[0].rest[0];
  for (let k = 0; k < 5; k++) apply(log, reseatRound(replay(log), d.id, Math.random));
  const st = replay(log);
  const now = st.dateById.get(d.id).rounds[0].rest[0];
  const rows = new Map(standings(st, st.active2v2.id).map((r) => [r.id, r.points]));
  assert.equal(rows.get(now), 4, 'el BYE actual suma 4');
  if (now !== was) assert.equal(rows.get(was), 0, 'el BYE reemplazado ya no suma');
  assert.equal([...rows.values()].reduce((x, y) => x + y, 0), 4);
});
