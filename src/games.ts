/**
 * The games the app can host. A room carries its `kind`; everything that
 * creates, advances or restarts a game goes through this table.
 */
import * as coup from './engine/engine';
import { GameState, Move } from './engine/types';
import * as sh from './sh/engine';
import { SHMove, SHState, SH_MAX_PLAYERS, SH_MIN_PLAYERS } from './sh/types';

export type GameKind = 'coup' | 'sh';
export type AnyGame = GameState | SHState;
export type AnyMove = Move | SHMove;

interface GameDef {
  minPlayers: number;
  maxPlayers: number;
  /** Bots an offline table may seat (beside the player). */
  minBots: number;
  maxBots: number;
  newGame: (roster: { id: string; name: string }[], timerSec: number) => AnyGame;
  apply: (g: AnyGame, playerId: string, m: AnyMove, nowMs?: number) => { state: AnyGame; error?: string };
}

export const GAMES: Record<GameKind, GameDef> = {
  coup: {
    minPlayers: coup.MIN_PLAYERS,
    maxPlayers: coup.MAX_PLAYERS,
    minBots: 1,
    maxBots: 5,
    newGame: (roster, timerSec) => coup.newGame(roster, undefined, timerSec),
    apply: (g, id, m, now) => coup.apply(g as GameState, id, m as Move, now),
  },
  sh: {
    minPlayers: SH_MIN_PLAYERS,
    maxPlayers: SH_MAX_PLAYERS,
    minBots: SH_MIN_PLAYERS - 1,
    maxBots: SH_MAX_PLAYERS - 1,
    newGame: (roster, timerSec) => sh.newGame(roster, undefined, timerSec),
    apply: (g, id, m, now) => sh.apply(g as SHState, id, m as SHMove, now),
  },
};

export function kindOfGame(g: AnyGame | null | undefined): GameKind {
  return g && (g as SHState).kind === 'sh' ? 'sh' : 'coup';
}

export function isSH(g: AnyGame | null | undefined): g is SHState {
  return kindOfGame(g) === 'sh';
}

export function isGameOver(g: AnyGame): boolean {
  return g.phase === 'game_over';
}
