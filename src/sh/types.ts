/**
 * Secret Hitler engine — types.
 *
 * Same shape as the Coup engine: one serializable state plus a pure reducer
 * (engine.ts). Every role is on the wire; the UI decides what each seat may
 * see, as Coup does with hands. Fine for friendly games.
 *
 * Secret Hitler by Goat, Wolf & Cabbage, CC BY-NC-SA 4.0
 * (https://www.secrethitler.com). Rules text here is our own.
 */

export type Party = 'liberal' | 'fascist';
export type SHRole = 'liberal' | 'fascist' | 'hitler';
export type Policy = 'liberal' | 'fascist';

/** Presidential powers printed on the fascist track. */
export type Power = 'investigate' | 'special_election' | 'peek' | 'execute';

export interface SHPlayer {
  id: string;
  name: string;
  role: SHRole;
  alive: boolean;
}

export type SHPhase =
  | 'nominate' // the President picks a Chancellor candidate
  | 'vote' // every living player votes Ja! or Nein!
  | 'president_discard' // the President discards 1 of 3 policies
  | 'chancellor_enact' // the Chancellor enacts 1 of 2 (or proposes a veto)
  | 'veto_response' // the President accepts or refuses the veto
  | 'power' // the President uses the power the last fascist policy unlocked
  | 'game_over';

export type WinReason =
  | 'liberal_policies' // five liberal policies
  | 'fascist_policies' // six fascist policies
  | 'hitler_elected' // Hitler elected Chancellor after three fascist policies
  | 'hitler_executed' // Hitler executed
  | 'hitler_left'; // Hitler walked out of an online game

/** One round of the game, for the history strip and the bots. */
export interface Government {
  president: string;
  /** Chancellor candidate (the vote may have failed). */
  chancellor: string | null;
  /** Ja! votes by player id; empty for a chaos round. */
  votes: Record<string, boolean>;
  elected: boolean;
  /** What this round put on the board, if anything. */
  policy: Policy | null;
  /** The President's discard and the Chancellor's choice ended in a veto. */
  vetoed?: boolean;
  /** Three failed elections in a row: the top policy went straight down. */
  chaos?: boolean;
}

export interface Investigation {
  by: string;
  target: string;
  /** Hitler shows as fascist. Visible to `by` only. */
  party: Party;
}

export interface LogEntry {
  key: string; // i18n key (src/sh/i18n.ts)
  params?: Record<string, string | number>;
}

export interface SHState {
  kind: 'sh';
  players: SHPlayer[];
  /** Draw pile, top = last element. */
  deck: Policy[];
  discard: Policy[];
  liberal: number;
  fascist: number;
  /** Failed elections in a row (0-2). */
  tracker: number;
  phase: SHPhase;
  /** Index into players of the current President. */
  presidentIdx: number;
  /** Seat the presidency returns to after a special election. */
  resumeIdx: number | null;
  /** Chancellor candidate during the vote; the Chancellor afterwards. */
  chancellor: string | null;
  /** Term limits: the last elected government. */
  lastPresident: string | null;
  lastChancellor: string | null;
  /** Votes cast so far in the current election (hidden until all are in). */
  votes: Record<string, boolean>;
  /** Policies in the President's (3) or the Chancellor's (2) hand. */
  hand: Policy[];
  /** The Chancellor asked for a veto this session and was refused. */
  vetoRefused: boolean;
  /** Power the President must use now (phase 'power'). */
  power: Power | null;
  /** Top three policies, shown to the President during a peek. */
  peek: Policy[] | null;
  investigations: Investigation[];
  history: Government[];
  winner: Party | null;
  winReason: WinReason | null;
  /** Seconds allowed per decision. 0 = no timer. */
  timerSec: number;
  /** Absolute ms deadline for the decision now awaited. 0 = none. */
  deadlineMs: number;
  log: LogEntry[];
  /** Monotonic move counter. */
  version: number;
}

export type SHMove =
  | { type: 'nominate'; target: string }
  | { type: 'vote'; ja: boolean }
  | { type: 'discard'; index: number } // President: drop hand[index]
  | { type: 'enact'; index: number } // Chancellor: enact hand[index]
  | { type: 'veto' } // Chancellor, five fascist policies down
  | { type: 'veto_answer'; accept: boolean } // President
  | { type: 'investigate'; target: string }
  | { type: 'special_election'; target: string }
  | { type: 'peek_done' }
  | { type: 'execute'; target: string }
  | { type: 'forfeit' }
  /** The clock ran out: any player may force the awaited decision. */
  | { type: 'timeout' };

export interface SHMoveResult {
  state: SHState;
  error?: string;
}

export const SH_MIN_PLAYERS = 5;
export const SH_MAX_PLAYERS = 10;
export const LIBERAL_TO_WIN = 5;
export const FASCIST_TO_WIN = 6;
/** Fascist policies after which electing Hitler Chancellor wins. */
export const HITLER_ZONE = 3;
/** Fascist policies after which the veto is available. */
export const VETO_AT = 5;
export const LOG_CAP = 80;
