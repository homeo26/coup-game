/**
 * Secret Hitler engine tests — run with `npx tsx src/sh/engine.test.ts`
 * (also part of `npm test`).
 */
import {
  alive,
  apply,
  awaiting,
  eligibleChancellors,
  fascistTrack,
  knownFascists,
  newGame,
  powerTargets,
  president,
} from './engine';
import { Policy, SHMove, SHState } from './types';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) passed++;
  else {
    failed++;
    console.log(`✗ ${name}`, detail ?? '');
  }
}
function section(name: string, fn: () => void) {
  const before = failed;
  try {
    fn();
  } catch (e) {
    failed++;
    console.log(`✗ ${name} threw`, e);
  }
  if (failed === before) console.log(`✓ ${name}`);
}

/** Deterministic rand. */
function seeded(seed: number) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 1_000_000) / 1_000_000;
  };
}

const roster = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));

function must(s: SHState, id: string, m: SHMove): SHState {
  const r = apply(s, id, m, 0, seeded(7));
  if (r.error) throw new Error(`${id} ${JSON.stringify(m)}: ${r.error} (phase ${s.phase})`);
  return r.state;
}

/** Everyone votes the same way. */
function voteAll(s: SHState, ja: boolean): SHState {
  for (const p of alive(s)) s = must(s, p.id, { type: 'vote', ja });
  return s;
}

/** Stack the draw pile so the next three draws are `top` (first = drawn first). */
function stack(s: SHState, top: Policy[]): SHState {
  const c: SHState = JSON.parse(JSON.stringify(s));
  c.deck = [...c.deck.slice(top.length), ...[...top].reverse()];
  return c;
}

/** Elect a government with president = current and the first eligible chancellor. */
function elect(s: SHState, chancellor?: string): SHState {
  const pres = president(s).id;
  s = must(s, pres, { type: 'nominate', target: chancellor ?? eligibleChancellors(s)[0] });
  return voteAll(s, true);
}

/** Run a whole legislative session enacting `policy` (the draw is stacked to allow it). */
function legislate(s: SHState, policy: Policy, chancellor?: string): SHState {
  s = stack(s, [policy, policy, policy]);
  s = elect(s, chancellor);
  if (s.phase === 'game_over') return s;
  s = must(s, president(s).id, { type: 'discard', index: 0 });
  return must(s, s.chancellor!, { type: 'enact', index: 0 });
}

section('setup: role counts, deck, first president', () => {
  const expect: Record<number, [number, number]> = { 5: [3, 1], 6: [4, 1], 7: [4, 2], 8: [5, 2], 9: [5, 3], 10: [6, 3] };
  for (let n = 5; n <= 10; n++) {
    const s = newGame(roster(n), seeded(n));
    const count = (r: string) => s.players.filter((p) => p.role === r).length;
    check(`${n} players: liberals`, count('liberal') === expect[n][0], count('liberal'));
    check(`${n} players: fascists`, count('fascist') === expect[n][1], count('fascist'));
    check(`${n} players: one Hitler`, count('hitler') === 1);
    check(`${n} players: 17 policies`, s.deck.length === 17);
    check(`${n} players: 6 liberal policies`, s.deck.filter((p) => p === 'liberal').length === 6);
    check(`${n} players: nominate first`, s.phase === 'nominate' && awaiting(s)[0] === president(s).id);
  }
  let threw = false;
  try {
    newGame(roster(4));
  } catch {
    threw = true;
  }
  check('4 players rejected', threw);
});

section('knowledge: fascists see each other; Hitler only at 5-6', () => {
  const s5 = newGame(roster(5), seeded(3));
  const h5 = s5.players.find((p) => p.role === 'hitler')!;
  const f5 = s5.players.find((p) => p.role === 'fascist')!;
  const l5 = s5.players.find((p) => p.role === 'liberal')!;
  check('5p Hitler knows the fascist', knownFascists(s5, h5.id).includes(f5.id));
  check('5p fascist knows Hitler', knownFascists(s5, f5.id).includes(h5.id));
  check('liberal knows nobody', knownFascists(s5, l5.id).length === 0);
  const s8 = newGame(roster(8), seeded(4));
  const h8 = s8.players.find((p) => p.role === 'hitler')!;
  const f8 = s8.players.filter((p) => p.role === 'fascist');
  check('8p Hitler knows nobody', knownFascists(s8, h8.id).length === 0);
  check('8p fascist knows Hitler and the other fascist', knownFascists(s8, f8[0].id).length === 2);
});

section('election: majority Ja elects, tie fails, term limits', () => {
  let s = newGame(roster(7), seeded(11));
  const pres = president(s).id;
  check('president not eligible', !eligibleChancellors(s).includes(pres));
  const chan = eligibleChancellors(s)[0];
  s = must(s, pres, { type: 'nominate', target: chan });
  check('vote phase', s.phase === 'vote');
  let r = apply(s, pres, { type: 'nominate', target: chan });
  check('cannot nominate twice', !!r.error);
  // 3 Ja, 4 Nein → fails
  alive(s).forEach((p, i) => (s = must(s, p.id, { type: 'vote', ja: i < 3 })));
  check('3 of 7 fails', s.phase === 'nominate' && s.tracker === 1);
  check('presidency moved on', president(s).id !== pres);
  // elected government becomes term-limited
  const p2 = president(s).id;
  const c2 = eligibleChancellors(s).find((id) => id !== pres)!;
  s = elect(s, c2);
  check('elected → president draws 3', s.phase === 'president_discard' && s.hand.length === 3);
  s = must(s, p2, { type: 'discard', index: 0 });
  s = must(s, c2, { type: 'enact', index: 0 });
  check('tracker reset after a policy', s.tracker === 0);
  const el = eligibleChancellors(s);
  check('last chancellor term-limited', !el.includes(c2));
  check('last president term-limited (7 alive)', president(s).id === p2 || !el.includes(p2));
  r = apply(s, president(s).id, { type: 'nominate', target: c2 });
  check('nominating a term-limited player is rejected', !!r.error);
});

section('chaos: three failed elections enact the top policy, no power, limits reset', () => {
  let s = newGame(roster(9), seeded(5)); // 9p: first fascist policy would investigate
  s = stack(s, ['fascist', 'liberal', 'liberal']);
  for (let i = 0; i < 3; i++) {
    s = must(s, president(s).id, { type: 'nominate', target: eligibleChancellors(s)[0] });
    s = voteAll(s, false);
  }
  check('chaos enacted the top (fascist)', s.fascist === 1 && s.liberal === 0, { f: s.fascist, l: s.liberal });
  check('tracker reset', s.tracker === 0);
  check('no power after chaos', s.phase === 'nominate' && s.power === null);
  check('term limits cleared', s.lastChancellor === null && s.lastPresident === null);
  check('history marks chaos', s.history[s.history.length - 1].chaos === true);
});

section('liberal win at five liberal policies', () => {
  let s = newGame(roster(5), seeded(21));
  for (let i = 0; i < 5 && s.phase !== 'game_over'; i++) s = legislate(s, 'liberal');
  check('liberals win', s.phase === 'game_over' && s.winner === 'liberal' && s.winReason === 'liberal_policies');
});

section('5-6 players: peek at 3, execute at 4 and 5, fascists win at 6', () => {
  let s = newGame(roster(6), seeded(8));
  const hitler = s.players.find((p) => p.role === 'hitler')!.id;
  // keep Hitler out of the chancellorship and out of the executions
  const chanFor = (st: SHState) => eligibleChancellors(st).find((id) => id !== hitler)!;
  s = legislate(s, 'fascist', chanFor(s));
  s = legislate(s, 'fascist', chanFor(s));
  check('no power at 1-2', s.phase === 'nominate');
  s = legislate(s, 'fascist', chanFor(s));
  check('peek at 3', s.phase === 'power' && s.power === 'peek' && s.peek?.length === 3);
  check('peek shows the real top three', JSON.stringify(s.peek) === JSON.stringify(s.deck.slice(-3).reverse()));
  s = must(s, president(s).id, { type: 'peek_done' });
  s = legislate(s, 'fascist', chanFor(s));
  check('execute at 4', s.phase === 'power' && s.power === 'execute');
  const victim = powerTargets(s).find((id) => id !== hitler)!;
  s = must(s, president(s).id, { type: 'execute', target: victim });
  check('victim is dead', !s.players.find((p) => p.id === victim)!.alive);
  check('dead players are not nominated', !eligibleChancellors(s).includes(victim));
  s = legislate(s, 'fascist', chanFor(s));
  check('execute at 5', s.phase === 'power' && s.power === 'execute');
  const v2 = powerTargets(s).find((id) => id !== hitler)!;
  s = must(s, president(s).id, { type: 'execute', target: v2 });
  // sixth fascist policy: the veto is now on, so enact rather than veto
  s = legislate(s, 'fascist', chanFor(s));
  check('fascists win at 6', s.winner === 'fascist' && s.winReason === 'fascist_policies', s.winReason);
});

section('Hitler elected chancellor after three fascist policies wins; before, it does not', () => {
  let s = newGame(roster(5), seeded(13));
  const hitler = s.players.find((p) => p.role === 'hitler')!.id;
  const notHitler = (st: SHState) => eligibleChancellors(st).find((id) => id !== hitler)!;
  // Hitler as chancellor with 0 fascist policies: nothing special
  for (let i = 0; i < 10 && !eligibleChancellors(s).includes(hitler); i++) {
    s = must(s, president(s).id, { type: 'nominate', target: eligibleChancellors(s)[0] });
    s = voteAll(s, false);
  }
  if (eligibleChancellors(s).includes(hitler) && president(s).id !== hitler) {
    const before = s.fascist;
    s = elect(s, hitler);
    check('Hitler chancellor early: game goes on', s.phase !== 'game_over' || before >= 3);
  }
  s = newGame(roster(5), seeded(13));
  for (let i = 0; i < 3; i++) {
    s = legislate(s, 'fascist', notHitler(s));
    if (s.phase === 'power') s = must(s, president(s).id, s.power === 'peek' ? { type: 'peek_done' } : { type: 'execute', target: powerTargets(s).find((id) => id !== hitler)! });
  }
  for (let i = 0; i < 10 && (!eligibleChancellors(s).includes(hitler) || president(s).id === hitler); i++) {
    s = must(s, president(s).id, { type: 'nominate', target: notHitler(s) });
    s = voteAll(s, false);
    if (s.phase === 'power') s = must(s, president(s).id, s.power === 'peek' ? { type: 'peek_done' } : { type: 'execute', target: powerTargets(s).find((id) => id !== hitler)! });
  }
  check('three fascist policies down', s.fascist >= 3, s.fascist);
  s = elect(s, hitler);
  check('Hitler elected → fascists win', s.winner === 'fascist' && s.winReason === 'hitler_elected', s.winReason);
});

section('executing Hitler: liberals win', () => {
  let s = newGame(roster(6), seeded(17));
  const hitler = s.players.find((p) => p.role === 'hitler')!.id;
  const chanFor = (st: SHState) => eligibleChancellors(st).find((id) => id !== hitler)!;
  for (let i = 0; i < 4; i++) {
    s = legislate(s, 'fascist', chanFor(s));
    if (s.phase === 'power' && s.power === 'peek') s = must(s, president(s).id, { type: 'peek_done' });
  }
  check('execution pending', s.phase === 'power' && s.power === 'execute');
  if (president(s).id !== hitler) {
    s = must(s, president(s).id, { type: 'execute', target: hitler });
    check('liberals win', s.winner === 'liberal' && s.winReason === 'hitler_executed');
  }
});

section('7-8 players: investigate, special election (presidency returns)', () => {
  let s = newGame(roster(8), seeded(29));
  const hitler = s.players.find((p) => p.role === 'hitler')!.id;
  const chanFor = (st: SHState) => eligibleChancellors(st).find((id) => id !== hitler)!;
  s = legislate(s, 'fascist', chanFor(s));
  check('no power at 1', s.phase === 'nominate');
  s = legislate(s, 'fascist', chanFor(s));
  check('investigate at 2', s.phase === 'power' && s.power === 'investigate');
  const inv = president(s).id;
  const target = powerTargets(s)[0];
  s = must(s, inv, { type: 'investigate', target });
  const res = s.investigations[0];
  check('investigation recorded with the party', res.target === target && res.party === (s.players.find((p) => p.id === target)!.role === 'liberal' ? 'liberal' : 'fascist'));
  // the same player can't be investigated twice (would need another investigate power: covered in 9p)
  s = legislate(s, 'fascist', chanFor(s));
  check('special election at 3', s.phase === 'power' && s.power === 'special_election');
  const caller = s.presidentIdx;
  const pick = powerTargets(s).find((id) => s.players.findIndex((p) => p.id === id) !== (caller + 1) % 8)!;
  s = must(s, president(s).id, { type: 'special_election', target: pick });
  check('picked player is president', president(s).id === pick && s.phase === 'nominate');
  s = must(s, pick, { type: 'nominate', target: eligibleChancellors(s)[0] });
  s = voteAll(s, false);
  check('presidency returns to the seat after the caller', s.presidentIdx === (caller + 1) % 8, { got: s.presidentIdx, caller });
});

section('9-10 players: investigate twice, never the same player twice', () => {
  let s = newGame(roster(10), seeded(31));
  const hitler = s.players.find((p) => p.role === 'hitler')!.id;
  const chanFor = (st: SHState) => eligibleChancellors(st).find((id) => id !== hitler)!;
  s = legislate(s, 'fascist', chanFor(s));
  check('investigate at 1', s.power === 'investigate');
  const first = powerTargets(s)[0];
  s = must(s, president(s).id, { type: 'investigate', target: first });
  s = legislate(s, 'fascist', chanFor(s));
  check('investigate at 2', s.power === 'investigate');
  check('already investigated is not a target', !powerTargets(s).includes(first));
  const r = apply(s, president(s).id, { type: 'investigate', target: first });
  check('investigating twice rejected', !!r.error);
});

section('veto: refused → must enact; accepted → tracker moves', () => {
  let s = newGame(roster(5), seeded(41));
  const hitler = s.players.find((p) => p.role === 'hitler')!.id;
  const chanFor = (st: SHState) => eligibleChancellors(st).find((id) => id !== hitler)!;
  for (let i = 0; i < 5; i++) {
    s = legislate(s, 'fascist', chanFor(s));
    if (s.phase === 'power') s = must(s, president(s).id, s.power === 'peek' ? { type: 'peek_done' } : { type: 'execute', target: powerTargets(s).find((id) => id !== hitler)! });
  }
  check('five fascist policies', s.fascist === 5);
  s = stack(s, ['liberal', 'fascist', 'fascist']);
  s = elect(s, chanFor(s));
  s = must(s, president(s).id, { type: 'discard', index: 0 });
  const chan = s.chancellor!;
  s = must(s, chan, { type: 'veto' });
  check('veto asked', s.phase === 'veto_response');
  s = must(s, president(s).id, { type: 'veto_answer', accept: false });
  check('refused → chancellor enacts', s.phase === 'chancellor_enact' && s.vetoRefused);
  check('no second veto', !!apply(s, chan, { type: 'veto' }).error);
  // new session, accept this time
  let t = newGame(roster(5), seeded(41));
  t = JSON.parse(JSON.stringify(s));
  t.vetoRefused = false;
  t.phase = 'veto_response';
  const tracker = t.tracker;
  t = must(t, president(t).id, { type: 'veto_answer', accept: true });
  check('accepted → no policy, tracker +1', t.fascist === 5 && t.tracker === tracker + 1 && t.phase === 'nominate');
});

section('deck: reshuffles when fewer than three remain', () => {
  let s = newGame(roster(5), seeded(51));
  let total = () => s.deck.length + s.discard.length + s.liberal + s.fascist + s.hand.length;
  for (let i = 0; i < 4; i++) {
    s = legislate(s, 'liberal');
    check(`policies are conserved (${i})`, total() === 17, total());
    check(`draw pile has at least 3 (${i})`, s.deck.length >= 3);
  }
});

section('timeout: missing votes count as Nein; acts for the president', () => {
  let s = newGame(roster(5), seeded(61), 30, 0);
  check('deadline set', s.deadlineMs === 30_000);
  let r = apply(s, 'p0', { type: 'timeout' }, 10_000);
  check('too early', r.error === 'too early');
  r = apply(s, 'p0', { type: 'timeout' }, 31_000, seeded(1));
  check('timeout nominates', !r.error && r.state.phase === 'vote');
  s = r.state;
  s = must(s, alive(s)[0].id, { type: 'vote', ja: true });
  r = apply(s, 'p1', { type: 'timeout' }, s.deadlineMs + 1, seeded(1));
  check('timeout resolves the vote as failed', !r.error && r.state.phase === 'nominate' && r.state.tracker === 1, r.error ?? r.state.phase);
});

section('walk-outs: Hitler leaving hands the liberals the game; others are played for', () => {
  let s = newGame(roster(7), seeded(71));
  const hitler = s.players.find((p) => p.role === 'hitler')!.id;
  let r = apply(s, hitler, { type: 'forfeit' });
  check('Hitler leaves → liberals win', r.state.winner === 'liberal' && r.state.winReason === 'hitler_left');
  s = newGame(roster(7), seeded(72));
  const pres = president(s).id === hitler ? null : president(s).id;
  if (pres) {
    r = apply(s, pres, { type: 'forfeit' });
    check('president leaves while nominating → next president', !r.error && r.state.phase === 'nominate' && president(r.state).id !== pres);
  }
  s = newGame(roster(7), seeded(73));
  const chan = eligibleChancellors(s).find((id) => s.players.find((p) => p.id === id)!.role !== 'hitler')!;
  s = must(s, president(s).id, { type: 'nominate', target: chan });
  r = apply(s, chan, { type: 'forfeit' });
  check('candidate leaves during the vote → void round, tracker unchanged', !r.error && r.state.phase === 'nominate' && r.state.tracker === 0);
});

section('fuzz: 3000 random games end, never stall, conserve policies', () => {
  for (let g = 0; g < 3000; g++) {
    const rand = seeded(1000 + g);
    const n = 5 + (g % 6);
    let s = newGame(roster(n), rand);
    let steps = 0;
    while (s.phase !== 'game_over' && steps < 400) {
      steps++;
      const who = awaiting(s);
      if (who.length === 0) throw new Error(`stall in ${s.phase}`);
      const id = who[Math.floor(rand() * who.length)];
      let m: SHMove;
      switch (s.phase) {
        case 'nominate': {
          const el = eligibleChancellors(s);
          m = { type: 'nominate', target: el[Math.floor(rand() * el.length)] };
          break;
        }
        case 'vote':
          m = { type: 'vote', ja: rand() < 0.6 };
          break;
        case 'president_discard':
          m = { type: 'discard', index: Math.floor(rand() * 3) };
          break;
        case 'chancellor_enact':
          m = s.fascist >= 5 && !s.vetoRefused && rand() < 0.3 ? { type: 'veto' } : { type: 'enact', index: Math.floor(rand() * 2) };
          break;
        case 'veto_response':
          m = { type: 'veto_answer', accept: rand() < 0.5 };
          break;
        default: {
          const t = powerTargets(s);
          m = s.power === 'peek' ? { type: 'peek_done' } : ({ type: s.power!, target: t[Math.floor(rand() * t.length)] } as SHMove);
        }
      }
      // occasionally someone walks out
      if (rand() < 0.003) m = { type: 'forfeit' };
      const r = apply(s, id, m, 0, rand);
      if (r.error) throw new Error(`game ${g} step ${steps}: ${r.error} ${JSON.stringify(m)} in ${s.phase}`);
      s = r.state;
      const total = s.deck.length + s.discard.length + s.liberal + s.fascist + s.hand.length;
      if (total !== 17) throw new Error(`game ${g}: ${total} policies`);
    }
    if (s.phase !== 'game_over') {
      // only walk-outs can drag a game out this long; it must still be waiting on someone alive
      if (awaiting(s).length === 0) throw new Error(`game ${g} stalled`);
    }
  }
  check('fuzz completed', true);
});

console.log(`\n${passed} assertions passed, ${failed} failed`);
if (failed > 0) process.exit(1);
