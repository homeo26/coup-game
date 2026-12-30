/**
 * Secret Hitler bot tests — run with `npx tsx src/sh/ai.test.ts`.
 */
import { decideSHBot } from './ai';
import {
  apply,
  awaiting,
  eligibleChancellors,
  knownFascists,
  newGame,
  powerTargets,
} from './engine';
import { Party, Policy, SHMove, SHRole, SHState, WinReason } from './types';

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

// The bots roll Math.random for noise; keep every run reproducible.
Math.random = seeded(20261230);

const roster = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `bot-${i + 1}`, name: `Bot ${i + 1}` }));

const roleOf = (s: SHState, id: string) => s.players.find((p) => p.id === id)!.role;

/** A table with fixed roles (bot-1 first) and any state overrides. */
function table(roles: SHRole[], patch: Partial<SHState> = {}): SHState {
  const s = newGame(roster(roles.length), seeded(roles.length));
  s.players.forEach((p, i) => (p.role = roles[i]));
  return { ...s, ...patch };
}

/** Roles for n players: liberals first, then fascists, Hitler last. */
function rolesFor(n: number): SHRole[] {
  const team = Math.floor((n - 1) / 2);
  return [
    ...Array<SHRole>(n - team).fill('liberal'),
    ...Array<SHRole>(team - 1).fill('fascist'),
    'hitler',
  ];
}

/** Run `fn` many times with fresh noise; returns the decisions. */
function sample(times: number, fn: () => SHMove | null): (SHMove | null)[] {
  return Array.from({ length: times }, (_, k) => {
    Math.random = seeded(9000 + k);
    return fn();
  });
}

/* ------------------------------------------------------------------ */
/* All-bot games                                                       */
/* ------------------------------------------------------------------ */

interface Outcome {
  n: number;
  winner: Party | null;
  reason: WinReason | null;
}

const GAMES_PER_COUNT = 400;
const STEP_CAP = 1500;
const outcomes: Outcome[] = [];
const problems = {
  rejected: [] as string[],
  nullForAwaited: [] as string[],
  movedOutOfTurn: [] as string[],
  stalled: [] as string[],
  selfExecute: [] as string[],
  hitlerExecutedByTeam: [] as string[],
  liberalPassedFascist: [] as string[],
  liberalEnactedFascist: [] as string[],
  badVeto: [] as string[],
  leaked: [] as string[],
};

/** Scramble what `viewer` can't know: deck, discard, others' investigations, hidden roles. */
function scramble(s: SHState, viewer: string, rand: () => number): SHState {
  const c: SHState = JSON.parse(JSON.stringify(s));
  const shuffle = <T,>(xs: T[]) => {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
  };
  shuffle(c.deck);
  shuffle(c.discard);
  for (const inv of c.investigations) {
    if (inv.by !== viewer) inv.party = inv.party === 'liberal' ? 'fascist' : 'liberal';
  }
  if (knownFascists(s, viewer).length === 0) {
    const mine = new Set(s.investigations.filter((i) => i.by === viewer).map((i) => i.target));
    const hidden = c.players.filter((p) => p.id !== viewer && !mine.has(p.id));
    const roles = hidden.map((p) => p.role);
    shuffle(roles);
    hidden.forEach((p, i) => (p.role = roles[i]));
  }
  return c;
}

function playGame(n: number, seed: number) {
  const rand = seeded(seed);
  const tag = `${n}p seed ${seed}`;
  let s = newGame(roster(n), rand);
  let steps = 0;
  while (s.phase !== 'game_over') {
    if (++steps > STEP_CAP) {
      problems.stalled.push(`${tag}: no end after ${STEP_CAP} steps (${s.phase})`);
      return;
    }
    const who = awaiting(s);
    if (who.length === 0) {
      problems.stalled.push(`${tag}: nobody awaited in ${s.phase}`);
      return;
    }
    for (const p of s.players) {
      if (!who.includes(p.id) && decideSHBot(s, p.id) !== null) {
        problems.movedOutOfTurn.push(`${tag}: ${p.id} in ${s.phase}`);
      }
    }
    const id = who[Math.floor(rand() * who.length)];
    // Information check: the same noise on a scrambled copy must give the same move.
    if (steps % 7 === 0) {
      const noise = Math.floor(rand() * 1e9);
      Math.random = seeded(noise);
      const real = JSON.stringify(decideSHBot(s, id));
      Math.random = seeded(noise);
      const blind = JSON.stringify(decideSHBot(scramble(s, id, rand), id));
      if (real !== blind) problems.leaked.push(`${tag}: ${id} ${s.phase} ${real} vs ${blind}`);
    }
    const m = decideSHBot(s, id);
    if (!m) {
      problems.nullForAwaited.push(`${tag}: ${id} in ${s.phase}`);
      return;
    }
    const role = roleOf(s, id);
    if (m.type === 'execute') {
      if (m.target === id) problems.selfExecute.push(`${tag}: ${id}`);
      if (role === 'fascist' && roleOf(s, m.target) === 'hitler') {
        problems.hitlerExecutedByTeam.push(`${tag}: ${id}`);
      }
    }
    if (role === 'liberal' && m.type === 'discard' && s.hand.includes('fascist')) {
      if (s.hand[m.index] !== 'fascist') problems.liberalPassedFascist.push(`${tag}: ${s.hand}`);
    }
    if (role === 'liberal' && m.type === 'enact' && s.hand.includes('liberal')) {
      if (s.hand[m.index] !== 'liberal') problems.liberalEnactedFascist.push(`${tag}: ${s.hand}`);
    }
    if (m.type === 'veto') {
      const hates: Policy = role === 'liberal' ? 'fascist' : 'liberal';
      if (!s.hand.every((c) => c === hates)) problems.badVeto.push(`${tag}: ${role} ${s.hand}`);
    }
    const r = apply(s, id, m, 0, rand);
    if (r.error) {
      problems.rejected.push(`${tag}: ${id} ${JSON.stringify(m)} in ${s.phase}: ${r.error}`);
      return;
    }
    s = r.state;
  }
  outcomes.push({ n, winner: s.winner, reason: s.winReason });
}

section('legality: all-bot games across 5-10 players', () => {
  for (let n = 5; n <= 10; n++) {
    for (let g = 0; g < GAMES_PER_COUNT; g++) playGame(n, 1 + n * 100_000 + g);
  }
  const total = 6 * GAMES_PER_COUNT;
  check(`${total} games finished`, outcomes.length === total, outcomes.length);
  for (const [name, list] of Object.entries(problems)) {
    check(`no ${name}`, list.length === 0, list.slice(0, 3));
  }
});

/* ------------------------------------------------------------------ */
/* Sanity of play                                                      */
/* ------------------------------------------------------------------ */

const R5 = rolesFor(5); // bot-1..3 liberal, bot-4 fascist, bot-5 Hitler

section('liberal President discards a fascist from [F, F, L] in any order', () => {
  const hands: Policy[][] = [
    ['fascist', 'fascist', 'liberal'],
    ['fascist', 'liberal', 'fascist'],
    ['liberal', 'fascist', 'fascist'],
  ];
  for (const hand of hands) {
    const s = table(R5, { phase: 'president_discard', presidentIdx: 0, chancellor: 'bot-2', hand });
    const moves = sample(100, () => decideSHBot(s, 'bot-1'));
    const ok = moves.every((m) => m?.type === 'discard' && hand[m.index] === 'fascist');
    check(`discard a fascist from ${hand}`, ok, moves[0]);
  }
});

section('liberal Chancellor enacts liberal from [F, L], even with the veto on', () => {
  for (const fascist of [0, 3, 5]) {
    for (const hand of [['fascist', 'liberal'], ['liberal', 'fascist']] as Policy[][]) {
      const s = table(R5, {
        phase: 'chancellor_enact',
        presidentIdx: 0,
        chancellor: 'bot-2',
        hand,
        fascist,
      });
      const moves = sample(100, () => decideSHBot(s, 'bot-2'));
      const ok = moves.every((m) => m?.type === 'enact' && hand[m.index] === 'liberal');
      check(`enact liberal from ${hand} at ${fascist} fascist`, ok, moves[0]);
    }
  }
});

section('fascist Chancellor usually enacts fascist from [F, L] once 3+ fascist are down', () => {
  for (const fascist of [3, 4]) {
    const hand: Policy[] = ['liberal', 'fascist'];
    const s = table(R5, {
      phase: 'chancellor_enact',
      presidentIdx: 0,
      chancellor: 'bot-4',
      hand,
      fascist,
    });
    const moves = sample(200, () => decideSHBot(s, 'bot-4'));
    const share = moves.filter((m) => m?.type === 'enact' && hand[m.index] === 'fascist').length;
    check(`enacts fascist at ${fascist} fascist (${share}/200)`, share >= 180, share);
  }
});

section('fascist President nominates Hitler in the zone when eligible', () => {
  for (let n = 5; n <= 10; n++) {
    const roles = rolesFor(n);
    const pres = roles.indexOf('fascist');
    const hitler = `bot-${n}`;
    const s = table(roles, { phase: 'nominate', presidentIdx: pres, fascist: 3 });
    const moves = sample(50, () => decideSHBot(s, `bot-${pres + 1}`));
    const ok = moves.every((m) => m?.type === 'nominate' && m.target === hitler);
    check(`${n}p nominates Hitler`, ok, moves[0]);
    const limited = { ...s, lastChancellor: hitler };
    const m = decideSHBot(limited, `bot-${pres + 1}`);
    const legal = m?.type === 'nominate' && eligibleChancellors(limited).includes(m.target);
    check(`${n}p term-limited Hitler: still a legal nomination`, legal, m);
  }
});

section('Hitler votes Ja on its own nomination in the zone', () => {
  const s = table(R5, { phase: 'vote', presidentIdx: 3, chancellor: 'bot-5', fascist: 3 });
  const moves = sample(50, () => decideSHBot(s, 'bot-5'));
  check('Ja', moves.every((m) => m?.type === 'vote' && m.ja), moves[0]);
});

section('liberal votes Nein on a Chancellor it investigated as fascist', () => {
  const roles = rolesFor(7); // bot-1..4 liberal, bot-5/6 fascist, bot-7 Hitler
  for (const tracker of [0, 2]) {
    const s = table(roles, {
      phase: 'vote',
      presidentIdx: 1,
      chancellor: 'bot-5',
      tracker,
      investigations: [{ by: 'bot-1', target: 'bot-5', party: 'fascist' }],
    });
    const moves = sample(100, () => decideSHBot(s, 'bot-1'));
    check(`Nein at tracker ${tracker}`, moves.every((m) => m?.type === 'vote' && !m.ja), moves[0]);
    const fresh = { ...s, investigations: [] };
    const baseline = sample(100, () => decideSHBot(fresh, 'bot-1'));
    const ja = baseline.every((m) => m?.type === 'vote' && m.ja);
    check(`without it: Ja at tracker ${tracker}`, ja, baseline[0]);
  }
});

section('liberal votes Nein on an uncleared, suspect Chancellor in the zone', () => {
  // bot-2 and bot-4 enacted two fascist policies together; three are down.
  const gov = (policy: Policy) => ({
    president: 'bot-2',
    chancellor: 'bot-4',
    votes: {},
    elected: true,
    policy,
  });
  const s = table(R5, {
    phase: 'vote',
    presidentIdx: 2,
    chancellor: 'bot-4',
    fascist: 3,
    history: [gov('fascist'), gov('fascist')],
  });
  const moves = sample(100, () => decideSHBot(s, 'bot-1'));
  check('Nein', moves.every((m) => m?.type === 'vote' && !m.ja), moves[0]);
});

section('vetoes: proposed and accepted only against the other side', () => {
  const FF: Policy[] = ['fascist', 'fascist'];
  const LL: Policy[] = ['liberal', 'liberal'];
  const enact = (chancellor: string, hand: Policy[]) =>
    table(R5, { phase: 'chancellor_enact', presidentIdx: 0, chancellor, hand, fascist: 5 });
  check('liberal vetoes [F, F]', decideSHBot(enact('bot-2', FF), 'bot-2')?.type === 'veto');
  check('liberal enacts [L, L]', decideSHBot(enact('bot-2', LL), 'bot-2')?.type === 'enact');
  check('fascist vetoes [L, L]', decideSHBot(enact('bot-4', LL), 'bot-4')?.type === 'veto');
  check('fascist enacts [F, F]', decideSHBot(enact('bot-4', FF), 'bot-4')?.type === 'enact');
  const refused = { ...enact('bot-4', LL), vetoRefused: true };
  check('no veto once refused', decideSHBot(refused, 'bot-4')?.type === 'enact');
  const answer = (presidentIdx: number, hand: Policy[]) =>
    table(R5, { phase: 'veto_response', presidentIdx, chancellor: 'bot-2', hand, fascist: 5 });
  const accept = (m: SHMove | null) => m?.type === 'veto_answer' && m.accept;
  const LF: Policy[] = ['liberal', 'fascist'];
  check('liberal accepts [F, F]', accept(decideSHBot(answer(0, FF), 'bot-1')));
  check('liberal refuses when it passed a liberal', !accept(decideSHBot(answer(0, LF), 'bot-1')));
  check('fascist accepts [L, L]', accept(decideSHBot(answer(3, LL), 'bot-4')));
  check('fascist refuses [F, F]', !accept(decideSHBot(answer(3, FF), 'bot-4')));
});

section('executions: nobody shoots themselves; the fascist team never shoots Hitler', () => {
  for (let n = 5; n <= 10; n++) {
    const roles = rolesFor(n);
    const hitler = `bot-${n}`;
    // Hitler looks like the most trusted player at the table.
    const gov = (president: string, chancellor: string) => ({
      president,
      chancellor,
      votes: {},
      elected: true,
      policy: 'liberal' as Policy,
    });
    const history = [gov(hitler, 'bot-1'), gov('bot-2', hitler)];
    for (let pres = 0; pres < n; pres++) {
      const s = table(roles, {
        phase: 'power',
        power: 'execute',
        presidentIdx: pres,
        fascist: 4,
        history,
      });
      const id = `bot-${pres + 1}`;
      const moves = sample(30, () => decideSHBot(s, id));
      const targets = powerTargets(s);
      check(
        `${n}p ${roles[pres]} ${id}: a legal target, not itself`,
        moves.every((m) => m?.type === 'execute' && m.target !== id && targets.includes(m.target)),
        moves[0],
      );
      if (roles[pres] === 'fascist') {
        const spared = moves.every((m) => m?.type === 'execute' && m.target !== hitler);
        check(`${n}p fascist ${id} spares Hitler`, spared, moves[0]);
      }
    }
  }
});

section('liberal executes the player it investigated as fascist', () => {
  const roles = rolesFor(7);
  const s = table(roles, {
    phase: 'power',
    power: 'execute',
    presidentIdx: 0,
    fascist: 4,
    investigations: [{ by: 'bot-1', target: 'bot-6', party: 'fascist' }],
  });
  const moves = sample(50, () => decideSHBot(s, 'bot-1'));
  const ok = moves.every((m) => m?.type === 'execute' && m.target === 'bot-6');
  check('shoots bot-6', ok, moves[0]);
});

section('fascist special-elects a teammate', () => {
  const roles = rolesFor(9); // bot-6..8 fascist, bot-9 Hitler
  const s = table(roles, {
    phase: 'power',
    power: 'special_election',
    presidentIdx: 5,
    fascist: 3,
  });
  const moves = sample(50, () => decideSHBot(s, 'bot-6'));
  const mates = ['bot-7', 'bot-8'];
  const ok = moves.every((m) => m?.type === 'special_election' && mates.includes(m.target));
  check('elects bot-7 or bot-8', ok, moves[0]);
});

/* ------------------------------------------------------------------ */
/* Balance                                                             */
/* ------------------------------------------------------------------ */

section('balance: liberal win rate in all-bot games', () => {
  const pct = (a: number, b: number) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`.padStart(6);
  const reasons: WinReason[] = [
    'liberal_policies',
    'hitler_executed',
    'fascist_policies',
    'hitler_elected',
  ];
  console.log('\n  players  games  liberal  ' + reasons.map((r) => r.padStart(17)).join(''));
  for (let n = 5; n <= 10; n++) {
    const rows = outcomes.filter((o) => o.n === n);
    const lib = rows.filter((o) => o.winner === 'liberal').length;
    const by = reasons.map((r) => pct(rows.filter((o) => o.reason === r).length, rows.length));
    const head = `  ${String(n).padStart(7)}  ${String(rows.length).padStart(5)}`;
    console.log(`${head}  ${pct(lib, rows.length)}   ${by.map((x) => x.padStart(17)).join('')}`);
  }
  const lib = outcomes.filter((o) => o.winner === 'liberal').length;
  const rate = lib / Math.max(1, outcomes.length);
  console.log(`  overall  ${String(outcomes.length).padStart(5)}  ${pct(lib, outcomes.length)}\n`);
  check('overall liberal win rate within 20%-80%', rate >= 0.2 && rate <= 0.8, rate);
});

console.log(`\n${passed} assertions passed, ${failed} failed`);
if (failed > 0) process.exit(1);
