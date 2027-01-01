/**
 * Which kill effects to play, worked out from two consecutive game states: the
 * log entries that arrived (several can land in one update) and the cards that
 * just turned face-up. It only reads the shared state, so bots and remote
 * players get the same effects.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import type { GameState } from '../engine/types';
import {
  CRACK_AFTER,
  CRACK_MS,
  FLASH_MS,
  IMPACT_MS,
  LossKind,
  SKULL_AFTER,
  STAMP_MS,
  STRIKE_MS,
  SeatFx,
  StrikeKind,
} from './KillFx';

import { Entry, freshEntries } from '../logDiff';

export { freshEntries };

export interface KillFx {
  /** Effects in flight, by player id. */
  fx: Record<string, SeatFx>;
  /** Something is still playing (the game-over card waits for it). */
  busy: boolean;
}

let seq = 0;

interface Life {
  strike: number;
  crack: number;
  skull: number;
}

/** Seat effects in flight; each cue clears itself once it has played. */
function useFxStore() {
  const [fx, setFx] = useState<Record<string, SeatFx>>({});
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, []);

  const drop = (id: string, key: number) =>
    setFx((cur) => {
      const f = cur[id];
      if (!f) return cur;
      const next: SeatFx = { ...f };
      if (next.strike?.key === key) delete next.strike;
      if (next.skull?.key === key) delete next.skull;
      if (next.cracks) {
        const left = Object.entries(next.cracks).filter(([, c]) => c.key !== key);
        if (left.length) next.cracks = Object.fromEntries(left);
        else delete next.cracks;
      }
      const out = { ...cur };
      if (next.strike || next.cracks || next.skull) out[id] = next;
      else delete out[id];
      return out;
    });

  /** Play a batch; `life` is how long each kind of cue stays mounted (ms). */
  const push = (batch: Record<string, SeatFx>, life: Life) => {
    setFx((cur) => {
      const out = { ...cur };
      for (const [id, f] of Object.entries(batch)) {
        const was = out[id] ?? {};
        const cracks = f.cracks || was.cracks ? { ...was.cracks, ...f.cracks } : undefined;
        out[id] = { ...was, ...f, ...(cracks ? { cracks } : null) };
      }
      return out;
    });
    const later = (ms: number, fn: () => void) => {
      const h = setTimeout(() => {
        timers.current.delete(h);
        fn();
      }, ms);
      timers.current.add(h);
    };
    for (const [id, f] of Object.entries(batch)) {
      if (f.strike) later(f.strike.delay + life.strike + 60, () => drop(id, f.strike!.key));
      for (const c of Object.values(f.cracks ?? {})) {
        later(c.delay + life.crack + 60, () => drop(id, c.key));
      }
      if (f.skull) later(f.skull.delay + life.skull + 60, () => drop(id, f.skull!.key));
    }
  };
  return { fx, setFx, push, busy: Object.keys(fx).length > 0 };
}

/**
 * Coup table: a coup or an assassination strikes the victim's seat (after the
 * attack's flight, which `onStrike` launches), the lost card cracks, and an
 * eliminated player gets the skull. A card lost without a blow before it (a
 * challenge gone wrong) only cracks.
 */
export function useKillFx(
  g: GameState | undefined,
  onStrike: (kind: StrikeKind, actorId: string, victimId: string, impact: number) => void,
): KillFx {
  const reduced = useReducedMotion();
  const { fx, setFx, busy, push } = useFxStore();
  const prev = useRef<GameState | null>(null);
  /** Victims still owed a card after a blow, with when the blow lands. */
  const owed = useRef<Record<string, { kind: StrikeKind; lands: number }>>({});
  const strike = useRef(onStrike);
  strike.current = onStrike;

  // before paint, so the dead card is never drawn before its crack covers it
  useLayoutEffect(() => {
    const before = prev.current;
    prev.current = g ?? null;
    if (!g || !before || g.version === before.version) return;
    if (g.version < before.version || g.players.length !== before.players.length) {
      owed.current = {}; // a new game
      setFx({});
      return;
    }
    const fresh = freshEntries(before.log, g.log);
    if (fresh.length === 0) return;

    const now = Date.now();
    const impact = reduced ? 0 : IMPACT_MS;
    const byName = new Map(g.players.map((p) => [p.name, p]));
    // cards that turned face-up in this update, per player
    const flipped: Record<string, number[]> = {};
    for (const p of g.players) {
      const was = before.players.find((q) => q.id === p.id);
      if (!was) continue;
      flipped[p.id] = p.cards
        .map((c, i) => (c.revealed && was.cards[i] && !was.cards[i].revealed ? i : -1))
        .filter((i) => i >= 0);
    }
    const batch: Record<string, SeatFx> = {};
    const seat = (id: string) => (batch[id] ??= {});
    const life: Life = { strike: 0, crack: 0, skull: 0 };
    const skullAt: Record<string, number> = {};
    const strikes: [StrikeKind, string, string][] = [];

    for (const e of fresh) {
      const a = typeof e.params?.a === 'string' ? byName.get(e.params.a) : undefined;
      if (e.key === 'logCoup' || e.key === 'logAssassinate') {
        const kind: StrikeKind = e.key === 'logCoup' ? 'coup' : 'assassinate';
        const victim = typeof e.params?.b === 'string' ? byName.get(e.params.b) : undefined;
        if (!victim) continue;
        seat(victim.id).strike = { kind, key: ++seq, delay: impact };
        life.strike = Math.max(life.strike, reduced ? FLASH_MS : STRIKE_MS[kind]);
        owed.current[victim.id] = { kind, lands: now + impact };
        if (a) strikes.push([kind, a.id, victim.id]);
      } else if (e.key === 'logLostCard' && a) {
        const cards = flipped[a.id] ?? [];
        const j = Math.max(0, cards.findIndex((i) => a.cards[i].role === e.params?.r));
        const card = cards.splice(j, 1)[0];
        if (card === undefined) continue;
        const blow = owed.current[a.id];
        delete owed.current[a.id];
        const kind: LossKind = blow?.kind ?? 'challenge';
        const delay = blow
          ? Math.max(0, blow.lands + (reduced ? 0 : CRACK_AFTER[blow.kind]) - now)
          : 0;
        (seat(a.id).cracks ??= {})[card] = { kind, key: ++seq, delay };
        life.crack = Math.max(life.crack, reduced ? FLASH_MS : CRACK_MS[kind]);
        skullAt[a.id] = delay + (reduced ? 0 : SKULL_AFTER);
      } else if ((e.key === 'logEliminated' || e.key === 'logForfeit') && a) {
        delete owed.current[a.id];
        seat(a.id).skull = { key: ++seq, delay: skullAt[a.id] ?? 0 };
        life.skull = reduced ? FLASH_MS : STAMP_MS;
      }
    }
    if (Object.keys(batch).length === 0) return;
    push(batch, life);
    for (const [kind, actor, victim] of strikes) strike.current(kind, actor, victim, impact);
  }, [g]);

  return { fx, busy };
}

/**
 * Secret Hitler: an executed player's seat takes the slash, then greys out
 * under a skull stamp.
 */
interface Table {
  players: { id: string; name: string; alive: boolean }[];
  log: Entry[];
  version: number;
}

export function useExecutionFx(s: Table | undefined): KillFx {
  const reduced = useReducedMotion();
  const { fx, setFx, busy, push } = useFxStore();
  const prev = useRef<typeof s>(undefined);

  useLayoutEffect(() => {
    const before = prev.current;
    prev.current = s;
    if (!s || !before || s.version === before.version) return;
    if (s.version < before.version) {
      setFx({});
      return;
    }
    const batch: Record<string, SeatFx> = {};
    for (const e of freshEntries(before.log, s.log)) {
      if (e.key !== 'shLogExecuted') continue;
      const p = s.players.find((q) => q.name === e.params?.t);
      const was = p && before.players.find((q) => q.id === p.id);
      if (!p || p.alive || !was?.alive) continue;
      batch[p.id] = {
        strike: { kind: 'assassinate', key: ++seq, delay: 0 },
        skull: { key: ++seq, delay: reduced ? 0 : SKULL_AFTER - 80 },
      };
    }
    if (Object.keys(batch).length === 0) return;
    push(batch, {
      strike: reduced ? FLASH_MS : STRIKE_MS.assassinate,
      crack: 0,
      skull: reduced ? FLASH_MS : STAMP_MS,
    });
  }, [s?.version]);

  return { fx, busy };
}
