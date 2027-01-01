/**
 * Kill effects, drawn on the victim's seat: a blade slash for an assassination
 * (and a Secret Hitler execution), a shockwave with debris for a coup, the lost
 * card cracking apart, and the skull stamped on a player who is out.
 *
 * Every overlay ignores touches and animates only transforms and opacity. With
 * reduced motion each effect is a short fade.
 */
import React, { useEffect, useId } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  Extrapolation,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Role } from '../engine/types';
import { InfluenceCard } from './InfluenceCard';

export type StrikeKind = 'assassinate' | 'coup';
/** Why a card was lost: a blow, or a challenge that went wrong. */
export type LossKind = StrikeKind | 'challenge';

/** One effect to play: a new `key` remounts it, `delay` holds it back (ms). */
export interface FxCue {
  key: number;
  delay: number;
}

export interface SeatFx {
  strike?: FxCue & { kind: StrikeKind };
  /** By card index: the cards this seat just lost. */
  cracks?: Record<number, FxCue & { kind: LossKind }>;
  skull?: FxCue;
}

/** The attack's flight across the table before the blow lands on the seat. */
export const IMPACT_MS = 430;
export const STRIKE_MS: Record<StrikeKind, number> = { assassinate: 620, coup: 820 };
export const CRACK_MS: Record<LossKind, number> = { assassinate: 640, coup: 700, challenge: 540 };
/** The card breaks this long after the blow lands. */
export const CRACK_AFTER: Record<StrikeKind, number> = { assassinate: 110, coup: 160 };
/** The skull lands this long after the card starts to break (or the slash). */
export const SKULL_AFTER = 380;
export const STAMP_MS = 460;
/** Reduced motion: every effect is a fade this long. */
export const FLASH_MS = 320;

const CLAMP = Extrapolation.CLAMP;
const WEB = Platform.OS === 'web';

/** 0→1 over `ms`, after `delay`; runs even with reduced motion (callers pick the variant). */
function useProgress(ms: number, delay: number): SharedValue<number> {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(
      delay,
      withTiming(1, { duration: ms, easing: Easing.linear, reduceMotion: ReduceMotion.Never }),
      ReduceMotion.Never,
    );
  }, [t, ms, delay]);
  return t;
}

/** SVG gradient ids are global on web, so each drawing gets its own. */
function useSvgId(prefix: string): string {
  return prefix + useId().replace(/[^a-zA-Z0-9]/g, '');
}

/** A soft radial glow, used for the red flash and the coup's core. */
function Glow({ d, inner, outer }: { d: number; inner: string; outer: string }) {
  const id = useSvgId('glow');
  return (
    <Svg width={d} height={d}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={inner} stopOpacity={0.9} />
          <Stop offset="0.55" stopColor={outer} stopOpacity={0.5} />
          <Stop offset="1" stopColor={outer} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={d / 2} cy={d / 2} r={d / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/* The blow on the seat                                                */
/* ------------------------------------------------------------------ */

/**
 * The blow landing on a seat, centred on `center` (the avatar's middle in the
 * parent). `size` is the avatar's diameter; `mirror` flips the slash for RTL.
 */
export function StrikeFx({
  kind,
  size,
  delay,
  center,
  mirror,
}: {
  kind: StrikeKind;
  size: number;
  delay: number;
  center: { x: number; y: number };
  mirror?: boolean;
}) {
  const reduced = useReducedMotion();
  const t = useProgress(reduced ? FLASH_MS : STRIKE_MS[kind], delay);
  const box = Math.round(size * (kind === 'coup' ? 3.4 : 2.6));
  return (
    <View
      pointerEvents="none"
      testID={kind === 'coup' ? 'kill-fx-shockwave' : 'kill-fx-slash'}
      style={[
        styles.box,
        { width: box, height: box, left: center.x - box / 2, top: center.y - box / 2 },
        mirror && styles.mirror,
      ]}
    >
      {reduced ? (
        <Flash t={t} d={size * 1.7} kind={kind} />
      ) : kind === 'coup' ? (
        <Shockwave t={t} size={size} box={box} />
      ) : (
        <Slash t={t} size={size} box={box} />
      )}
    </View>
  );
}

/** Reduced motion: the seat only glows and fades. */
function Flash({ t, d, kind }: { t: SharedValue<number>; d: number; kind: StrikeKind }) {
  const st = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.25, 1], [0, 0.8, 0], CLAMP),
  }));
  return (
    <Animated.View style={[styles.center, st]}>
      {kind === 'coup' ? (
        <Glow d={d} inner="#fff1d6" outer="#ff8a3c" />
      ) : (
        <Glow d={d} inner="#ff5a5a" outer="#d9534f" />
      )}
    </Animated.View>
  );
}

/** A bright crescent blade drawn across the seat, over a red flash. */
function Slash({ t, size, box }: { t: SharedValue<number>; size: number; box: number }) {
  const gid = useSvgId('blade');
  const L = Math.round(box * 0.94);
  const H = Math.max(10, Math.round(size * 0.34));
  // a crescent: thick in the middle, tapering to both tips
  const blade =
    `M0 ${H * 0.62} Q ${L * 0.5} ${-H * 0.45} ${L} ${H * 0.38} ` +
    `Q ${L * 0.5} ${H * 0.28} 0 ${H * 0.62} Z`;
  const flash = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0.06, 0.2, 0.8], [0, 0.9, 0], CLAMP),
    transform: [{ scale: interpolate(t.value, [0.06, 0.65], [0.7, 1.25], CLAMP) }],
  }));
  // after the cut the blade thins out and keeps travelling a little
  const arm = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.03, 0.4, 0.82], [0, 1, 1, 0], CLAMP),
    transform: [
      { rotate: '30deg' },
      { translateX: interpolate(t.value, [0.3, 0.9], [0, L * 0.14], CLAMP) },
      { scaleY: interpolate(t.value, [0.3, 0.9], [1, 0.2], CLAMP) },
    ],
  }));
  // a window sliding over the still blade reveals it from one end: fast in
  const wipe = (sign: number) =>
    useAnimatedStyle(() => {
      const k = Math.min(1, t.value / 0.26);
      return { transform: [{ translateX: sign * L * Math.pow(1 - k, 2) }] };
    });
  const outer = wipe(-1);
  const inner = wipe(1);
  return (
    <>
      <Animated.View style={[styles.center, flash]}>
        <Glow d={size * 1.8} inner="#ff4a4a" outer="#d9534f" />
      </Animated.View>
      <Animated.View style={[styles.center, arm]}>
        <Animated.View style={[{ width: L, height: H, overflow: 'hidden' }, outer]}>
          <Animated.View style={inner}>
            <Svg width={L} height={H} style={styles.visible}>
              <Defs>
                <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#ffffff" stopOpacity={0} />
                  <Stop offset="0.3" stopColor="#ffd6d6" stopOpacity={0.75} />
                  <Stop offset="0.62" stopColor="#ffffff" stopOpacity={1} />
                  <Stop offset="0.88" stopColor="#ff6b6b" stopOpacity={0.85} />
                  <Stop offset="1" stopColor="#ff3030" stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Path
                d={blade}
                fill="none"
                stroke="#ff2a2a"
                strokeOpacity={0.35}
                strokeWidth={H * 0.3}
              />
              <Path d={blade} fill={`url(#${gid})`} />
            </Svg>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </>
  );
}

/** Seeded so the debris keeps its shape across renders. */
function rand(i: number, n: number): number {
  const x = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

type BitKind = 'shard' | 'dust' | 'ember';
const DEBRIS = Array.from({ length: 12 }, (_, i) => ({
  kind: (i % 4 === 0 ? 'ember' : i % 3 === 0 ? 'dust' : 'shard') as BitKind,
  angle: (i / 12) * Math.PI * 2 + (rand(i, 1) - 0.5) * 0.5,
  speed: 0.8 + rand(i, 2) * 0.8,
  spin: (rand(i, 3) - 0.5) * 540,
  scale: 0.7 + rand(i, 4) * 0.6,
}));

/** A coup: a white-hot core, two shockwave rings and debris thrown outward. */
function Shockwave({ t, size, box }: { t: SharedValue<number>; size: number; box: number }) {
  const D = Math.round(size * 1.05);
  const core = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.05, 0.42], [0, 1, 0], CLAMP),
    transform: [{ scale: interpolate(t.value, [0, 0.42], [0.5, 1.7], CLAMP) }],
  }));
  const ring = (from: number, to: number, grow: number, alpha: number) =>
    useAnimatedStyle(() => {
      const k = interpolate(t.value, [from, to], [0, 1], CLAMP);
      const e = 1 - Math.pow(1 - k, 3);
      return {
        opacity: k === 0 ? 0 : alpha * (1 - k),
        transform: [{ scale: 0.4 + grow * e }],
      };
    });
  const ringA = ring(0, 0.62, 2.6, 0.95);
  const ringB = ring(0.08, 0.8, 2.0, 0.6);
  return (
    <>
      <Animated.View style={[styles.center, core]}>
        <Glow d={size * 1.5} inner="#fff6e0" outer="#ff9a3c" />
      </Animated.View>
      <Animated.View
        style={[styles.ring, { width: D, height: D, borderRadius: D / 2, borderWidth: 3 }, ringA]}
      />
      <Animated.View
        style={[
          styles.ring,
          styles.ringSoft,
          { width: D, height: D, borderRadius: D / 2, borderWidth: 7 },
          ringB,
        ]}
      />
      {DEBRIS.map((b, i) => (
        <Bit key={i} t={t} size={size} box={box} {...b} />
      ))}
    </>
  );
}

function Bit({
  t,
  size,
  box,
  kind,
  angle,
  speed,
  spin,
  scale,
}: {
  t: SharedValue<number>;
  size: number;
  box: number;
  kind: BitKind;
  angle: number;
  speed: number;
  spin: number;
  scale: number;
}) {
  const rel = kind === 'dust' ? 0.2 : kind === 'ember' ? 0.06 : 0.09;
  const w = Math.max(3, Math.round(size * rel * scale));
  const h = kind === 'shard' ? Math.round(w * 1.6) : w;
  const reach = size * (kind === 'dust' ? 0.75 : 1.25) * speed;
  const fall = kind === 'dust' ? 0 : size * 0.7;
  const st = useAnimatedStyle(() => {
    const e = 1 - Math.pow(1 - t.value, 3);
    return {
      opacity: interpolate(t.value, [0, 0.04, 0.55, 1], [0, 1, 1, 0], CLAMP),
      transform: [
        { translateX: Math.cos(angle) * reach * e },
        { translateY: Math.sin(angle) * reach * e + fall * t.value * t.value },
        { rotate: `${spin * t.value}deg` },
        { scale: kind === 'dust' ? 0.6 + t.value : 1 },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.bit,
        kind === 'shard' ? styles.shard : kind === 'dust' ? styles.dust : styles.ember,
        { width: w, height: h, left: box / 2 - w / 2, top: box / 2 - h / 2 },
        kind !== 'shard' && { borderRadius: w / 2 },
        st,
      ]}
    />
  );
}

/** A small jolt of the seat itself when the blow lands. */
export function useRecoil(strike?: FxCue & { kind: StrikeKind }, dir = 1) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const s = useSharedValue(1);
  useEffect(() => {
    if (!strike || reduced) return;
    if (strike.kind === 'coup') {
      s.value = withDelay(
        strike.delay,
        withSequence(
          withTiming(0.86, { duration: 70 }),
          withTiming(1.05, { duration: 140 }),
          withTiming(1, { duration: 160 }),
        ),
      );
    } else {
      x.value = withDelay(
        strike.delay + 40,
        withSequence(
          withTiming(5 * dir, { duration: 60 }),
          withTiming(-2 * dir, { duration: 110 }),
          withTiming(0, { duration: 140 }),
        ),
      );
    }
  }, [strike?.key]);
  return useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scale: s.value }] }));
}

/* ------------------------------------------------------------------ */
/* The lost card                                                       */
/* ------------------------------------------------------------------ */

/** Angle of the break on the card: an assassination cuts along the card's own strike. */
const CUT: Record<LossKind, number> = { assassinate: -32, coup: 14, challenge: 66 };

/**
 * The lost card breaking, laid over the dead card the table draws underneath.
 * It covers that card until `delay` (face-down when `faceDown`), turns it over
 * if needed, cracks it and lets the halves fall apart to reveal it.
 */
export function CardCrack(props: {
  role: Role;
  kind: LossKind;
  width: number;
  delay: number;
  faceDown?: boolean;
  /** Match the card's own tilt (InfluenceCard `tilt`). */
  tilt?: number;
}) {
  const reduced = useReducedMotion();
  return reduced ? <CrackFlash {...props} /> : <CrackSplit {...props} />;
}

function CrackFlash({ width, delay, tilt = 0 }: Parameters<typeof CardCrack>[0]) {
  const t = useProgress(FLASH_MS, delay);
  const st = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.3, 1], [0, 0.55, 0], CLAMP),
  }));
  return (
    <Animated.View
      pointerEvents="none"
      testID="kill-fx-crack"
      style={[
        styles.cardFlash,
        { width, height: Math.round(width * 1.42), transform: [{ rotate: `${tilt}deg` }] },
        st,
      ]}
    />
  );
}

function CrackSplit({
  role,
  kind,
  width: W,
  delay,
  faceDown,
  tilt = 0,
}: Parameters<typeof CardCrack>[0]) {
  const H = Math.round(W * 1.42);
  const t = useProgress(CRACK_MS[kind], delay);
  const theta = CUT[kind];
  const S = Math.ceil(Math.hypot(W, H)) + 2;
  const gap = W * (kind === 'coup' ? 0.13 : kind === 'assassinate' ? 0.1 : 0.06);
  const slide = W * (kind === 'assassinate' ? 0.12 : kind === 'challenge' ? 0.02 : 0);
  const hinge = kind === 'coup' ? 7 : kind === 'assassinate' ? 2 : 3;
  const kick = kind === 'coup' ? 1 : kind === 'assassinate' ? 0.35 : 0;
  // a small seat card grows while it breaks, so the break reads at a glance
  const pop = W < 60 ? 1.5 : 1.05;

  // knocked: the card jumps and wobbles as it turns over
  const jolt = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${tilt}deg` },
      { scale: interpolate(t.value, [0.04, 0.18, 0.72, 1], [1, pop, pop, 1], CLAMP) },
      { translateY: interpolate(t.value, [0.08, 0.17, 0.3], [0, -0.14 * H * kick, 0], CLAMP) },
      {
        rotate: `${interpolate(t.value, [0.08, 0.17, 0.25, 0.34], [0, -7, 4, 0], CLAMP) * kick}deg`,
      },
    ],
  }));
  const back = useAnimatedStyle(() => ({
    opacity: faceDown && t.value < 0.11 ? 1 : 0,
    transform: [{ scaleX: interpolate(t.value, [0, 0.11], [1, 0.02], CLAMP) }],
  }));
  const face = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0.55, 1], [1, 0], CLAMP),
    transform: [{ scaleX: faceDown ? interpolate(t.value, [0.11, 0.22], [0.02, 1], CLAMP) : 1 }],
  }));
  const half = (sign: number) =>
    useAnimatedStyle(() => {
      const k = interpolate(t.value, [0.36, 1], [0, 1], CLAMP);
      const e = 1 - Math.pow(1 - k, 2);
      return {
        transform: [
          { translateX: sign * slide * e },
          { translateY: sign * gap * e },
          { rotate: `${sign * hinge * e}deg` },
        ],
      };
    });
  const top = half(-1);
  const bottom = half(1);
  const crack = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0.24, 0.3, 0.45, 0.68], [0, 1, 1, 0], CLAMP),
  }));
  const glint = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0.24, 0.28, 0.5], [0, 1, 0], CLAMP),
    transform: [{ scale: interpolate(t.value, [0.24, 0.5], [0.3, 1.6], CLAMP) }],
  }));

  const cardAt = (top0: number) => (
    <View
      style={{
        position: 'absolute',
        left: (S - W) / 2,
        top: top0,
        transform: [{ rotate: `${-theta}deg` }],
      }}
    >
      <InfluenceCard role={role} width={W} />
    </View>
  );
  return (
    <Animated.View
      pointerEvents="none"
      testID="kill-fx-crack"
      style={[styles.card, { width: W, height: H }, jolt]}
    >
      {faceDown ? (
        <Animated.View style={[StyleSheet.absoluteFill, back]}>
          <InfluenceCard width={W} />
        </Animated.View>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, face]}>
        {/* the cut runs through the card's centre: a square turned to its angle,
            halved, each half showing the card turned back upright */}
        <View
          style={{
            position: 'absolute',
            width: S,
            height: S,
            left: (W - S) / 2,
            top: (H - S) / 2,
            transform: [{ rotate: `${theta}deg` }],
          }}
        >
          <Animated.View style={[StyleSheet.absoluteFill, top]}>
            <View style={[styles.clip, { width: S, height: S / 2, top: 0 }]}>
              {cardAt((S - H) / 2)}
            </View>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, bottom]}>
            <View style={[styles.clip, { width: S, height: S / 2, top: S / 2 }]}>
              {cardAt((S - H) / 2 - S / 2)}
            </View>
          </Animated.View>
        </View>
        <Animated.View style={[StyleSheet.absoluteFill, crack]}>
          <CrackLines w={W} h={H} theta={theta} branches={kind === 'coup'} />
        </Animated.View>
        <Animated.View
          style={[
            styles.glint,
            { width: W * 0.5, height: W * 0.5, left: W * 0.25, top: H / 2 - W * 0.25 },
            glint,
          ]}
        >
          <Glow d={W * 0.5} inner="#ffffff" outer="#fff3d6" />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/** A jagged crack through the card's centre at `theta` degrees, in card space. */
function CrackLines({
  w,
  h,
  theta,
  branches,
}: {
  w: number;
  h: number;
  theta: number;
  branches: boolean;
}) {
  const a = (theta * Math.PI) / 180;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  // distance from the centre to the card's edge along the cut
  const reach = Math.min(
    w / 2 / Math.max(0.001, Math.abs(ux)),
    h / 2 / Math.max(0.001, Math.abs(uy)),
  );
  const at = (d: number, j: number) => `${w / 2 + ux * d - uy * j} ${h / 2 + uy * d + ux * j}`;
  const jag = w * 0.05;
  const steps = [-1, -0.72, -0.45, -0.2, 0, 0.24, 0.5, 0.76, 1];
  let d = `M${at(steps[0] * reach, 0)}`;
  steps.slice(1).forEach((s, i) => {
    const j = Math.abs(s) === 1 ? 0 : (i % 2 ? 1 : -1) * jag;
    d += ` L${at(s * reach, j)}`;
  });
  if (branches) {
    for (const [s, turn] of [[-0.45, 55], [0.5, -50], [0.24, 60]] as const) {
      const b = ((theta + turn) * Math.PI) / 180;
      const x0 = w / 2 + ux * s * reach;
      const y0 = h / 2 + uy * s * reach;
      const len = reach * 0.32;
      const xm = x0 + Math.cos(b) * len * 0.5 + jag * 0.5;
      d += ` M${x0} ${y0} L${xm} ${y0 + Math.sin(b) * len * 0.5}`;
      d += ` L${x0 + Math.cos(b) * len} ${y0 + Math.sin(b) * len}`;
    }
  }
  return (
    <Svg width={w} height={h} style={styles.visible}>
      <Path
        d={d}
        fill="none"
        stroke="#15171c"
        strokeOpacity={0.85}
        strokeWidth={Math.max(1.6, w * 0.055)}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Path
        d={d}
        fill="none"
        stroke="#fff8e6"
        strokeWidth={Math.max(0.8, w * 0.022)}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/* Out of the game                                                     */
/* ------------------------------------------------------------------ */

/**
 * An avatar that greys out with a skull on it once its player is out. With a
 * `stamp` cue the skull lands like a stamp, with a small bounce; without one
 * (a walk-out, or joining a game in progress) it simply fades in.
 */
export function DeadAvatar({
  dead,
  size,
  stamp,
  icon = 'skull',
  children,
}: {
  dead: boolean;
  size: number;
  stamp?: FxCue;
  icon?: keyof typeof Ionicons.glyphMap;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const p = useSharedValue(dead ? 1 : 0);
  useEffect(() => {
    if (!dead) {
      p.value = 0;
      return;
    }
    if (stamp) {
      p.value = 0;
      p.value = withDelay(
        stamp.delay,
        withTiming(1, {
          duration: reduced ? FLASH_MS : STAMP_MS,
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        }),
        ReduceMotion.Never,
      );
    } else if (p.value < 1) {
      p.value = withTiming(1, { duration: 260, reduceMotion: ReduceMotion.Never });
    }
  }, [dead, stamp?.key]);

  const face = useAnimatedStyle(() => {
    const k = interpolate(p.value, [0.45, 1], [0, 1], CLAMP);
    return {
      opacity: 1 - 0.55 * k,
      transform: [
        {
          scale: reduced ? 1 : interpolate(p.value, [0.5, 0.6, 0.8, 1], [1, 0.9, 1.04, 1], CLAMP),
        },
      ],
      ...(WEB ? { filter: k > 0 ? `grayscale(${k})` : 'none' } : null),
    };
  });
  const veil = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.45, 0.8], [0, 1], CLAMP),
  }));
  const skull = useAnimatedStyle(() =>
    reduced
      ? { opacity: p.value, transform: [{ rotate: '-10deg' }] }
      : {
          opacity: interpolate(p.value, [0, 0.22], [0, 1], CLAMP),
          transform: [
            { scale: interpolate(p.value, [0, 0.55, 0.75, 1], [2.5, 0.86, 1.06, 1], CLAMP) },
            { rotate: `${interpolate(p.value, [0, 0.55, 1], [-32, -8, -10], CLAMP)}deg` },
          ],
        },
  );
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={round}>
      <Animated.View
        style={[face, dead && Platform.OS === 'android' ? { filter: 'grayscale(1)' } : null]}
      >
        {children}
      </Animated.View>
      {dead ? (
        <>
          <Animated.View pointerEvents="none" style={[styles.veil, round, veil]} />
          <Animated.View
            pointerEvents="none"
            testID="dead-skull"
            style={[styles.skull, round, skull]}
          >
            <Ionicons
              name={icon}
              size={Math.round(size * 0.56)}
              color={icon === 'skull' ? '#e6e8ed' : '#a7adba'}
              style={styles.skullGlyph}
            />
          </Animated.View>
        </>
      ) : null}
      {dead && stamp ? (
        <View pointerEvents="none" testID="kill-fx-skull" style={[styles.skull, round]}>
          {reduced ? null : <StampBurst p={p} size={size} />}
        </View>
      ) : null}
    </View>
  );
}

/** The dust ring kicked up as the skull lands. */
function StampBurst({ p, size }: { p: SharedValue<number>; size: number }) {
  const ring = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.52, 0.58, 1], [0, 0.75, 0], CLAMP),
    transform: [{ scale: interpolate(p.value, [0.52, 1], [0.9, 1.9], CLAMP) }],
  }));
  return (
    <>
      <Animated.View
        style={[styles.stampRing, { width: size, height: size, borderRadius: size / 2 }, ring]}
      />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Speck key={i} p={p} size={size} angle={(i / 6) * Math.PI * 2 + 0.4} />
      ))}
    </>
  );
}

function Speck({ p, size, angle }: { p: SharedValue<number>; size: number; angle: number }) {
  const st = useAnimatedStyle(() => {
    const r = interpolate(p.value, [0.55, 1], [size * 0.45, size * 0.9], CLAMP);
    return {
      opacity: interpolate(p.value, [0.55, 0.6, 1], [0, 0.9, 0], CLAMP),
      transform: [{ translateX: Math.cos(angle) * r }, { translateY: Math.sin(angle) * r }],
    };
  });
  return <Animated.View style={[styles.speck, st]} />;
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
  },
  mirror: { transform: [{ scaleX: -1 }] },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  visible: { overflow: 'visible' },
  ring: {
    position: 'absolute',
    borderColor: '#f6f2e8',
  },
  ringSoft: { borderColor: 'rgba(255,122,60,0.55)' },
  bit: { position: 'absolute' },
  shard: {
    backgroundColor: '#4a505c',
    borderWidth: 1,
    borderColor: '#a7adba',
    borderRadius: 1,
  },
  dust: { backgroundColor: 'rgba(176,168,156,0.38)' },
  ember: { backgroundColor: '#ffb45a' },
  card: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  cardFlash: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: 10,
    backgroundColor: '#fff6ea',
  },
  clip: {
    position: 'absolute',
    left: 0,
    overflow: 'hidden',
  },
  glint: { position: 'absolute' },
  veil: {
    position: 'absolute',
    left: 0,
    top: 0,
    backgroundColor: 'rgba(8,10,14,0.5)',
    borderWidth: 1.5,
    borderColor: 'rgba(233,235,240,0.24)',
  },
  skull: {
    position: 'absolute',
    left: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skullGlyph: {
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  stampRing: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(230,232,237,0.7)',
  },
  speck: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(214,216,222,0.9)',
  },
});
