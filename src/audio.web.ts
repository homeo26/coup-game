/**
 * Sound-effect players for the web build, on Web Audio.
 *
 * Mobile browsers only let an <audio> element make sound once it has been
 * started from a tap, and sound.ts creates its players later, when a bot
 * claims a card. Web Audio needs one tap to unlock the whole context, and
 * it starts short cues with less delay. Same surface as expo-audio's
 * player, as far as sound.ts uses it.
 */
import { Asset } from 'expo-asset';

type Source = number | string | { uri?: string } | null;

/** A cue still loading after this long is dropped rather than played late. */
const LATE_MS = 400;

let ctx: AudioContext | null = null;
function context(): AudioContext | null {
  if (ctx) return ctx;
  const AC =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  ctx = AC ? new AC() : null;
  return ctx;
}

/** Until the context runs, every tap tries to resume it (iOS also wants a sound started in the tap). */
function unlock() {
  const c = context();
  if (!c || c.state === 'running') return;
  c.resume().catch(() => {});
  const s = c.createBufferSource();
  s.buffer = c.createBuffer(1, 1, 22050);
  s.connect(c.destination);
  s.start(0);
}
if (typeof document !== 'undefined') {
  for (const ev of ['pointerdown', 'mousedown', 'touchend', 'pointerup', 'keydown']) {
    document.addEventListener(ev, unlock, true);
  }
}

const buffers = new Map<string, Promise<AudioBuffer>>();
function load(uri: string): Promise<AudioBuffer> {
  let p = buffers.get(uri);
  if (!p) {
    p = fetch(uri)
      .then((r) => {
        if (!r.ok) throw new Error(`audio ${r.status}`);
        return r.arrayBuffer();
      })
      .then((data) => new Promise<AudioBuffer>((res, rej) => context()!.decodeAudioData(data, res, rej)));
    p.catch(() => buffers.delete(uri));
    buffers.set(uri, p);
  }
  return p;
}

function uriOf(source: Source): string | null {
  if (typeof source === 'number') return Asset.fromModule(source).uri;
  if (typeof source === 'string') return source;
  return source?.uri ?? null;
}

class WebAudioPlayer {
  loop = false;
  private gain: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private node: AudioBufferSourceNode | null = null;
  private offset = 0;
  private startedAt = 0;
  private pendingSince = 0;
  private droppedAt = 0;
  private vol = 1;

  constructor(source: Source) {
    const c = context();
    const uri = uriOf(source);
    if (!c || !uri) return;
    this.gain = c.createGain();
    this.gain.connect(c.destination);
    load(uri)
      .then((b) => {
        this.buffer = b;
        if (this.pendingSince && Date.now() - this.pendingSince < LATE_MS) this.start();
        this.pendingSince = 0;
      })
      .catch(() => {});
  }

  get volume() {
    return this.vol;
  }
  set volume(v: number) {
    this.vol = v;
    if (this.gain) this.gain.gain.value = v;
  }

  /** True while sounding or about to; a cue dropped before the first tap counts too, so sound.ts doesn't retry it. */
  get playing() {
    return this.node !== null || this.pendingSince > 0 || Date.now() - this.droppedAt < 300;
  }

  play() {
    const c = context();
    if (!c || !this.gain || this.node) return;
    if (c.state !== 'running') {
      c.resume().catch(() => {});
      this.droppedAt = Date.now();
      return;
    }
    if (!this.buffer) {
      this.pendingSince = Date.now();
      return;
    }
    this.start();
  }

  pause() {
    this.pendingSince = 0;
    const n = this.node;
    if (!n) return;
    this.node = null;
    this.offset = context()!.currentTime - this.startedAt;
    try {
      n.stop();
    } catch {}
    n.disconnect();
  }

  seekTo(seconds: number) {
    const was = this.node !== null;
    if (was) this.pause();
    this.offset = seconds;
    if (was) this.start();
    return Promise.resolve();
  }

  remove() {
    this.pause();
    this.gain?.disconnect();
    this.gain = null;
  }

  private start() {
    const c = context();
    if (!c || !this.gain || !this.buffer) return;
    const n = c.createBufferSource();
    n.buffer = this.buffer;
    n.loop = this.loop;
    n.connect(this.gain);
    const at = this.offset < this.buffer.duration ? this.offset : 0;
    n.onended = () => {
      if (this.node !== n) return;
      this.node = null;
      this.offset = 0;
    };
    n.start(0, at);
    this.node = n;
    this.startedAt = c.currentTime - at;
  }
}

export type AudioPlayer = WebAudioPlayer;

export function createAudioPlayer(source: Source): AudioPlayer {
  return new WebAudioPlayer(source);
}

/** Audio modes are a native concern; browsers decide focus and the mute switch. */
export function setAudioModeAsync(_mode: unknown): Promise<void> {
  return Promise.resolve();
}
