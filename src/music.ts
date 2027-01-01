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
const SCENES = Object.keys(SOURCES) as Scene[];
const PEAK: Record<Scene, number> = { menu: 0.5, table: 0.42, sh: 0.42 };
const FADE_MS = 700;
const WEB = Platform.OS === 'web';

interface Store {
  players?: Partial<Record<Scene, AudioPlayer>>;
  scene?: Scene;
  /** The one running fade per scene: a new fade replaces it instead of racing it. */
  fades?: Partial<Record<Scene, ReturnType<typeof setInterval>>>;
  /** Web: playback position at the last check, to spot a loop that has stalled. */
  lastTime?: Partial<Record<Scene, number>>;
  stalled?: Partial<Record<Scene, number>>;
}
const g = globalThis as unknown as { __coupMusic?: Store };
const store: Store = (g.__coupMusic = g.__coupMusic ?? {});
store.players = store.players ?? {};
store.fades = store.fades ?? {};
store.lastTime = store.lastTime ?? {};
store.stalled = store.stalled ?? {};

let enabled = false;

type Activation = { userActivation?: { hasBeenActive: boolean; isActive: boolean } };

/** Web: the browser lets this page play sound without a tap (see probeAutoplay). */
let autoplayAllowed = false;

/**
 * Browsers refuse sound before the first tap, unless they let this site autoplay (an installed
 * app on Android, a site the visitor plays often in desktop Chrome). Until one of those, the web
 * build waits (see the end of the file).
 */
const mayStart = () =>
  !WEB ||
  autoplayAllowed ||
  (navigator as Activation).userActivation?.hasBeenActive !== false;

// 10 ms of silence: asking the browser to play it answers "may this page autoplay?" without
// downloading a music loop first.
const SILENCE =
  'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgI' +
  'CAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
let probed = false;

/** Web: start the music as the page renders wherever the browser allows it. */
function probeAutoplay() {
  if (probed || !WEB || typeof Audio === 'undefined') return;
  probed = true;
  const policy = (navigator as { getAutoplayPolicy?: (t: string) => string }).getAutoplayPolicy;
  if (policy && policy.call(navigator, 'mediaelement') !== 'allowed') return; // Firefox answers directly
  const probe = new Audio(SILENCE);
  probe.volume = 0;
  probe
    .play()
    .then(() => {
      probe.pause();
      autoplayAllowed = true;
      if (enabled) start();
    })
    .catch(() => {}); // refused: the first tap starts it instead
}

type WebPlayer = AudioPlayer & { media?: HTMLAudioElement };

/**
 * Whether the loop is actually sounding. On web the player's `playing` flag turns true as soon
 * as play() is called, even when the browser refuses it, so ask the media element instead.
 */
function sounding(p: AudioPlayer): boolean {
  return WEB ? !p.paused : p.playing;
}

/**
 * Start a player. On web the element's play() promise is caught here: a pause that lands
 * before it resolves (a quick cross-fade, the first-tap priming) rejects it, which is expected.
 */
function playLoop(p: AudioPlayer) {
  const media = (p as WebPlayer).media;
  if (WEB && media) media.play().catch(() => {}); // onplay updates the player's own state
  else p.play();
}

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

function cancelFade(scene: Scene) {
  const id = store.fades![scene];
  if (id) clearInterval(id);
  delete store.fades![scene];
}

/** Ramp a player's volume, starting or pausing it around the fade. */
function fade(scene: Scene, to: number) {
  if (!mayStart()) return; // web: nothing to fade (or download) before the first tap
  const p = to > 0 ? player(scene) : store.players![scene];
  if (!p) return;
  cancelFade(scene);
  try {
    if (to > 0 && !sounding(p)) playLoop(p);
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
        cancelFade(scene);
        if (to === 0) p.pause();
      }
    } catch {
      cancelFade(scene);
    }
  }, FADE_MS / steps);
  store.fades![scene] = id;
}

/**
 * Switch scenes (no-op when already there). The scene is remembered while the
 * music is off or in the background, so the right loop comes back with it.
 */
export function setScene(scene: Scene) {
  if (store.scene === scene) return;
  const previous = store.scene;
  store.scene = scene;
  if (!enabled) return;
  if (previous) fade(previous, 0);
  fade(scene, PEAK[scene]);
}

/** Start the music on `scene`, or on the scene last set. */
export function start(scene: Scene = store.scene ?? 'menu') {
  try {
    ensureAudioMode();
    enabled = true;
    store.scene = scene;
    probeAutoplay();
    SCENES.forEach((s) => {
      if (s !== scene) fade(s, 0);
    });
    fade(scene, PEAK[scene]);
  } catch {
    // music must never break the app
  }
}

/** Replace a player whose loop has stalled or failed to load (web). */
function rebuild(scene: Scene) {
  cancelFade(scene);
  try {
    store.players![scene]?.remove();
  } catch {}
  delete store.players![scene];
  delete store.lastTime![scene];
  delete store.stalled![scene];
  const p = player(scene);
  if (!p) return;
  p.volume = PEAK[scene];
  try {
    playLoop(p);
  } catch {}
}

/**
 * Keep the current scene alive and the others quiet: audio focus changes, an interrupted or
 * refused play(), a stalled download or a device quirk can silently stop it, so callers poll
 * this cheaply.
 */
export function ensurePlaying() {
  if (!enabled || !store.scene || !mayStart()) return;
  const scene = store.scene;
  try {
    SCENES.forEach((s) => {
      const q = store.players![s];
      if (s !== scene && q && sounding(q) && !store.fades![s]) fade(s, 0);
    });
    const p = player(scene);
    if (!p) return;
    const media = (p as WebPlayer).media;
    if (WEB && media?.error) {
      rebuild(scene);
      return;
    }
    if (!sounding(p)) {
      cancelFade(scene);
      p.volume = PEAK[scene];
      playLoop(p);
      return;
    }
    if (!store.fades![scene] && p.volume < PEAK[scene] * 0.9) p.volume = PEAK[scene];
    if (WEB && media) {
      // sounding but not moving for two checks in a row: the element has stalled
      const t = media.currentTime;
      store.stalled![scene] = t === store.lastTime![scene] ? (store.stalled![scene] ?? 0) + 1 : 0;
      store.lastTime![scene] = t;
      if (store.stalled![scene]! >= 2) rebuild(scene);
    }
  } catch {}
}

export function stop() {
  enabled = false;
  SCENES.forEach((s) => {
    cancelFade(s);
    try {
      store.players![s]?.pause();
    } catch {}
  });
}

// Where the browser doesn't allow autoplay, audio starts only from a tap. The web build
// creates and starts the loop on one, retries on every later tap, and on the first tap also primes the
// other loops: Safari refuses play() on an element that was never started from
// a tap, which would leave the table music silent until the player next touched
// the screen.
if (WEB && typeof document !== 'undefined') {
  let primed = false;
  const kick = () => {
    if (!enabled || !store.scene) return;
    // a touch's pointerdown doesn't unlock audio yet; its pointerup / touchend will
    const act = (navigator as Activation).userActivation;
    if (!autoplayAllowed && act && !act.isActive) return;
    if (!primed) {
      primed = true;
      SCENES.forEach((s) => {
        if (s === store.scene) return;
        const q = player(s);
        if (!q || sounding(q)) return;
        try {
          q.muted = true; // iOS ignores volume, so mute the priming play
          q.volume = 0;
          playLoop(q);
          setTimeout(() => {
            if (store.scene !== s && !store.fades![s]) q.pause();
            q.muted = false;
          }, 250);
        } catch {}
      });
    }
    const p = player(store.scene);
    if (p && !sounding(p)) {
      cancelFade(store.scene);
      p.volume = PEAK[store.scene];
      playLoop(p);
    }
  };
  // pointerdown / mousedown: a mouse press unlocks audio, so the music starts on the press
  for (const ev of ['pointerdown', 'mousedown', 'touchend', 'pointerup', 'keydown']) {
    document.addEventListener(ev, kick, true);
  }
}
