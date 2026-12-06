// Datos de ejemplo para ?demo: una liga ficticia, nunca se guarda.
import { replay, setupLeague, addPlayer, openDate, recordResult, closeDate, nextRound } from './league.js';

const NAMES = [
  'Camila Restrepo', 'Andrés Mejía', 'Valentina Soto', 'Julián Parra', 'Sergio Torres',
  'Laura Gómez', 'Mateo Rincón', 'Daniela Cárdenas', 'Felipe Ortiz', 'Natalia Cruz', 'Tomás Vélez',
];

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function demoLog() {
  const rng = mulberry32(7);
  const log = [];
  let at = Date.parse('2026-11-08T15:00:00-05:00');
  const push = (entries) => {
    for (const e of [].concat(entries)) { at += 7 * 60 * 1000; log.push({ ...e, seq: log.length + 1, at: new Date(at).toISOString() }); }
  };
  push(setupLeague(replay(log), 8));
  for (const n of NAMES) push(addPlayer(replay(log), n));
  const ids = replay(log).players.map((p) => p.id);

  const playRound = (dateId, roundN) => {
    const st = replay(log);
    const round = st.dates.find((d) => d.id === dateId).rounds[roundN - 1];
    for (const t of round.tables) {
      push(recordResult(replay(log), dateId, roundN, t.n, [...t.seats].sort(() => rng() - 0.5)));
    }
  };

  // Fecha 1 y 2 completas, de dos rondas.
  for (let d = 0; d < 2; d++) {
    const attending = ids.filter((_, i) => !(d === 1 && i === 9));
    push(openDate(replay(log), attending, rng));
    const dateId = replay(log).currentDate.id;
    playRound(dateId, 1);
    push(nextRound(replay(log), dateId));
    playRound(dateId, 2);
    push(closeDate(replay(log), dateId));
    at += 6 * 24 * 3600 * 1000;
  }
  // Un día casual entre fechas de liga.
  push(openDate(replay(log), ids.slice(0, 7), rng, 'casual'));
  const casualId = replay(log).currentDate.id;
  playRound(casualId, 1);
  push(closeDate(replay(log), casualId));
  // Fecha 3 en curso: ronda 1 jugada, ronda 2 con una mesa registrada.
  push(openDate(replay(log), ids, rng));
  const dateId = replay(log).currentDate.id;
  playRound(dateId, 1);
  push(nextRound(replay(log), dateId));
  const r2 = replay(log).currentDate.rounds[1];
  const last = r2.tables[r2.tables.length - 1];
  push(recordResult(replay(log), dateId, 2, last.n, [...last.seats].reverse()));
  push({ type: 'adjust', playerId: ids[4], delta: -1, reason: 'Llegó tarde a la ronda 1' });
  return log;
}
