/**
 * freshEntries: new log entries between two states, including after the log cap.
 * Run with `npx tsx src/logDiff.test.ts` (part of `npm test`).
 */
import { apply, newGame } from './engine/engine';
import { GameState, LOG_CAP, Move } from './engine/types';
import { Entry, freshEntries } from './logDiff';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) passed++;
  else {
    failed++;
    console.log(`✗ ${name}`, detail ?? '');
  }
}

const e = (key: string, a?: string): Entry => (a ? { key, params: { a } } : { key });

check('empty previous log: everything is new', freshEntries([], [e('x'), e('y')]).length === 2);
check('nothing new', freshEntries([e('x'), e('y')], [e('x'), e('y')]).length === 0);
check('appended', JSON.stringify(freshEntries([e('x')], [e('x'), e('y'), e('z')])) === JSON.stringify([e('y'), e('z')]));
// a full log: one entry drops off the front as one arrives
const full = Array.from({ length: LOG_CAP }, (_, i) => e('k', `p${i}`));
const shifted = [...full.slice(1), e('k', 'new')];
check('capped log: the new entry is found', JSON.stringify(freshEntries(full, shifted)) === JSON.stringify([e('k', 'new')]));
const shifted3 = [...full.slice(3), e('a'), e('b'), e('c')];
check('capped log: three at once', freshEntries(full, shifted3).length === 3);
// identical consecutive entries (the same player taking Income twice) still count
const same1 = [...full.slice(0, -1), e('logIncome', 'Rami')];
const same2 = [...same1.slice(1), e('logIncome', 'Rami')];
check('capped log: a repeated entry counts', freshEntries(same1, same2).length === 1);
check('new game: the whole new log', freshEntries(full, [e('logDeal')]).length === 1);

// A real long game: every state's new entries, added up, match the entries the engine wrote.
let g: GameState = newGame([1, 2, 3, 4, 5, 6].map((i) => ({ id: `p${i}`, name: `P${i}` })), () => 0.42);
let total = 0;
let missed = 0;
let wrongTail = 0;
let pastCap = 0;
for (let step = 0; step < 4000 && g.phase !== 'game_over'; step++) {
  const who =
    g.phase === 'action'
      ? g.players[g.turn].id
      : g.phase === 'lose_card'
        ? g.lossQueue[0].playerId
        : g.phase === 'exchange'
          ? g.players[g.turn].id
          : g.players.find((p) => p.cards.some((c) => !c.revealed) && p.id !== g.players[g.turn].id)?.id ?? g.players[g.turn].id;
  const me = g.players.find((p) => p.id === who)!;
  let m: Move;
  if (g.phase === 'action') m = me.coins >= 7 ? { type: 'declare', action: 'coup', target: g.players.find((p) => p.id !== who && p.cards.some((c) => !c.revealed))!.id } : { type: 'declare', action: 'income' };
  else if (g.phase === 'lose_card') m = { type: 'lose', cardIndex: me.cards.findIndex((c) => !c.revealed) };
  else m = { type: 'pass' };
  const r = apply(g, who, m);
  if (r.error) continue;
  const prev = g.log;
  const cur = r.state.log;
  const fresh = freshEntries(prev, cur);
  total += fresh.length;
  if (prev.length === LOG_CAP) pastCap++;
  const changed =
    cur.length !== prev.length || JSON.stringify(cur[cur.length - 1]) !== JSON.stringify(prev[prev.length - 1]);
  if (changed && fresh.length === 0) missed++;
  if (JSON.stringify(fresh) !== JSON.stringify(cur.slice(cur.length - fresh.length))) wrongTail++;
  g = r.state;
}
check('long game passed the cap', total > LOG_CAP && pastCap >= 10, { total, pastCap });
check('no move that logged something was missed', missed === 0, missed);
check('the new entries are always the tail of the log', wrongTail === 0, wrongTail);

console.log(`\n${passed} assertions passed, ${failed} failed`);
if (failed > 0) process.exit(1);
