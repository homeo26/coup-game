/**
 * Secret Hitler bots — offline players for the SH mode.
 *
 * A bot reasons only from what its seat knows: its own role, the teammates the
 * rules show it (knownFascists), its own investigation results, the cards in
 * its own hand, and the public record (governments, votes, enacted policies,
 * who is alive). Persona traits are the Coup bots' (src/ai.ts), so a persona's
 * dossier still describes how it plays: suspicion sets how hard it judges
 * governments, grudge how long it remembers votes, bluffiness how much cover a
 * fascist keeps, aggression how hard the fascist team pushes.
 */
import { personaOf } from '../ai';
import {
  awaiting,
  eligibleChancellors,
  knownFascists,
  partyOf,
  playerById,
  powerTargets,
  president,
  vetoAvailable,
} from './engine';
import { HITLER_ZONE, LIBERAL_TO_WIN, Party, SHMove, SHRole, SHState } from './types';

type Persona = ReturnType<typeof personaOf>;

/** What one seat knows, read once per decision. */
interface Seat {
  s: SHState;
  id: string;
  role: SHRole;
  p: Persona;
  /** Other players whose party this seat knows. */
  known: Map<string, Party>;
  /** The Hitler this seat knows of (itself if it is Hitler). */
  hitler: string | null;
  /** Higher looks more fascist. Liberals and Hitler: their own read; fascists: the table's. */
  sus: Map<string, number>;
  /** Elected Chancellor with three fascist policies down, and the game went on. */
  cleared: Set<string>;
  zone: boolean;
}

const KNOWN = 5;
const ZONE_RISK = 0.5;

const jitter = (size = 0.2) => (Math.random() - 0.5) * size;

/** Lowest-scoring id; each score is computed once so noise stays consistent. */
function lowest(ids: string[], score: (id: string) => number): string {
  let best = ids[0];
  let bestScore = Infinity;
  for (const id of ids) {
    const v = score(id);
    if (v < bestScore) {
      best = id;
      bestScore = v;
    }
  }
  return best;
}

const highest = (ids: string[], score: (id: string) => number) => lowest(ids, (id) => -score(id));

/**
 * Suspicion from the public record. `trusted` players are known liberals: when one sat in a
 * government that enacted a fascist policy, the other member takes the whole blame.
 */
function readRecord(s: SHState, trusted: (id: string) => boolean, p: Persona) {
  const sus = new Map<string, number>(s.players.map((q) => [q.id, 0]));
  const add = (id: string, d: number) => sus.set(id, (sus.get(id) ?? 0) + d);
  const voteWeight = 0.25 * p.grudge;
  for (const g of s.history) {
    if (!g.elected || !g.policy || g.chaos || !g.chancellor) continue;
    const pres = g.president;
    const chan = g.chancellor;
    if (g.policy === 'fascist') {
      const tp = trusted(pres);
      const tc = trusted(chan);
      if (tp && !tc) add(chan, 1.2);
      else if (tc && !tp) add(pres, 1.2);
      else if (!tp && !tc) {
        add(pres, 0.6);
        add(chan, 0.6);
      }
    } else {
      add(pres, -0.4);
      add(chan, -0.4);
    }
    for (const [voter, ja] of Object.entries(g.votes)) {
      if (voter === pres || voter === chan) continue;
      const d = g.policy === 'fascist' ? (ja ? 1 : -0.3) : ja ? -0.3 : 0.3;
      add(voter, d * voteWeight);
    }
  }
  return sus;
}

/** Players elected Chancellor with three fascist policies already down: not Hitler. */
function clearedOfHitler(s: SHState): Set<string> {
  const cleared = new Set<string>();
  let fascist = 0;
  for (const g of s.history) {
    if (g.elected && g.chancellor && fascist >= HITLER_ZONE) cleared.add(g.chancellor);
    if (g.policy === 'fascist') fascist++;
  }
  return cleared;
}

function readSeat(s: SHState, id: string): Seat {
  const role = playerById(s, id)!.role;
  const p = personaOf(id);
  const known = new Map<string, Party>();
  let hitler: string | null = role === 'hitler' ? id : null;
  const mates = knownFascists(s, id);
  for (const mate of mates) {
    known.set(mate, 'fascist');
    // Fascists are shown who Hitler is.
    if (playerById(s, mate)?.role === 'hitler') hitler = mate;
  }
  // A seat that is shown its team knows the whole team, so everyone else is liberal.
  if (mates.length) {
    for (const q of s.players) if (q.id !== id && !known.has(q.id)) known.set(q.id, 'liberal');
  }
  for (const inv of s.investigations) if (inv.by === id) known.set(inv.target, inv.party);

  const selfTrusted = role === 'liberal';
  const sus =
    role === 'fascist'
      ? readRecord(s, () => false, p)
      : readRecord(s, (q) => known.get(q) === 'liberal' || (selfTrusted && q === id), p);
  if (role !== 'fascist') {
    for (const [q, party] of known) sus.set(q, party === 'fascist' ? KNOWN : -KNOWN);
  }
  return {
    s,
    id,
    role,
    p,
    known,
    hitler,
    sus,
    cleared: clearedOfHitler(s),
    zone: s.fascist >= HITLER_ZONE,
  };
}

const susOf = (me: Seat, id: string) => me.sus.get(id) ?? 0;

const partyFor = (me: Seat, id: string): Party | undefined =>
  id === me.id ? partyOf(me.role) : me.known.get(id);

/** Could be Hitler, as far as this seat can tell. */
const mightBeHitler = (me: Seat, id: string) =>
  !me.cleared.has(id) && partyFor(me, id) !== 'liberal';

/** Suspicion plus, in the Hitler zone, a penalty for anyone not cleared of being Hitler. */
const risk = (me: Seat, id: string) =>
  susOf(me, id) + (me.zone && mightBeHitler(me, id) ? ZONE_RISK : 0);

/** Chance a fascist plays a liberal for cover; none once the Hitler zone opens. */
function coverRate(me: Seat): number {
  const f = me.s.fascist;
  if (f >= HITLER_ZONE || me.s.liberal >= LIBERAL_TO_WIN - 1) return 0;
  return me.p.bluffiness * (f === 0 ? 2 : f === 1 ? 1.2 : 0.6);
}

function nominate(me: Seat, el: string[]): string {
  const mates = el.filter((id) => me.known.get(id) === 'fascist');
  if (me.role === 'fascist') {
    if (me.zone && me.hitler && el.includes(me.hitler)) return me.hitler;
    if (mates.length && Math.random() < 0.3 + 0.4 * me.p.aggression) {
      return lowest(mates, (id) => susOf(me, id) + jitter());
    }
    // A candidate the table trusts gets elected; the President can still pass two fascists.
    return lowest(el, (id) => susOf(me, id) + jitter());
  }
  if (me.role === 'hitler' && me.zone && mates.length) {
    return lowest(mates, (id) => susOf(me, id) + jitter());
  }
  return lowest(el, (id) => risk(me, id) + jitter());
}

function vote(me: Seat): boolean {
  const { s, p } = me;
  const pres = president(s).id;
  const chan = s.chancellor!;
  const teamIn = partyFor(me, pres) === 'fascist' || partyFor(me, chan) === 'fascist';
  if (me.role !== 'liberal') {
    if (teamIn) return true;
    if (s.liberal >= LIBERAL_TO_WIN - 1) return false;
    // Two liberals: mostly let it fail, chaos draws from a fascist-heavy deck.
    if (me.role === 'fascist') return Math.random() < 0.2 + p.bluffiness;
  }
  // Liberal judgement; Hitler borrows it for cover.
  if (me.role === 'liberal' && teamIn) return false;
  if (pres === me.id || chan === me.id) return true;
  const sc = susOf(me, chan);
  if (me.zone && mightBeHitler(me, chan) && sc > 0.3 / p.suspicion) return false;
  const tol = (s.tracker >= 2 ? 1.6 : 0.6) / p.suspicion;
  return susOf(me, pres) + sc + (me.zone && mightBeHitler(me, chan) ? 0.3 : 0) + jitter() < tol;
}

function wantsFascist(me: Seat, asPresident: boolean): boolean {
  const { s, p } = me;
  if (me.role === 'liberal') return false;
  if (s.liberal >= LIBERAL_TO_WIN - 1) return true;
  const mateChancellor = asPresident && me.known.get(s.chancellor!) === 'fascist';
  if (me.role === 'hitler') {
    if (me.zone) return Math.random() < 0.2 + 0.5 * p.aggression;
    return Math.random() < (mateChancellor ? 0.5 : 0.1);
  }
  if (mateChancellor) return true;
  return Math.random() >= coverRate(me);
}

function discard(me: Seat): number {
  const lib = me.s.hand.indexOf('liberal');
  const fas = me.s.hand.indexOf('fascist');
  if (lib < 0 || fas < 0) return 0;
  return wantsFascist(me, true) ? lib : fas;
}

function legislate(me: Seat): SHMove {
  const { s } = me;
  const lib = s.hand.indexOf('liberal');
  const fas = s.hand.indexOf('fascist');
  // Veto only a hand this seat would hate to enact.
  if (vetoAvailable(s) && (me.role === 'liberal' ? lib < 0 : fas < 0)) return { type: 'veto' };
  if (lib < 0 || fas < 0) return { type: 'enact', index: 0 };
  return { type: 'enact', index: wantsFascist(me, false) ? fas : lib };
}

/** The President passed these two cards, so it knows what the veto would throw away. */
function acceptVeto(me: Seat): boolean {
  const blocksLiberal = me.s.hand.includes('liberal');
  return me.role === 'liberal' ? !blocksLiberal : blocksLiberal;
}

function investigateTarget(me: Seat, targets: string[]): string {
  const unknown = targets.filter((id) => !me.known.has(id));
  const pool = unknown.length ? unknown : targets;
  if (me.role === 'fascist') {
    const liberals = targets.filter((id) => me.known.get(id) === 'liberal');
    return lowest(liberals.length ? liberals : targets, (id) => susOf(me, id) + jitter());
  }
  return highest(pool, (id) => risk(me, id) + jitter());
}

function executeTarget(me: Seat, targets: string[]): string {
  if (me.role === 'liberal') {
    const foes = targets.filter((id) => me.known.get(id) === 'fascist');
    if (foes.length) return highest(foes, (id) => (mightBeHitler(me, id) ? 1 : 0) + jitter());
    const open = targets.filter((id) => me.known.get(id) !== 'liberal');
    const pool = open.length ? open : targets;
    return highest(pool, (id) => susOf(me, id) + (mightBeHitler(me, id) ? 0.3 : -0.3) + jitter());
  }
  // Fascist team: the most trusted-looking liberal; never a teammate, never Hitler.
  const liberals = targets.filter((id) => me.known.get(id) === 'liberal');
  const unknown = targets.filter((id) => !me.known.has(id));
  const safe = targets.filter((id) => id !== me.hitler);
  const pool = liberals.length ? liberals : unknown.length ? unknown : safe.length ? safe : targets;
  return lowest(pool, (id) => susOf(me, id) + jitter());
}

function electTarget(me: Seat, targets: string[]): string {
  if (me.role === 'liberal') {
    const friends = targets.filter((id) => me.known.get(id) === 'liberal');
    return lowest(friends.length ? friends : targets, (id) => risk(me, id) + jitter());
  }
  const mates = targets.filter((id) => me.known.get(id) === 'fascist');
  // A teammate who isn't Hitler can nominate Hitler next.
  const nominators = mates.filter((id) => id !== me.hitler);
  if (nominators.length) return lowest(nominators, (id) => susOf(me, id) + jitter());
  if (mates.length) return mates[0];
  return lowest(targets, (id) => susOf(me, id) + jitter());
}

function usePower(me: Seat): SHMove | null {
  const { s } = me;
  if (s.power === 'peek') return { type: 'peek_done' };
  const targets = powerTargets(s);
  if (!targets.length) return null;
  switch (s.power) {
    case 'investigate':
      return { type: 'investigate', target: investigateTarget(me, targets) };
    case 'special_election':
      return { type: 'special_election', target: electTarget(me, targets) };
    case 'execute':
      return { type: 'execute', target: executeTarget(me, targets) };
    default:
      return null;
  }
}

export function decideSHBot(s: SHState, botId: string): SHMove | null {
  if (s.phase === 'game_over' || !awaiting(s).includes(botId)) return null;
  const me = readSeat(s, botId);
  switch (s.phase) {
    case 'nominate': {
      const el = eligibleChancellors(s);
      return el.length ? { type: 'nominate', target: nominate(me, el) } : null;
    }
    case 'vote':
      return { type: 'vote', ja: vote(me) };
    case 'president_discard':
      return { type: 'discard', index: discard(me) };
    case 'chancellor_enact':
      return legislate(me);
    case 'veto_response':
      return { type: 'veto_answer', accept: acceptVeto(me) };
    case 'power':
      return usePower(me);
    default:
      return null;
  }
}
