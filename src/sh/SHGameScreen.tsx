/**
 * SHGameScreen — the Secret Hitler table.
 *
 * Layout (portrait): header (leave / room code / clock / draw pile / my role),
 * the log strip, a scrolling area with the board and the seats, and a bottom
 * sheet in flow under it that morphs by phase. The sheet pins its buttons under
 * a scrolling body, so they stay reachable on short screens. Overlays (role,
 * history, investigation result, game over) cover the screen, never the tab bar.
 *
 * Private information (roles, investigations, peeks, hands) is only drawn for
 * the seat it belongs to.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutUp,
  FlipInEasyY,
  SlideInDown,
  ZoomIn,
} from 'react-native-reanimated';
import { Theme, font, latinFont, useStyles, useTheme } from '../theme';
import { Pressy } from '../components/Pressy';
import { Avatar } from '../components/Avatar';
import { Hourglass } from '../components/Hourglass';
import { MessageSheet, SheetMessage } from '../components/MessageSheet';
import { useExecutionFx } from '../components/useKillFx';
import { useRoom } from '../net/RoomContext';
import { useSettings } from '../settings';
import { t, isRTL } from '../i18n';
import * as haptics from '../haptics';
import * as sound from '../sound';
import {
  alive,
  awaiting,
  eligibleChancellors,
  knownFascists,
  partyOf,
  playerById,
  powerTargets,
  president,
  vetoAvailable,
} from './engine';
import { HITLER_ZONE, LogEntry, SHMove, SHPlayer, SHState } from './types';
import { formatSHLog, sht } from './i18n';
import { Board } from './components/Board';
import { Seat, SeatInfo } from './components/Seat';
import { PolicyCard } from './components/PolicyCard';
import { RoleCard } from './components/RoleCard';
import { IconName, POWER_ICON, ROLE_LOOK, SH_COLORS } from './components/palette';

/* ------------------------------------------------------------------ */
/* Log                                                                 */
/* ------------------------------------------------------------------ */

function logMeta(e: LogEntry, th: Theme): { icon: IconName; color: string } {
  switch (e.key) {
    case 'shLogNominate':
      return { icon: 'ribbon-outline', color: th.colors.inkSoft };
    case 'shLogElected':
      return { icon: 'checkmark-circle', color: th.colors.success };
    case 'shLogFailed':
      return { icon: 'close-circle', color: th.colors.warning };
    case 'shLogChaos':
      return { icon: 'flash', color: th.colors.warning };
    case 'shLogEnacted':
      return e.params?.policy === 'liberal'
        ? { icon: 'shield', color: SH_COLORS.liberal }
        : { icon: 'skull', color: SH_COLORS.fascist };
    case 'shLogVetoAsked':
    case 'shLogVetoAccepted':
      return { icon: 'hand-left', color: th.colors.warning };
    case 'shLogVetoRefused':
      return { icon: 'hand-left-outline', color: th.colors.inkSoft };
    case 'shLogInvestigated':
      return { icon: POWER_ICON.investigate, color: th.colors.goldLight };
    case 'shLogSpecial':
      return { icon: POWER_ICON.special_election, color: th.colors.goldLight };
    case 'shLogPeek':
      return { icon: POWER_ICON.peek, color: th.colors.goldLight };
    case 'shLogExecuted':
      return { icon: POWER_ICON.execute, color: th.colors.danger };
    case 'shLogReshuffle':
      return { icon: 'shuffle', color: th.colors.inkSoft };
    case 'shLogLiberalsWin':
      return { icon: 'trophy', color: SH_COLORS.liberal };
    case 'shLogFascistsWin':
      return { icon: 'trophy', color: SH_COLORS.fascist };
    case 'shLogForfeit':
      return { icon: 'exit-outline', color: th.colors.inkFaint };
    case 'shLogTimeout':
      return { icon: 'time-outline', color: th.colors.warning };
    default:
      return { icon: 'ellipse-outline', color: th.colors.inkFaint };
  }
}

/** One cue per batch of events: the most important one wins. */
const LOG_CUES: [string, sound.SoundKey][] = [
  ['shLogExecuted', 'kill'],
  ['shLogEnacted', 'card'],
  ['shLogChaos', 'card'],
  ['shLogVetoAccepted', 'block'],
  ['shLogVetoAsked', 'block'],
  ['shLogVetoRefused', 'challenge'],
  ['shLogElected', 'reveal'],
  ['shLogFailed', 'fail'],
  ['shLogInvestigated', 'flip'],
  ['shLogPeek', 'flip'],
  ['shLogSpecial', 'claim'],
  ['shLogNominate', 'claim'],
  ['shLogForfeit', 'fail'],
  ['shLogReshuffle', 'shuffle'],
  ['shLogTimeout', 'error'],
];

const sameEntry = (a: LogEntry, b: LogEntry) => JSON.stringify(a) === JSON.stringify(b);

/** Entries in `cur` that `prev` didn't have (the log is capped, so it can shift). */
function freshEntries(prev: LogEntry[], cur: LogEntry[]): LogEntry[] {
  if (prev.length === 0) return cur;
  for (let shift = 0; shift <= prev.length; shift++) {
    const kept = prev.length - shift;
    if (kept > cur.length) continue;
    let ok = true;
    for (let i = 0; i < kept && ok; i++) ok = sameEntry(prev[shift + i], cur[i]);
    if (ok) return cur.slice(kept);
  }
  return cur;
}

const GOAL_KEY: Record<SHPlayer['role'], string> = {
  liberal: 'goalLiberal',
  fascist: 'goalFascist',
  hitler: 'goalHitler',
};

const REASON_KEY: Record<NonNullable<SHState['winReason']>, string> = {
  liberal_policies: 'reasonLiberalPolicies',
  fascist_policies: 'reasonFascistPolicies',
  hitler_elected: 'reasonHitlerElected',
  hitler_executed: 'reasonHitlerExecuted',
  hitler_left: 'reasonHitlerLeft',
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

interface Panel {
  title: string;
  titleColor?: string;
  sub?: string;
  body?: React.ReactNode;
  footer?: React.ReactNode;
  waiting?: boolean;
}

export function SHGameScreen() {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const { width: winW, height: winH } = useWindowDimensions();
  const { lang } = useSettings();
  void lang; // re-render on a language switch
  const { room, myId, move, leave, again, isLocal } = useRoom();
  const s = room?.game as SHState | undefined;

  const [box, setBox] = useState({ w: 0, h: 0 });
  const [sel, setSel] = useState<string | null>(null);
  const [card, setCard] = useState<number | null>(null);
  const [ballot, setBallot] = useState<boolean | null>(null);
  const [sending, setSending] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  /** One-time role reveal: face down until tapped. */
  const [reveal, setReveal] = useState<'hidden' | 'shown' | null>(null);
  /** Target of my latest investigation, shown to me once. */
  const [result, setResult] = useState<string | null>(null);
  const [notice, setNotice] = useState<SheetMessage | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [secsLeft, setSecsLeft] = useState<number | null>(null);
  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const me = s?.players.find((p) => p.id === myId);
  const owed = useMemo(() => (s ? awaiting(s) : []), [s]);
  const needsMe = !!(s && me && s.phase !== 'game_over' && owed.includes(me.id));
  const version = s?.version ?? -1;
  // Identifies the decision on the table: another player's ballot doesn't change it.
  const decision = s
    ? [s.phase, s.history.length, s.presidentIdx, s.chancellor, s.power, s.hand.length, s.vetoRefused,
        s.liberal + s.fascist].join('|')
    : '';

  // Fresh selections for every new decision
  useEffect(() => {
    setSel(null);
    setCard(null);
    setBallot(null);
  }, [decision]);

  // A gentle nudge when the game starts waiting on me
  const needed = useRef(false);
  useEffect(() => {
    if (needsMe && !needed.current) {
      haptics.medium();
      sound.play('turn');
    }
    needed.current = needsMe;
  }, [needsMe]);

  // A new game (first sight, or the version went back to 0) opens with the role reveal.
  const seenVersion = useRef(-1);
  useEffect(() => {
    if (!s) return;
    const fresh = seenVersion.current === -1 || s.version < seenVersion.current;
    seenVersion.current = s.version;
    if (fresh && s.history.length === 0 && s.phase !== 'game_over') {
      setResult(null);
      setRoleOpen(false);
      setReveal('hidden');
      sound.play('shuffle');
    }
  }, [version]);

  // My own investigation results, one at a time as they land
  const myInvestigations = useMemo(
    () => (s ? s.investigations.filter((i) => i.by === myId) : []),
    [s, myId],
  );
  const invSeen = useRef<number | null>(null);
  useEffect(() => {
    const n = myInvestigations.length;
    if (invSeen.current !== null && n > invSeen.current) {
      setResult(myInvestigations[n - 1].target);
      haptics.success();
    }
    invSeen.current = n;
  }, [myInvestigations]);

  // An executed player's seat takes the slash and the skull stamp
  const exec = useExecutionFx(s);

  // Sounds and haptics for what just happened
  const prevLog = useRef<LogEntry[] | null>(null);
  useEffect(() => {
    if (!s) return;
    const prev = prevLog.current;
    prevLog.current = s.log;
    if (!prev || s.version === 0) return;
    const fresh = freshEntries(prev, s.log);
    if (fresh.length === 0) return;
    const over = fresh.find((e) => e.key === 'shLogLiberalsWin' || e.key === 'shLogFascistsWin');
    if (over && me) {
      const won = s.winner === partyOf(me.role);
      sound.play(won ? 'win' : 'lose');
      if (won) haptics.success();
      else haptics.medium();
      return;
    }
    const cue = LOG_CUES.find(([k]) => fresh.some((e) => e.key === k));
    if (cue) sound.play(cue[1]);
    if (fresh.some((e) => e.key === 'shLogExecuted')) haptics.medium();
  }, [s?.log]);

  /**
   * Turn clock, as on the Coup table: whoever owes the decision fires the
   * timeout first, anyone else a moment later so an absent player can't
   * freeze the game.
   */
  const deadline = s?.deadlineMs ?? 0;
  const timerOn = !!s?.timerSec && deadline > 0 && s?.phase !== 'game_over';
  const firedFor = useRef(0);
  useEffect(() => {
    if (!timerOn) {
      setSecsLeft(null);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecsLeft(left);
      if (left > 0 || firedFor.current === deadline) return;
      const grace = needsMe ? 0 : 2000;
      if (Date.now() >= deadline + grace) {
        firedFor.current = deadline;
        move({ type: 'timeout' }).catch(() => {});
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [timerOn, deadline, needsMe, move]);

  if (!s || !me) return null;

  /* ----- derived ----- */

  const rtl = isRTL();
  const row = rtl ? styles.rowReverse : null;
  const rtlText = rtl ? styles.rtlText : null;
  const W = box.w || Math.min(winW, 460);
  const H = box.h || winH;
  const short = H < 600;
  const contentW = Math.min(W - 24, 436);
  const n = s.players.length;
  // As few rows as fit (seats at least 56px wide), balanced across the rows
  const maxCols = Math.max(3, Math.floor((contentW + 4) / 60));
  const cols = Math.ceil(n / Math.ceil(n / maxCols));
  const seatW = Math.min(88, Math.floor((contentW - (cols - 1) * 4) / cols));
  const sheetInnerW = W - 26; // padding and borders
  const chipCols = sheetInnerW >= 330 ? 3 : 2;
  const chipW = Math.floor((sheetInnerW - (chipCols - 1) * 6) / chipCols) - 1;
  const sheetMax = Math.round(H * (short ? 0.62 : 0.56));

  const pres = president(s);
  const nameOf = (id: string | null) => (id ? playerById(s, id)?.name ?? '' : '');
  const avatarOf = (id: string) => room!.roster.find((r) => r.id === id)?.avatar;
  const known = new Set(knownFascists(s, me.id));
  const invParty = new Map(myInvestigations.map((i) => [i.target, i.party]));
  const gone = new Set(
    s.log.filter((e) => e.key === 'shLogForfeit').map((e) => String(e.params?.a ?? '')),
  );
  const lastVotes =
    s.phase === 'vote'
      ? null
      : ([...s.history].reverse().find((g) => Object.keys(g.votes).length > 0)?.votes ?? null);
  const eligible = s.phase === 'nominate' ? eligibleChancellors(s) : [];
  const targets = powerTargets(s);
  const picking: string[] =
    needsMe && s.phase === 'nominate' ? eligible : needsMe && s.phase === 'power' ? targets : [];
  const voters = alive(s);
  const votedCount = voters.filter((p) => p.id in s.votes).length;

  const dispatch = async (m: SHMove) => {
    if (sending) return;
    setSending(true);
    try {
      haptics.light();
      sound.play('tap');
      const err = await move(m);
      if (err) {
        sound.play('error');
        haptics.medium();
        setFlash(t('moveStale'));
        if (flashTimer.current) clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(() => setFlash(null), 2400);
      }
    } catch {
      setNotice({ icon: 'cloud-offline-outline', title: sht('shName'), body: t('offline') });
    } finally {
      setSending(false);
    }
  };

  const pickPlayer = (id: string) => {
    if (!picking.includes(id)) return;
    haptics.selection();
    sound.play('select');
    setSel((cur) => (cur === id ? null : id));
  };

  const onLeave = () => {
    haptics.selection();
    setNotice({
      icon: 'exit-outline',
      title: t('leaveGameTitle'),
      body: sht(isLocal ? 'leaveBodyLocal' : 'leaveBodyOnline'),
      actionLabel: t('leave'),
      destructive: true,
      onAction: () => leave(),
    });
  };

  /* ----- seats ----- */

  const seatInfo = (p: SHPlayer): SeatInfo => {
    const isMe = p.id === me.id;
    let office: SeatInfo['office'] = null;
    if (s.phase !== 'game_over' && p.alive) {
      if (p.id === pres.id) office = 'president';
      else if (p.id === s.chancellor) office = s.phase === 'vote' ? 'candidate' : 'chancellor';
    }
    let know: SeatInfo['know'] = null;
    if (isMe) know = reveal === 'hidden' ? null : { role: p.role };
    else if (known.has(p.id)) know = { role: p.role };
    else if (invParty.has(p.id)) know = { party: invParty.get(p.id)! };
    return {
      id: p.id,
      name: p.name,
      avatar: avatarOf(p.id),
      isMe,
      alive: p.alive,
      gone: !p.alive && gone.has(p.name),
      office,
      termLocked:
        s.phase === 'nominate' && p.alive && p.id !== pres.id && !eligible.includes(p.id),
      know,
      ballot: lastVotes && p.id in lastVotes ? lastVotes[p.id] : null,
      voting: s.phase === 'vote' && p.alive ? (p.id in s.votes ? 'done' : 'waiting') : null,
      selectable: picking.includes(p.id),
      selected: sel === p.id,
    };
  };

  /* ----- shared sheet pieces ----- */

  const btn = (
    label: string,
    onPress: () => void,
    kind: 'primary' | 'danger' | 'neutral' | 'warn' = 'primary',
    disabled = false,
    flex = false,
  ) => (
    <Pressy
      scaleTo={0.96}
      disabled={disabled || sending}
      onPress={onPress}
      accessibilityRole="button"
      testID={`sh-btn-${kind}`}
      style={[
        styles.btn,
        kind === 'primary' && styles.btnPrimary,
        kind === 'danger' && styles.btnDanger,
        kind === 'neutral' && styles.btnNeutral,
        kind === 'warn' && styles.btnWarn,
        flex && { flex: 1 },
      ]}
    >
      <Text
        style={[
          styles.btnText,
          kind === 'primary' && { color: theme.colors.inkOnGold },
          kind === 'warn' && { color: theme.colors.warning },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressy>
  );

  const chips = (ids: string[], danger = false) => (
    <View style={[styles.chips, row]}>
      {ids.map((id) => {
        const on = sel === id;
        return (
          <Pressy
            key={id}
            scaleTo={0.95}
            onPress={() => pickPlayer(id)}
            accessibilityRole="button"
            testID="sh-chip"
            style={[
              styles.chip,
              { width: chipW },
              row,
              on && (danger ? styles.chipDanger : styles.chipOn),
            ]}
          >
            <Avatar id={avatarOf(id)} size={26} ring={1.2} />
            <Text style={[styles.chipText, rtlText]} numberOfLines={1}>
              {nameOf(id)}
            </Text>
            {on ? (
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={danger ? theme.colors.danger : theme.colors.goldLight}
              />
            ) : null}
          </Pressy>
        );
      })}
    </View>
  );

  const govLine = (chanLabel: string) => (
    <View style={[styles.gov, row]}>
      {[
        { id: pres.id, label: sht('president'), color: SH_COLORS.president },
        { id: s.chancellor ?? '', label: chanLabel, color: theme.colors.goldLight },
      ].map((g) => (
        <View key={g.label} style={[styles.govPerson, row]}>
          <Avatar id={avatarOf(g.id)} size={30} ring={1.5} />
          <View style={{ flexShrink: 1 }}>
            <Text style={[styles.govLabel, { color: g.color }, rtlText]} numberOfLines={1}>
              {g.label}
            </Text>
            <Text style={[styles.govName, rtlText]} numberOfLines={1}>
              {nameOf(g.id)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );

  const tally = (
    <View style={styles.tally}>
      <View style={[styles.tallyPips, row]}>
        {voters.map((p) => {
          const done = p.id in s.votes;
          return (
            <View key={p.id} style={done ? null : styles.pipWaiting}>
              <Avatar id={avatarOf(p.id)} size={22} ring={1.2} />
              <View style={[styles.pipMark, done && styles.pipMarkDone]}>
                {done ? (
                  <Ionicons name="checkmark-sharp" size={8} color={theme.colors.success} />
                ) : (
                  <Hourglass size={7} color={theme.colors.warning} hold={1200} />
                )}
              </View>
            </View>
          );
        })}
      </View>
      <Text style={styles.tallyText}>{sht('votedCount', { x: votedCount, y: voters.length })}</Text>
    </View>
  );

  const cardW = (count: number) =>
    Math.min(
      short ? 70 : count === 2 ? 96 : 86,
      Math.floor((sheetInnerW - (count - 1) * 12) / count),
    );

  const cardRow = (
    count: number,
    mark: 'discard' | 'enact' | undefined,
    selectable: boolean,
    policies = s.hand,
    numbered = false,
  ) => (
    <View style={[styles.cardRow, row, { paddingTop: selectable ? 10 : 4 }]}>
      {policies.slice(0, count).map((pol, i) => (
        <Pressy
          key={`${decision}-${i}`}
          scaleTo={0.94}
          disabled={!selectable}
          noDimWhenDisabled
          accessibilityRole={selectable ? 'button' : undefined}
          accessibilityLabel={sht(ROLE_LOOK[pol].name)}
          testID="sh-card"
          onPress={() => {
            haptics.selection();
            sound.play('select');
            setCard((c) => (c === i ? null : i));
          }}
        >
          <Animated.View entering={FlipInEasyY.duration(380).delay(i * 90)}>
            <PolicyCard
              policy={pol}
              width={cardW(count)}
              selected={selectable && card === i}
              mark={mark}
              number={numbered ? i + 1 : undefined}
            />
          </Animated.View>
        </Pressy>
      ))}
    </View>
  );

  /* ----- the panel for this phase ----- */

  const panelFor = (): Panel | null => {
    if (s.phase === 'game_over') return null;
    const p = pres.name;
    const c = nameOf(s.chancellor);
    if (!needsMe) {
      const out = !me.alive ? sht('youAreOut') : undefined;
      switch (s.phase) {
        case 'nominate':
          return { title: sht('waitNominate', { p }), sub: out, waiting: true };
        case 'vote': {
          const mine =
            me.id in s.votes
              ? sht('youVoted', { vote: sht(s.votes[me.id] ? 'ja' : 'nein') })
              : undefined;
          return {
            title: sht('waitVote'),
            sub: out ?? mine,
            waiting: true,
            body: (
              <>
                {govLine(sht('candidate'))}
                {tally}
              </>
            ),
          };
        }
        case 'president_discard':
          return {
            title: sht('waitDiscard', { p }),
            sub: out,
            waiting: true,
            body: govLine(sht('chancellor')),
          };
        case 'chancellor_enact':
          return {
            title: sht('waitEnact', { c }),
            sub: out,
            waiting: true,
            body: govLine(sht('chancellor')),
          };
        case 'veto_response':
          return {
            title: sht('waitVeto', { p }),
            sub: out ?? sht('vetoAskTitle', { c }),
            waiting: true,
          };
        case 'power': {
          const key =
            s.power === 'investigate'
              ? 'waitInvestigate'
              : s.power === 'special_election'
                ? 'waitSpecial'
                : s.power === 'peek'
                  ? 'waitPeek'
                  : 'waitExecute';
          return { title: sht(key, { p }), sub: out, waiting: true };
        }
      }
      return null;
    }

    switch (s.phase) {
      case 'nominate': {
        const barred = alive(s)
          .filter((pl) => pl.id !== pres.id && !eligible.includes(pl.id))
          .map((pl) => pl.name);
        return {
          title: sht('nominateTitle'),
          sub: barred.length
            ? sht('termLimited', { names: barred.join(rtl ? '، ' : ', ') })
            : undefined,
          body: chips(eligible),
          footer: btn(
            sel ? sht('nominateConfirm', { name: nameOf(sel) }) : sht('pickPlayer'),
            () => sel && dispatch({ type: 'nominate', target: sel }),
            'primary',
            !sel,
          ),
        };
      }
      case 'vote': {
        const ballotBtn = (ja: boolean) => {
          const on = ballot === ja;
          const color = ja ? SH_COLORS.ja : SH_COLORS.nein;
          return (
            <Pressy
              key={String(ja)}
              scaleTo={0.95}
              accessibilityRole="button"
              testID={ja ? 'sh-ballot-ja' : 'sh-ballot-nein'}
              onPress={() => {
                haptics.selection();
                sound.play('select');
                setBallot(ja);
              }}
              style={[
                styles.ballot,
                short && styles.ballotShort,
                { borderColor: on ? color : color + '66' },
                on && { backgroundColor: color + '2e' },
              ]}
            >
              <Ionicons
                name={ja ? 'thumbs-up' : 'thumbs-down'}
                size={short ? 18 : 22}
                color={color}
              />
              <Text style={[styles.ballotText, { color }]}>{sht(ja ? 'ja' : 'nein')}</Text>
            </Pressy>
          );
        };
        return {
          title: sht('voteTitle'),
          sub: s.fascist >= HITLER_ZONE ? sht('hitlerZone') : sht('votesHidden'),
          body: (
            <>
              {govLine(sht('candidate'))}
              <View style={[styles.ballots, row]}>
                {ballotBtn(true)}
                {ballotBtn(false)}
              </View>
              {tally}
            </>
          ),
          footer: btn(
            ballot === null
              ? sht('pickBallot')
              : sht('castVote', { vote: sht(ballot ? 'ja' : 'nein') }),
            () => ballot !== null && dispatch({ type: 'vote', ja: ballot }),
            'primary',
            ballot === null,
          ),
        };
      }
      case 'president_discard':
        return {
          title: sht('discardTitle'),
          sub: sht('discardHint'),
          body: cardRow(3, 'discard', true),
          footer: btn(
            card === null ? sht('pickCard') : sht('discardConfirm'),
            () => card !== null && dispatch({ type: 'discard', index: card }),
            'danger',
            card === null,
          ),
        };
      case 'chancellor_enact':
        return {
          title: sht('enactTitle'),
          sub: s.vetoRefused ? sht('vetoRefusedNote') : sht('enactHint'),
          body: cardRow(2, 'enact', true),
          footer: (
            <View style={styles.footerCol}>
              {btn(
                card === null ? sht('pickCard') : sht('enactConfirm'),
                () => card !== null && dispatch({ type: 'enact', index: card }),
                'primary',
                card === null,
              )}
              {vetoAvailable(s)
                ? btn(sht('vetoPropose'), () => dispatch({ type: 'veto' }), 'warn')
                : null}
            </View>
          ),
        };
      case 'veto_response':
        return {
          title: sht('vetoAskTitle', { c }),
          sub: sht('vetoAskBody'),
          footer: (
            <View style={[styles.footerRow, row]}>
              {btn(
                sht('vetoAccept'),
                () => dispatch({ type: 'veto_answer', accept: true }),
                'warn',
                false,
                true,
              )}
              {btn(
                sht('vetoRefuse'),
                () => dispatch({ type: 'veto_answer', accept: false }),
                'neutral',
                false,
                true,
              )}
            </View>
          ),
        };
      case 'power': {
        if (s.power === 'peek') {
          return {
            title: sht('peekTitle'),
            sub: sht('peekHint'),
            body: cardRow(3, undefined, false, s.peek ?? [], true),
            footer: btn(sht('done'), () => dispatch({ type: 'peek_done' })),
          };
        }
        const power = s.power!;
        const name = nameOf(sel);
        const conf = {
          investigate: {
            title: 'investigateTitle',
            confirm: 'investigateConfirm',
            sub: 'investigationNote',
          },
          special_election: { title: 'specialTitle', confirm: 'specialConfirm', sub: undefined },
          execute: { title: 'executeTitle', confirm: 'executeConfirm', sub: 'executeHint' },
        }[power];
        return {
          title: sht(conf.title),
          titleColor: power === 'execute' ? theme.colors.danger : undefined,
          sub: conf.sub ? sht(conf.sub) : undefined,
          body: chips(targets, power === 'execute'),
          footer: btn(
            sel ? sht(conf.confirm, { name }) : sht('pickPlayer'),
            () => sel && dispatch({ type: power, target: sel } as SHMove),
            power === 'execute' ? 'danger' : 'primary',
            !sel,
          ),
        };
      }
    }
    return null;
  };

  const panel = panelFor();
  const latest = s.log.length ? s.log[s.log.length - 1] : null;
  const myLook = ROLE_LOOK[me.role];
  const wide = W >= 360;
  /** Nothing gives the role away before the reveal card is turned. */
  const hideRole = reveal === 'hidden';

  /* ----- overlays ----- */

  const roleVisible = reveal !== null || roleOpen;
  const closeRole = () => {
    haptics.light();
    sound.play('cancel');
    setReveal(null);
    setRoleOpen(false);
  };
  const roleCardW = Math.min(short ? 150 : 190, W * 0.5);
  const teammates = [...known];

  const roleOverlay = roleVisible ? (
    <Animated.View
      entering={FadeIn.duration(220)}
      exiting={FadeOut.duration(180)}
      style={styles.overlay}
      testID="sh-overlay-role"
    >
      <ScrollView contentContainerStyle={styles.overlayScroll} showsVerticalScrollIndicator={false}>
        <Animated.View entering={ZoomIn.duration(260)} style={styles.overlayCard}>
          <Text style={styles.overlayTitle}>{sht('yourRole')}</Text>
          <Pressy
            scaleTo={0.96}
            disabled={reveal !== 'hidden'}
            noDimWhenDisabled
            accessibilityRole={reveal === 'hidden' ? 'button' : undefined}
            onPress={() => {
              haptics.medium();
              sound.play('flip');
              setReveal('shown');
            }}
          >
            {reveal === 'hidden' ? (
              <RoleCard role={me.role} width={roleCardW} faceDown />
            ) : (
              <Animated.View entering={FlipInEasyY.duration(420)}>
                <RoleCard role={me.role} width={roleCardW} />
              </Animated.View>
            )}
          </Pressy>
          {reveal !== 'hidden' ? (
            <Animated.View entering={FadeInDown.duration(260)} style={styles.roleInfo}>
              <Text style={[styles.roleGoal, rtlText]}>
                {sht(GOAL_KEY[me.role])}
              </Text>
              {me.role === 'liberal' ? (
                <Text style={[styles.roleNote, rtlText]}>{sht('teamUnknownLiberal')}</Text>
              ) : teammates.length === 0 ? (
                <Text style={[styles.roleNote, rtlText]}>{sht('teamUnknownHitler')}</Text>
              ) : (
                <View style={styles.list}>
                  <Text style={[styles.listTitle, rtlText]}>{sht('yourTeam')}</Text>
                  {teammates.map((id) => {
                    const role = playerById(s, id)!.role;
                    return (
                      <View key={id} style={[styles.listRow, row]}>
                        <Avatar id={avatarOf(id)} size={26} ring={1.2} />
                        <Text style={[styles.listName, rtlText]} numberOfLines={1}>
                          {nameOf(id)}
                        </Text>
                        <View style={[styles.tag, { borderColor: ROLE_LOOK[role].color }]}>
                          <Ionicons
                            name={ROLE_LOOK[role].icon}
                            size={11}
                            color={ROLE_LOOK[role].light}
                          />
                          <Text style={[styles.tagText, { color: ROLE_LOOK[role].light }]}>
                            {sht(ROLE_LOOK[role].name)}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
              {myInvestigations.length ? (
                <View style={styles.list}>
                  <Text style={[styles.listTitle, rtlText]}>{sht('yourInvestigations')}</Text>
                  {myInvestigations.map((inv) => (
                    <View key={inv.target} style={[styles.listRow, row]}>
                      <Avatar id={avatarOf(inv.target)} size={26} ring={1.2} />
                      <Text style={[styles.listName, rtlText]} numberOfLines={1}>
                        {nameOf(inv.target)}
                      </Text>
                      <View style={[styles.tag, { borderColor: ROLE_LOOK[inv.party].color }]}>
                        <Ionicons name="search" size={11} color={ROLE_LOOK[inv.party].light} />
                        <Text style={[styles.tagText, { color: ROLE_LOOK[inv.party].light }]}>
                          {sht(ROLE_LOOK[inv.party].name)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
              <Text style={styles.roleSecret}>{sht('keepSecret')}</Text>
            </Animated.View>
          ) : null}
          <View style={styles.overlayBtns}>
            {reveal === 'hidden'
              ? btn(sht('reveal'), () => {
                  haptics.medium();
                  sound.play('flip');
                  setReveal('shown');
                })
              : btn(sht(reveal ? 'gotIt' : 'close'), closeRole)}
          </View>
        </Animated.View>
      </ScrollView>
    </Animated.View>
  ) : null;

  const resultParty = result ? invParty.get(result) : undefined;
  const resultOverlay =
    result && resultParty && !roleVisible && s.phase !== 'game_over' ? (
      <Animated.View
        entering={FadeIn.duration(220)}
        exiting={FadeOut.duration(180)}
        style={styles.overlay}
        testID="sh-overlay-result"
      >
        <ScrollView
          contentContainerStyle={styles.overlayScroll}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={ZoomIn.duration(260)} style={styles.overlayCard}>
            <Text style={styles.overlayTitle}>{sht('investigationTitle')}</Text>
            <View style={[styles.listRow, row, { alignSelf: 'center' }]}>
              <Avatar id={avatarOf(result)} size={34} ring={1.5} />
              <Text style={styles.resultName} numberOfLines={1} testID="sh-result-name">
                {nameOf(result)}
              </Text>
            </View>
            <Animated.View entering={FlipInEasyY.duration(420).delay(120)}>
              <RoleCard role={resultParty} width={Math.min(short ? 120 : 150, W * 0.42)} />
            </Animated.View>
            <Text style={[styles.roleNote, { textAlign: 'center' }]}>
              {sht('investigationNote')}
            </Text>
            <View style={styles.overlayBtns}>
              {btn(sht('gotIt'), () => {
                haptics.light();
                setResult(null);
              })}
            </View>
          </Animated.View>
        </ScrollView>
      </Animated.View>
    ) : null;

  const historyOverlay = logOpen ? (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(160)}
      style={styles.overlay}
      testID="sh-overlay-history"
    >
      <View style={styles.historyWrap}>
        <Animated.View entering={ZoomIn.duration(240)} style={styles.historyCard}>
          <Text style={styles.overlayTitle}>{sht('history')}</Text>
          <ScrollView style={styles.historyList} showsVerticalScrollIndicator={false}>
            {[...s.log].reverse().map((e, i) => {
              const meta = logMeta(e, theme);
              return (
                <View key={i} style={[styles.logRow, row]}>
                  <View style={[styles.logIcon, { borderColor: meta.color + '66' }]}>
                    <Ionicons name={meta.icon} size={14} color={meta.color} />
                  </View>
                  <Text style={[styles.logLine, rtlText, i === 0 && { color: theme.colors.ink }]}>
                    {formatSHLog(e)}
                  </Text>
                </View>
              );
            })}
            {s.log.length === 0 ? <Text style={styles.logLine}>—</Text> : null}
          </ScrollView>
          {btn(sht('close'), () => {
            sound.play('cancel');
            setLogOpen(false);
          }, 'neutral')}
        </Animated.View>
      </View>
    </Animated.View>
  ) : null;

  const winLook = s.winner ? ROLE_LOOK[s.winner] : null;
  // the game-over card waits for an execution to finish playing
  const gameOverOverlay =
    s.phase === 'game_over' && winLook && !exec.busy ? (
      <Animated.View
        entering={FadeIn.duration(350)}
        style={styles.overlay}
        testID="sh-overlay-over"
      >
        <ScrollView
          contentContainerStyle={styles.overlayScroll}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={FadeInDown.duration(400).delay(120)} style={styles.overlayCard}>
            <View
              style={[
                styles.winEmblem,
                { borderColor: winLook.color, backgroundColor: winLook.deep },
              ]}
            >
              <Ionicons name={winLook.icon} size={34} color={winLook.light} />
            </View>
            <Text style={[styles.winTitle, { color: winLook.light }]}>
              {sht(s.winner === 'liberal' ? 'liberalsWin' : 'fascistsWin')}
            </Text>
            <Text style={styles.winSub}>
              {sht(s.winner === partyOf(me.role) ? 'yourTeamWon' : 'yourTeamLost')}
            </Text>
            {s.winReason ? (
              <Text style={styles.winReason}>{sht(REASON_KEY[s.winReason])}</Text>
            ) : null}
            <View style={[styles.winScore, row]}>
              <View style={[styles.scoreChip, { borderColor: SH_COLORS.liberal }]}>
                <Ionicons name="shield" size={13} color={SH_COLORS.liberal} />
                <Text style={[styles.scoreText, { color: SH_COLORS.liberalLight }]}>
                  {s.liberal}/5
                </Text>
              </View>
              <View style={[styles.scoreChip, { borderColor: SH_COLORS.fascist }]}>
                <Ionicons name="skull" size={13} color={SH_COLORS.fascist} />
                <Text style={[styles.scoreText, { color: SH_COLORS.fascistLight }]}>
                  {s.fascist}/6
                </Text>
              </View>
            </View>
            <View style={styles.list}>
              <Text style={[styles.listTitle, rtlText]}>{sht('everyoneRole')}</Text>
              {s.players.map((pl) => {
                const look = ROLE_LOOK[pl.role];
                const won = partyOf(pl.role) === s.winner;
                return (
                  <View
                    key={pl.id}
                    style={[
                      styles.listRow,
                      row,
                      styles.rosterRow,
                      won && { borderColor: look.color + '88' },
                    ]}
                  >
                    <View style={!pl.alive ? styles.dim : null}>
                      <Avatar id={avatarOf(pl.id)} size={26} ring={1.2} />
                    </View>
                    <Text
                      style={[styles.listName, rtlText, !pl.alive && styles.strike]}
                      numberOfLines={1}
                      testID="sh-roster-name"
                    >
                      {pl.name}
                      {pl.id === me.id ? ` (${sht('you')})` : ''}
                    </Text>
                    <View
                      style={[styles.tag, { borderColor: look.color, backgroundColor: look.deep }]}
                    >
                      <Ionicons name={look.icon} size={11} color={look.light} />
                      <Text style={[styles.tagText, { color: look.light }]} testID="sh-roster-role">
                        {sht(look.name)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
            <View style={styles.overlayBtns}>
              {room!.hostId === me.id ? btn(t('playAgain'), () => again()) : null}
              {btn(t('backHome'), () => leave(), 'neutral')}
            </View>
          </Animated.View>
        </ScrollView>
      </Animated.View>
    ) : null;

  /* ----- render ----- */

  return (
    <SafeAreaView
      style={styles.root}
      edges={['top']}
      testID="sh-root"
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      <LinearGradient
        colors={['#12151c', '#0e1014', '#130f12']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <LinearGradient
        colors={[SH_COLORS.liberal + '14', 'transparent', SH_COLORS.fascist + '12']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      {/* Header */}
      <View style={[styles.header, row]}>
        <Pressy
          scaleTo={0.85}
          style={styles.iconBtn}
          onPress={onLeave}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('leave')}
          testID="sh-exit"
        >
          <Ionicons name="exit-outline" size={19} color={theme.colors.danger} />
        </Pressy>
        <Text style={styles.roomCode} numberOfLines={1}>
          {room!.code}
        </Text>
        <View style={{ flex: 1 }} />
        {secsLeft !== null ? (
          <Animated.View
            entering={FadeInDown.duration(280).easing(Easing.out(Easing.cubic))}
            exiting={FadeOutUp.duration(220).easing(Easing.in(Easing.cubic))}
            style={[styles.chipBox, secsLeft <= 5 && { borderColor: theme.colors.danger }]}
          >
            <Hourglass
              size={13}
              color={secsLeft <= 5 ? theme.colors.danger : theme.colors.inkSoft}
              outline
              hold={secsLeft <= 5 ? 700 : 1500}
              spent={secsLeft === 0}
            />
            <Text style={[styles.chipNum, secsLeft <= 5 && { color: theme.colors.danger }]}>
              {secsLeft}
            </Text>
          </Animated.View>
        ) : null}
        <View style={styles.chipBox} accessibilityLabel={sht('drawPile')}>
          <Ionicons name="albums-outline" size={14} color={theme.colors.goldLight} />
          <Text style={styles.chipNum}>{s.deck.length}</Text>
        </View>
        <Pressy
          scaleTo={0.92}
          accessibilityRole="button"
          accessibilityLabel={sht('yourRole')}
          testID="sh-role-chip"
          onPress={() => {
            haptics.selection();
            sound.play('flip');
            setRoleOpen(true);
          }}
          style={[
            styles.chipBox,
            styles.roleChip,
            row,
            !hideRole && { borderColor: myLook.color, backgroundColor: myLook.deep },
          ]}
        >
          <Ionicons
            name={hideRole ? 'finger-print' : myLook.icon}
            size={14}
            color={hideRole ? theme.colors.inkSoft : myLook.light}
          />
          {wide ? (
            <Text
              style={[
                styles.roleChipText,
                { color: hideRole ? theme.colors.inkSoft : myLook.light },
              ]}
              numberOfLines={1}
            >
              {hideRole ? sht('yourRole') : sht(myLook.name)}
            </Text>
          ) : null}
        </Pressy>
      </View>

      {/* Log strip: the latest event; tap for the history */}
      <Pressy
        scaleTo={0.98}
        style={[styles.logStrip, row]}
        testID="sh-log"
        accessibilityRole="button"
        accessibilityLabel={sht('history')}
        onPress={() => {
          haptics.selection();
          sound.play('select');
          setLogOpen(true);
        }}
      >
        <Animated.View
          key={`${s.log.length}-${latest ? latest.key : ''}-${s.version}`}
          entering={FadeInDown.duration(280)}
          style={[styles.logStripInner, row]}
        >
          {latest ? (
            <Ionicons
              name={logMeta(latest, theme).icon}
              size={15}
              color={logMeta(latest, theme).color}
            />
          ) : (
            <Ionicons name="chatbox-ellipses-outline" size={14} color={theme.colors.goldDark} />
          )}
          <Text style={[styles.logText, rtlText]} numberOfLines={1}>
            {latest ? formatSHLog(latest) : '—'}
          </Text>
        </Animated.View>
        <Ionicons name="chevron-up" size={13} color={theme.colors.inkFaint} />
      </Pressy>

      {/* Board and seats */}
      <ScrollView
        style={styles.main}
        contentContainerStyle={styles.mainContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.duration(320)}>
          <Board s={s} width={contentW} slotH={short ? 34 : 42} rtl={rtl} />
        </Animated.View>
        <View style={[styles.seats, row, { width: contentW }]}>
          {s.players.map((pl, i) => (
            <Animated.View
              key={pl.id}
              entering={ZoomIn.duration(320).delay(80 + i * 50)}
              style={exec.fx[pl.id] ? styles.seatOnTop : null}
            >
              <Seat
                info={seatInfo(pl)}
                width={seatW}
                fx={exec.fx[pl.id]}
                onPress={() => pickPlayer(pl.id)}
              />
            </Animated.View>
          ))}
        </View>
      </ScrollView>

      {/* Bottom sheet: in flow, so the board above shrinks instead of hiding under it */}
      {panel ? (
        <Animated.View
          key={`sheet-${s.phase}-${s.power ?? ''}-${needsMe ? 'me' : 'wait'}`}
          entering={SlideInDown.duration(300).easing(Easing.out(Easing.cubic))}
          testID="sh-sheet"
          style={[styles.sheet, needsMe && styles.sheetActive, { maxHeight: sheetMax }]}
        >
          <View style={styles.sheetHandle} />
          {flash ? (
            <Animated.View
              entering={FadeInDown.duration(180)}
              exiting={FadeOut.duration(200)}
              style={styles.flashPill}
            >
              <Ionicons name="alert-circle-outline" size={14} color={theme.colors.danger} />
              <Text style={styles.flashText}>{flash}</Text>
            </Animated.View>
          ) : null}
          <View style={[styles.panelHead, panel.waiting && row, panel.waiting && styles.waitHead]}>
            {panel.waiting ? <Hourglass size={15} color={theme.colors.inkSoft} outline /> : null}
            <Text
              style={[
                styles.panelTitle,
                panel.waiting && styles.waitTitle,
                panel.titleColor ? { color: panel.titleColor } : null,
              ]}
            >
              {panel.title}
            </Text>
          </View>
          {panel.sub ? <Text style={styles.panelSub}>{panel.sub}</Text> : null}
          {panel.body ? (
            <ScrollView
              style={styles.sheetBody}
              contentContainerStyle={styles.sheetBodyContent}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
            >
              {panel.body}
            </ScrollView>
          ) : null}
          {panel.footer ? <View style={styles.sheetFooter}>{panel.footer}</View> : null}
        </Animated.View>
      ) : null}

      {gameOverOverlay}
      {historyOverlay}
      {resultOverlay}
      {roleOverlay}

      <MessageSheet message={notice} onClose={() => setNotice(null)} />
    </SafeAreaView>
  );
}

/* ------------------------------------------------------------------ */

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    rowReverse: { flexDirection: 'row-reverse' },
    rtlText: { textAlign: 'right', writingDirection: 'rtl' },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingTop: 4,
      height: 44,
    },
    iconBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.colors.surfaceHover,
      alignItems: 'center',
      justifyContent: 'center',
    },
    roomCode: {
      fontSize: 15,
      fontFamily: latinFont('bold'),
      letterSpacing: 4,
      color: theme.colors.goldLight,
      marginHorizontal: 4,
    },
    chipBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 1.2,
      borderColor: theme.colors.borderBright,
      borderRadius: theme.radius.pill,
      paddingHorizontal: 9,
      height: 30,
      backgroundColor: 'rgba(8,10,14,0.85)',
    },
    chipNum: {
      fontSize: 13,
      fontFamily: latinFont('bold'),
      color: theme.colors.ink,
      minWidth: 14,
      textAlign: 'center',
    },
    roleChip: {
      maxWidth: 120,
    },
    roleChipText: {
      fontSize: 12,
      fontFamily: font('bold'),
      flexShrink: 1,
    },
    logStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 12,
      marginTop: 4,
      paddingHorizontal: 12,
      height: 34,
      borderRadius: theme.radius.sm,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    logStripInner: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    logText: {
      flex: 1,
      fontSize: 12,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
    },
    main: { flex: 1 },
    mainContent: {
      paddingHorizontal: 12,
      paddingTop: 8,
      paddingBottom: 12,
      gap: 8,
      alignItems: 'center',
    },
    seats: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      columnGap: 4,
      rowGap: 4,
    },
    /** A seat under the execution effect draws above its neighbours. */
    seatOnTop: { zIndex: 10 },
    sheet: {
      backgroundColor: theme.colors.surfaceElevated,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      borderWidth: 1,
      borderBottomWidth: 0,
      borderColor: theme.colors.border,
      paddingHorizontal: 12,
      paddingTop: 6,
      paddingBottom: 10,
      ...theme.shadow.card,
    },
    sheetActive: {
      borderColor: theme.colors.borderBright,
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 44,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.borderBright,
      marginBottom: 6,
    },
    panelHead: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    waitHead: {
      flexDirection: 'row',
      gap: 8,
      paddingVertical: 4,
    },
    panelTitle: {
      fontSize: 15,
      lineHeight: 22,
      fontFamily: font('bold'),
      color: theme.colors.ink,
      textAlign: 'center',
    },
    waitTitle: {
      flexShrink: 1,
      fontSize: 13,
      lineHeight: 19,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
    },
    panelSub: {
      fontSize: 12,
      lineHeight: 17,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
      textAlign: 'center',
      marginTop: 2,
    },
    sheetBody: {
      flexGrow: 0,
      flexShrink: 1,
      marginTop: 8,
    },
    sheetBodyContent: {
      gap: 10,
      paddingBottom: 2,
    },
    sheetFooter: {
      marginTop: 10,
    },
    footerCol: { gap: 8 },
    footerRow: { flexDirection: 'row', gap: 8 },
    btn: {
      height: 46,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
    },
    btnPrimary: { backgroundColor: theme.colors.gold },
    btnDanger: { backgroundColor: theme.colors.danger },
    btnNeutral: {
      backgroundColor: theme.colors.surfaceHover,
      borderWidth: 1,
      borderColor: theme.colors.borderBright,
    },
    btnWarn: {
      backgroundColor: theme.colors.warning + '1e',
      borderWidth: 1.5,
      borderColor: theme.colors.warning,
    },
    btnText: {
      fontSize: 14.5,
      fontFamily: font('bold'),
      color: theme.colors.ink,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      justifyContent: 'center',
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 40,
      paddingHorizontal: 8,
      borderRadius: theme.radius.sm,
      borderWidth: 1.5,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    chipOn: {
      borderColor: theme.colors.goldLight,
      backgroundColor: 'rgba(233,235,240,0.12)',
    },
    chipDanger: {
      borderColor: theme.colors.danger,
      backgroundColor: theme.colors.danger + '22',
    },
    chipText: {
      flex: 1,
      fontSize: 13,
      fontFamily: font('bold'),
      color: theme.colors.ink,
    },
    gov: {
      flexDirection: 'row',
      gap: 10,
      justifyContent: 'center',
    },
    govPerson: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 6,
      borderRadius: theme.radius.sm,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    govLabel: {
      fontSize: 10.5,
      lineHeight: 14,
      fontFamily: font('bold'),
    },
    govName: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: font('bold'),
      color: theme.colors.ink,
    },
    ballots: {
      flexDirection: 'row',
      gap: 10,
    },
    ballot: {
      flex: 1,
      height: 64,
      borderRadius: theme.radius.md,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      backgroundColor: theme.colors.surface,
    },
    ballotShort: {
      height: 48,
      flexDirection: 'row',
      gap: 8,
    },
    ballotText: {
      fontSize: 18,
      lineHeight: 24,
      fontFamily: font('black'),
    },
    tally: {
      alignItems: 'center',
      gap: 4,
    },
    tallyPips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 6,
    },
    pipWaiting: { opacity: 0.5 },
    pipMark: {
      position: 'absolute',
      bottom: -3,
      right: -3,
      width: 13,
      height: 13,
      borderRadius: 7,
      backgroundColor: 'rgba(8,10,14,0.94)',
      borderWidth: 1,
      borderColor: theme.colors.warning + 'aa',
      alignItems: 'center',
      justifyContent: 'center',
    },
    pipMarkDone: {
      borderColor: theme.colors.success + 'cc',
    },
    tallyText: {
      fontSize: 12,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
    },
    cardRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 12,
    },
    flashPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'center',
      gap: 6,
      paddingHorizontal: 12,
      height: 30,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: theme.colors.danger + '88',
      backgroundColor: theme.colors.danger + '1e',
      marginBottom: 6,
    },
    flashText: {
      fontSize: 12.5,
      fontFamily: font('semibold'),
      color: theme.colors.danger,
    },
    overlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(6, 7, 10, 0.9)',
      zIndex: 40,
    },
    overlayScroll: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 18,
    },
    overlayCard: {
      alignSelf: 'stretch',
      maxWidth: 420,
      width: '100%',
      marginHorizontal: 'auto',
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl,
      borderWidth: 1,
      borderColor: theme.colors.borderBright,
      alignItems: 'center',
      padding: 18,
      gap: 12,
      ...theme.shadow.card,
    },
    overlayTitle: {
      fontSize: 17,
      fontFamily: font('black'),
      color: theme.colors.goldLight,
      textAlign: 'center',
    },
    overlayBtns: {
      alignSelf: 'stretch',
      gap: 8,
      marginTop: 2,
    },
    roleInfo: {
      alignSelf: 'stretch',
      gap: 10,
    },
    roleGoal: {
      fontSize: 13.5,
      lineHeight: 20,
      fontFamily: font('bold'),
      color: theme.colors.ink,
      textAlign: 'center',
    },
    roleNote: {
      fontSize: 12.5,
      lineHeight: 19,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
      textAlign: 'center',
    },
    roleSecret: {
      fontSize: 11.5,
      fontFamily: font('semibold'),
      color: theme.colors.inkFaint,
      textAlign: 'center',
    },
    resultName: {
      fontSize: 16,
      fontFamily: font('bold'),
      color: theme.colors.ink,
      flexShrink: 1,
    },
    list: {
      alignSelf: 'stretch',
      gap: 6,
    },
    listTitle: {
      fontSize: 12,
      fontFamily: font('bold'),
      color: theme.colors.inkSoft,
    },
    listRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    rosterRow: {
      paddingHorizontal: 8,
      height: 38,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceElevated,
    },
    listName: {
      flex: 1,
      fontSize: 13,
      fontFamily: font('bold'),
      color: theme.colors.ink,
    },
    tag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.2,
      borderRadius: theme.radius.pill,
      paddingHorizontal: 8,
      height: 22,
    },
    tagText: {
      fontSize: 11,
      fontFamily: font('bold'),
    },
    dim: { opacity: 0.4 },
    strike: { textDecorationLine: 'line-through', color: theme.colors.inkFaint },
    winEmblem: {
      width: 64,
      height: 64,
      borderRadius: 32,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    winTitle: {
      fontSize: 24,
      lineHeight: 34,
      fontFamily: font('black'),
      textAlign: 'center',
    },
    winSub: {
      fontSize: 14,
      fontFamily: font('bold'),
      color: theme.colors.ink,
      textAlign: 'center',
      marginTop: -8,
    },
    winReason: {
      fontSize: 13,
      lineHeight: 19,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
      textAlign: 'center',
    },
    winScore: {
      flexDirection: 'row',
      gap: 10,
    },
    scoreChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 1.2,
      borderRadius: theme.radius.pill,
      paddingHorizontal: 10,
      height: 28,
    },
    scoreText: {
      fontSize: 13,
      fontFamily: latinFont('bold'),
    },
    historyWrap: {
      flex: 1,
      justifyContent: 'center',
      padding: 16,
    },
    historyCard: {
      flexShrink: 1,
      maxWidth: 420,
      width: '100%',
      alignSelf: 'center',
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.borderBright,
      padding: 14,
      gap: 10,
    },
    historyList: {
      flexGrow: 0,
      flexShrink: 1,
    },
    logRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 6,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    logIcon: {
      width: 28,
      height: 28,
      borderRadius: 14,
      borderWidth: 1,
      backgroundColor: theme.colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    logLine: {
      flex: 1,
      fontSize: 13,
      lineHeight: 19,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
    },
  });
