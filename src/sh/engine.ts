/**
 * Secret Hitler engine — a pure reducer over SHState.
 *
 * Rules (5-10 players):
 * - Roles: one Hitler, 1-3 fascists, the rest liberals. Fascists know each
 *   other and Hitler; Hitler knows the fascist only at 5-6 players.
 * - Each round the President nominates a Chancellor, everyone alive votes,
 *   and a majority of Ja! elects the government. Term limits bar the last
 *   elected Chancellor, and the last President too while more than five
 *   players are alive.
 * - Three failed elections in a row enact the top policy (no power, term
 *   limits reset).
 * - The President draws three policies and discards one; the Chancellor
 *   enacts one of the other two. With five fascist policies down the
 *   Chancellor may propose a veto, which the President may accept.
 * - Fascist policies unlock powers by player count: investigate, special
 *   election, policy peek, execution.
 * - Liberals win with five liberal policies or by executing Hitler; fascists
 *   win with six fascist policies or by electing Hitler Chancellor after
 *   three fascist policies.
 */
import {
  FASCIST_TO_WIN,
  Government,
  HITLER_ZONE,
  LIBERAL_TO_WIN,
  LOG_CAP,
  LogEntry,
  Party,
  Policy,
  Power,
  SH_MAX_PLAYERS,
  SH_MIN_PLAYERS,
  SHMove,
  SHMoveResult,
  SHPlayer,
  SHRole,
  SHState,
  VETO_AT,
} from './types';

/* ------------------------------------------------------------------ */
/* Setup tables                                                        */
/* ------------------------------------------------------------------ */

/** Fascists besides Hitler, by player count. */
const FASCISTS: Record<number, number> = { 5: 1, 6: 1, 7: 2, 8: 2, 9: 3, 10: 3 };

/** Power unlocked by the 1st..5th fascist policy, by player count. */
export function fascistTrack(players: number): (Power | null)[] {
  if (players <= 6) return [null, null, 'peek', 'execute', 'execute'];
  if (players <= 8) return [null, 'investigate', 'special_election', 'execute', 'execute'];
  return ['investigate', 'investigate', 'special_election', 'execute', 'execute'];
}

function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newPolicyDeck(rand: () => number = Math.random): Policy[] {
  return shuffle<Policy>([...Array(6).fill('liberal'), ...Array(11).fill('fascist')], rand);
}

export function newGame(
  roster: { id: string; name: string }[],
  rand: () => number = Math.random,
  timerSec = 0,
  nowMs: number = Date.now(),
): SHState {
  const n = roster.length;
  if (n < SH_MIN_PLAYERS || n > SH_MAX_PLAYERS) throw new Error('players must be 5-10');
  const roles: SHRole[] = shuffle(
    [
      'hitler',
      ...Array<SHRole>(FASCISTS[n]).fill('fascist'),
      ...Array<SHRole>(n - 1 - FASCISTS[n]).fill('liberal'),
    ],
    rand,
  );
  return {
    kind: 'sh',
    players: roster.map((p, i) => ({ id: p.id, name: p.name, role: roles[i], alive: true })),
    deck: newPolicyDeck(rand),
    discard: [],
    liberal: 0,
    fascist: 0,
    tracker: 0,
    phase: 'nominate',
    presidentIdx: Math.floor(rand() * n),
    resumeIdx: null,
    chancellor: null,
    lastPresident: null,
    lastChancellor: null,
    votes: {},
    hand: [],
    vetoRefused: false,
    power: null,
    peek: null,
    investigations: [],
    history: [],
    winner: null,
    winReason: null,
    timerSec,
    deadlineMs: timerSec > 0 ? nowMs + timerSec * 1000 : 0,
    log: [],
    version: 0,
  };
}

/* ------------------------------------------------------------------ */
/* Queries (used by the UI and the bots)                               */
/* ------------------------------------------------------------------ */

export function partyOf(role: SHRole): Party {
  return role === 'liberal' ? 'liberal' : 'fascist';
}

export function playerById(s: SHState, id: string): SHPlayer | undefined {
  return s.players.find((p) => p.id === id);
}

export function alive(s: SHState): SHPlayer[] {
  return s.players.filter((p) => p.alive);
}

export function president(s: SHState): SHPlayer {
  return s.players[s.presidentIdx];
}

/** Players `viewerId` knows to be on the fascist team (themselves excluded). */
export function knownFascists(s: SHState, viewerId: string): string[] {
  const me = playerById(s, viewerId);
  if (!me || me.role === 'liberal') return [];
  if (me.role === 'hitler' && s.players.length > 6) return [];
  return s.players.filter((p) => p.id !== viewerId && p.role !== 'liberal').map((p) => p.id);
}

/** Who may be nominated Chancellor right now. */
export function eligibleChancellors(s: SHState): string[] {
  const pres = president(s).id;
  const fiveLeft = alive(s).length <= 5;
  const others = alive(s).filter((p) => p.id !== pres);
  const eligible = others.filter(
    (p) => p.id !== s.lastChancellor && (fiveLeft || p.id !== s.lastPresident),
  );
  // Walk-outs can leave a table where the term limits bar everyone.
  return (eligible.length ? eligible : others).map((p) => p.id);
}

/** Who may be targeted by the pending power. */
export function powerTargets(s: SHState): string[] {
  if (s.phase !== 'power' || !s.power || s.power === 'peek') return [];
  const pres = president(s).id;
  const investigated = new Set(s.investigations.map((i) => i.target));
  return alive(s)
    .filter((p) => p.id !== pres && !(s.power === 'investigate' && investigated.has(p.id)))
    .map((p) => p.id);
}

/** Players whose input the game is waiting for. */
export function awaiting(s: SHState): string[] {
  switch (s.phase) {
    case 'nominate':
    case 'president_discard':
    case 'veto_response':
    case 'power':
      return [president(s).id];
    case 'chancellor_enact':
      return s.chancellor ? [s.chancellor] : [];
    case 'vote':
      return alive(s)
        .filter((p) => !(p.id in s.votes))
        .map((p) => p.id);
    default:
      return [];
  }
}

export function vetoAvailable(s: SHState): boolean {
  return s.phase === 'chancellor_enact' && s.fascist >= VETO_AT && !s.vetoRefused;
}

/* ------------------------------------------------------------------ */
/* Reducer                                                             */
/* ------------------------------------------------------------------ */

function log(s: SHState, key: string, params?: LogEntry['params']) {
  s.log.push(params ? { key, params } : { key });
  if (s.log.length > LOG_CAP) s.log.splice(0, s.log.length - LOG_CAP);
}

function nameOf(s: SHState, id: string | null): string {
  return (id && playerById(s, id)?.name) || '?';
}

function nextAliveIdx(s: SHState, from: number): number {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (s.players[i].alive) return i;
  }
  return from;
}

/** Keep at least three policies in the draw pile. */
function refill(s: SHState, rand: () => number) {
  if (s.deck.length >= 3) return;
  s.deck = shuffle([...s.deck, ...s.discard], rand);
  s.discard = [];
  log(s, 'shLogReshuffle');
}

function win(s: SHState, party: Party, reason: SHState['winReason']) {
  s.winner = party;
  s.winReason = reason;
  s.phase = 'game_over';
  log(s, party === 'liberal' ? 'shLogLiberalsWin' : 'shLogFascistsWin');
}

/** Next round: the presidency moves on (back to its place after a special election). */
function nextRound(s: SHState) {
  if (s.phase === 'game_over') return;
  if (s.resumeIdx !== null) {
    s.presidentIdx = nextAliveIdx(s, s.resumeIdx);
    s.resumeIdx = null;
  } else {
    s.presidentIdx = nextAliveIdx(s, s.presidentIdx);
  }
  s.phase = 'nominate';
  s.chancellor = null;
  s.votes = {};
  s.hand = [];
  s.vetoRefused = false;
  s.power = null;
  s.peek = null;
}

/** Put a policy on the board. Returns the power it unlocks, if any. */
function place(s: SHState, policy: Policy): Power | null {
  if (policy === 'liberal') {
    s.liberal += 1;
    if (s.liberal >= LIBERAL_TO_WIN) win(s, 'liberal', 'liberal_policies');
    return null;
  }
  s.fascist += 1;
  if (s.fascist >= FASCIST_TO_WIN) {
    win(s, 'fascist', 'fascist_policies');
    return null;
  }
  return fascistTrack(s.players.length)[s.fascist - 1] ?? null;
}

function lastGovernment(s: SHState): Government | undefined {
  return s.history[s.history.length - 1];
}

/** A failed election (or an accepted veto) moves the tracker; at three, chaos. */
function advanceTracker(s: SHState, rand: () => number) {
  s.tracker += 1;
  if (s.tracker < 3) return;
  refill(s, rand);
  const top = s.deck.pop()!;
  s.tracker = 0;
  s.lastPresident = null;
  s.lastChancellor = null;
  s.history.push({
    president: president(s).id,
    chancellor: null,
    votes: {},
    elected: false,
    policy: top,
    chaos: true,
  });
  log(s, 'shLogChaos', { policy: top });
  place(s, top); // chaos never grants a power
  refill(s, rand);
}

function resolveVote(s: SHState, rand: () => number) {
  const voters = alive(s);
  const ja = voters.filter((p) => s.votes[p.id]).length;
  const nein = voters.length - ja;
  const elected = ja > voters.length / 2;
  const pres = president(s).id;
  const chan = s.chancellor!;
  s.history.push({ president: pres, chancellor: chan, votes: { ...s.votes }, elected, policy: null });
  if (!elected) {
    log(s, 'shLogFailed', { p: nameOf(s, pres), c: nameOf(s, chan), ja, nein });
    advanceTracker(s, rand);
    nextRound(s);
    return;
  }
  log(s, 'shLogElected', { p: nameOf(s, pres), c: nameOf(s, chan), ja, nein });
  s.lastPresident = pres;
  s.lastChancellor = chan;
  if (s.fascist >= HITLER_ZONE && playerById(s, chan)?.role === 'hitler') {
    win(s, 'fascist', 'hitler_elected');
    return;
  }
  refill(s, rand);
  s.hand = [s.deck.pop()!, s.deck.pop()!, s.deck.pop()!];
  s.phase = 'president_discard';
}

function enact(s: SHState, index: number, rand: () => number) {
  const policy = s.hand[index];
  s.discard.push(...s.hand.filter((_, i) => i !== index));
  s.hand = [];
  s.tracker = 0;
  const gov = lastGovernment(s);
  if (gov) gov.policy = policy;
  log(s, 'shLogEnacted', { policy, p: nameOf(s, president(s).id), c: nameOf(s, s.chancellor) });
  const power = place(s, policy);
  refill(s, rand);
  if (s.phase === 'game_over') return;
  if (power) {
    s.phase = 'power';
    s.power = power;
    if (power === 'peek') s.peek = s.deck.slice(-3).reverse();
    return;
  }
  nextRound(s);
}

function requireIn(list: string[], id: string, what: string) {
  if (!list.includes(id)) throw new Error(what);
}

/** Set while the engine plays a move on someone's behalf. */
let autoplaying = false;

/** What a player who doesn't act in time (or walks out) is taken to do. */
function autoplay(s: SHState, id: string, rand: () => number) {
  autoplaying = true;
  try {
    autoplayMove(s, id, rand);
  } finally {
    autoplaying = false;
  }
}

function autoplayMove(s: SHState, id: string, rand: () => number) {
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  switch (s.phase) {
    case 'nominate':
      step(s, id, { type: 'nominate', target: pick(eligibleChancellors(s)) }, rand);
      break;
    case 'vote':
      step(s, id, { type: 'vote', ja: false }, rand);
      break;
    case 'president_discard':
      step(s, id, { type: 'discard', index: Math.floor(rand() * s.hand.length) }, rand);
      break;
    case 'chancellor_enact':
      step(s, id, { type: 'enact', index: Math.floor(rand() * s.hand.length) }, rand);
      break;
    case 'veto_response':
      step(s, id, { type: 'veto_answer', accept: false }, rand);
      break;
    case 'power':
      if (s.power === 'peek') step(s, id, { type: 'peek_done' }, rand);
      else step(s, id, { type: s.power!, target: pick(powerTargets(s)) } as SHMove, rand);
      break;
  }
}

function step(s: SHState, id: string, move: SHMove, rand: () => number) {
  const me = playerById(s, id);
  if (!me) throw new Error('not in game');
  if (s.phase === 'game_over') throw new Error('game over');

  if (move.type === 'forfeit') {
    if (!me.alive) return;
    log(s, 'shLogForfeit', { a: me.name });
    if (me.role === 'hitler') {
      me.alive = false;
      win(s, 'liberal', 'hitler_left');
      return;
    }
    me.alive = false;
    if (s.phase === 'vote' && s.chancellor === id) {
      nextRound(s); // nobody left to elect: the round is void, the tracker stays
    } else if (s.phase === 'vote') {
      delete s.votes[id];
      if (awaiting(s).length === 0) resolveVote(s, rand);
    }
    // Anything else they owed is played for them by settleDeparted().
    return;
  }

  if (!me.alive && !autoplaying) throw new Error('not alive');
  if (!awaiting(s).includes(id)) throw new Error('not your move');

  switch (move.type) {
    case 'nominate': {
      if (s.phase !== 'nominate') throw new Error('not nominating');
      requireIn(eligibleChancellors(s), move.target, 'not eligible');
      s.chancellor = move.target;
      s.votes = {};
      s.phase = 'vote';
      log(s, 'shLogNominate', { p: me.name, c: nameOf(s, move.target) });
      return;
    }
    case 'vote': {
      if (s.phase !== 'vote') throw new Error('not voting');
      s.votes[id] = move.ja;
      if (awaiting(s).length === 0) resolveVote(s, rand);
      return;
    }
    case 'discard': {
      if (s.phase !== 'president_discard') throw new Error('not discarding');
      if (!(move.index >= 0 && move.index < s.hand.length)) throw new Error('bad card');
      s.discard.push(s.hand[move.index]);
      s.hand = s.hand.filter((_, i) => i !== move.index);
      s.phase = 'chancellor_enact';
      return;
    }
    case 'enact': {
      if (s.phase !== 'chancellor_enact') throw new Error('not enacting');
      if (!(move.index >= 0 && move.index < s.hand.length)) throw new Error('bad card');
      enact(s, move.index, rand);
      return;
    }
    case 'veto': {
      if (!vetoAvailable(s)) throw new Error('no veto');
      s.phase = 'veto_response';
      log(s, 'shLogVetoAsked', { c: me.name });
      return;
    }
    case 'veto_answer': {
      if (s.phase !== 'veto_response') throw new Error('no veto asked');
      if (!move.accept) {
        s.vetoRefused = true;
        s.phase = 'chancellor_enact';
        log(s, 'shLogVetoRefused', { p: me.name });
        return;
      }
      s.discard.push(...s.hand);
      s.hand = [];
      const gov = lastGovernment(s);
      if (gov) gov.vetoed = true;
      log(s, 'shLogVetoAccepted', { p: me.name });
      advanceTracker(s, rand);
      nextRound(s);
      return;
    }
    case 'investigate': {
      if (s.phase !== 'power' || s.power !== 'investigate') throw new Error('no investigation');
      requireIn(powerTargets(s), move.target, 'bad target');
      const target = playerById(s, move.target)!;
      s.investigations.push({ by: id, target: target.id, party: partyOf(target.role) });
      log(s, 'shLogInvestigated', { p: me.name, t: target.name });
      nextRound(s);
      return;
    }
    case 'special_election': {
      if (s.phase !== 'power' || s.power !== 'special_election') throw new Error('no special election');
      requireIn(powerTargets(s), move.target, 'bad target');
      log(s, 'shLogSpecial', { p: me.name, t: nameOf(s, move.target) });
      const resume = s.presidentIdx;
      nextRound(s);
      s.resumeIdx = resume;
      s.presidentIdx = s.players.findIndex((p) => p.id === move.target);
      return;
    }
    case 'peek_done': {
      if (s.phase !== 'power' || s.power !== 'peek') throw new Error('no peek');
      log(s, 'shLogPeek', { p: me.name });
      nextRound(s);
      return;
    }
    case 'execute': {
      if (s.phase !== 'power' || s.power !== 'execute') throw new Error('no execution');
      requireIn(powerTargets(s), move.target, 'bad target');
      const target = playerById(s, move.target)!;
      target.alive = false;
      log(s, 'shLogExecuted', { p: me.name, t: target.name });
      if (target.role === 'hitler') {
        win(s, 'liberal', 'hitler_executed');
        return;
      }
      nextRound(s);
      return;
    }
    default:
      throw new Error('unknown move');
  }
}

/** A President or Chancellor who walked out still owes their move: play it for them. */
function settleDeparted(s: SHState, rand: () => number) {
  for (let guard = 0; guard < 20 && s.phase !== 'game_over'; guard++) {
    const gone = awaiting(s).find((id) => !playerById(s, id)?.alive);
    if (!gone) return;
    if (s.phase === 'nominate') nextRound(s); // an empty chair doesn't nominate
    else autoplay(s, gone, rand);
  }
}

export function apply(
  prev: SHState,
  playerId: string,
  move: SHMove,
  nowMs: number = Date.now(),
  rand: () => number = Math.random,
): SHMoveResult {
  const s: SHState = JSON.parse(JSON.stringify(prev));
  try {
    if (move.type === 'timeout') {
      if (!s.timerSec || !s.deadlineMs) throw new Error('no timer');
      if (nowMs < s.deadlineMs) throw new Error('too early');
      if (s.phase === 'game_over') throw new Error('game over');
      log(s, 'shLogTimeout');
      const phase = s.phase;
      for (const id of awaiting(s)) {
        if (s.phase !== phase) break; // the last missing vote already resolved it
        autoplay(s, id, rand);
      }
    } else {
      step(s, playerId, move, rand);
    }
    settleDeparted(s, rand);
  } catch (e) {
    return { state: prev, error: (e as Error).message };
  }
  s.version += 1;
  s.deadlineMs = s.timerSec > 0 && s.phase !== 'game_over' ? nowMs + s.timerSec * 1000 : 0;
  return { state: s };
}
