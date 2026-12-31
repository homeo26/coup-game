/**
 * Background music — three cues on one theme (scripts/music/), cross-fading:
 *   menu  "Court at Night"       ney, harp and strings over a drone
 *   table "The Claim"            the Coup table: darbuka, pizzicato ostinato, cello and violins
 *   sh    "Chamber of Whispers"  the Secret Hitler table: the theme in D minor as a march
 * All three share one leitmotif in D Hijaz (a fifth up, then the Hijaz tetrachord back down).
 *
 * Players live on a global so a module re-evaluation (Fast Refresh, or a
 * double import) can't leave a second loop playing underneath.
 */
import { Platform } from 'react-native';
import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import { ensureAudioMode } from './sound';

export type Scene = 'menu' | 'table' | 'sh';

const SOURCES: Record<Scene, number> = {
  menu: require('../assets/sounds/music-menu.m4a'),
  table: require('../assets/sounds/music-table.m4a'),
  sh: require('../assets/sounds/music-sh.m4a'),
};
const PEAK: Record<Scene, number> = { menu: 0.5, table: 0.42, sh: 0.42 };
const FADE_MS = 700;

interface Store {
  players?: Partial<Record<Scene, AudioPlayer>>;
  scene?: Scene;
  timers?: ReturnType<typeof setInterval>[];
}
const g = globalThis as unknown as { __coupMusic?: Store };
const store: Store = (g.__coupMusic = g.__coupMusic ?? {});
store.players = store.players ?? {};
store.timers = store.timers ?? [];

let enabled = false;

/** Browsers refuse audio before the first tap; until then the web build waits (see the end of the file). */
const mayStart = () =>
  Platform.OS !== 'web' ||
  (navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive !== false;

function player(scene: Scene): AudioPlayer | null {
  try {
    let p = store.players![scene];
    if (!p) {
      p = createAudioPlayer(SOURCES[scene]);
      p.loop = true;
      p.volume = 0;
      store.players![scene] = p;
    }
    return p;
  } catch {
    return null;
  }
}

/** Ramp a player's volume, starting or pausing it around the fade. */
function fade(scene: Scene, to: number) {
  if (!mayStart()) return; // web: nothing to fade (or download) before the first tap
  const p = player(scene);
  if (!p) return;
  try {
    if (to > 0 && !p.playing) p.play();
  } catch {}
  const steps = 14;
  const from = p.volume ?? 0;
  let i = 0;
  const id = setInterval(() => {
    i += 1;
    const v = from + ((to - from) * i) / steps;
    try {
      p.volume = Math.max(0, Math.min(1, v));
      if (i >= steps) {
        clearInterval(id);
        if (to === 0) p.pause();
      }
    } catch {
      clearInterval(id);
    }
  }, FADE_MS / steps);
  store.timers!.push(id);
}

/** Switch scenes (no-op when already there). Silent unless start() ran. */
export function setScene(scene: Scene) {
  if (store.scene === scene) return;
  const previous = store.scene;
  store.scene = scene;
  if (!enabled) return;
  if (previous) fade(previous, 0);
  fade(scene, PEAK[scene]);
}

export function start(scene: Scene = store.scene ?? 'menu') {
  try {
    ensureAudioMode();
    enabled = true;
    store.scene = scene;
    (Object.keys(SOURCES) as Scene[]).forEach((s) => {
      if (s !== scene) fade(s, 0);
    });
    fade(scene, PEAK[scene]);
  } catch {
    // music must never break the app
  }
}

/**
 * Keep the current scene alive: audio focus changes, codec pressure or a
 * device quirk can silently stop it, so callers can poll this cheaply.
 */
export function ensurePlaying() {
  if (!enabled || !store.scene) return;
  const p = store.players![store.scene];
  try {
    if (p && !p.playing && mayStart()) {
      p.volume = PEAK[store.scene];
      p.play();
    }
  } catch {}
}

export function stop() {
  enabled = false;
  try {
    (Object.keys(SOURCES) as Scene[]).forEach((s) => {
      const p = store.players![s];
      if (p?.playing) p.pause();
    });
  } catch {}
}

// Browsers only start audio from a tap, so the web build creates and starts
// the loop on one, and retries on each later tap. It checks `paused`: the web
// player reports `playing` as soon as play() is called, even when refused.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const kick = () => {
    const p = enabled && store.scene ? player(store.scene) : null;
    if (p?.paused) {
      p.volume = PEAK[store.scene!];
      p.play();
    }
  };
  for (const ev of ['touchend', 'pointerup', 'keydown']) document.addEventListener(ev, kick, true);
}
