/**
 * New game-log entries between two states. Both engines cap their log (LOG_CAP), so once a
 * long game fills it the length stops growing and old entries drop off the front: compare
 * the logs themselves, not their lengths.
 */
export interface Entry {
  key: string;
  params?: Record<string, string | number>;
}

const same = (a: Entry, b: Entry) => JSON.stringify(a) === JSON.stringify(b);

/** Entries in `cur` that `prev` didn't have. A new game (a shorter, unrelated log) returns all of `cur`. */
export function freshEntries<E extends Entry>(prev: E[], cur: E[]): E[] {
  if (prev.length === 0) return cur;
  for (let shift = 0; shift <= prev.length; shift++) {
    const kept = prev.length - shift;
    if (kept > cur.length) continue;
    let ok = true;
    for (let i = 0; i < kept && ok; i++) ok = same(prev[shift + i], cur[i]);
    if (ok) return cur.slice(kept);
  }
  return cur;
}
