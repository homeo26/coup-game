/**
 * The board: liberal track (5), fascist track (6) with the powers printed
 * for this player count, the Hitler zone and veto marks, and the election tracker.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { font, latinFont, theme } from '../../theme';
import { fascistTrack } from '../engine';
import {
  FASCIST_TO_WIN,
  HITLER_ZONE,
  LIBERAL_TO_WIN,
  Policy,
  Power,
  SHState,
  VETO_AT,
} from '../types';
import { sht } from '../i18n';
import { POLICY_LOOK, POWER_ICON, POWER_NAME, SH_COLORS } from './palette';

const GAP = 5;
const PAD = 10;

function Enacted({ policy, w, h }: { policy: Policy; w: number; h: number }) {
  const look = POLICY_LOOK[policy];
  return (
    <Animated.View
      entering={ZoomIn.duration(380)}
      style={[styles.enacted, { width: w, height: h, borderColor: look.color }]}
    >
      <LinearGradient
        colors={[look.deep, '#0c0e12']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Ionicons name={look.icon} size={Math.round(Math.min(w, h) * 0.5)} color={look.color} />
    </Animated.View>
  );
}

export function Board({
  s,
  width,
  slotH,
  rtl,
}: {
  s: SHState;
  width: number;
  slotH: number;
  rtl: boolean;
}) {
  const inner = width - PAD * 2;
  const slotW = Math.floor((inner - GAP * (FASCIST_TO_WIN - 1)) / FASCIST_TO_WIN);
  const track = fascistTrack(s.players.length);
  const row = rtl ? styles.rowReverse : null;
  const rtlText = rtl ? styles.rtlText : null;
  const powers = track.filter((p, i, a): p is Power => !!p && a.indexOf(p) === i);
  const zoneOn = s.fascist >= HITLER_ZONE;
  const zoneSlots = FASCIST_TO_WIN - HITLER_ZONE;

  const head = (label: string, count: string, color: string) => (
    <View style={[styles.head, row]}>
      <Text style={[styles.headText, { color }, rtlText]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.headCount, { color }]}>{count}</Text>
    </View>
  );

  return (
    <View style={[styles.board, { width }]}>
      {head(sht('trackLiberal'), `${s.liberal}/${LIBERAL_TO_WIN}`, SH_COLORS.liberalLight)}
      <View style={[styles.slots, row]}>
        {Array.from({ length: LIBERAL_TO_WIN }, (_, i) =>
          i < s.liberal ? (
            <Enacted key={`e${i}`} policy="liberal" w={slotW} h={slotH} />
          ) : (
            <View
              key={i}
              style={[
                styles.slot,
                { width: slotW, height: slotH, borderColor: SH_COLORS.liberal + '55' },
                { backgroundColor: SH_COLORS.liberalDeep + '88' },
              ]}
            >
              {i === LIBERAL_TO_WIN - 1 ? (
                <Ionicons name="trophy-outline" size={16} color={SH_COLORS.liberal + 'aa'} />
              ) : null}
            </View>
          ),
        )}
      </View>

      {head(sht('trackFascist'), `${s.fascist}/${FASCIST_TO_WIN}`, SH_COLORS.fascistLight)}
      <View style={[styles.slots, row]}>
        {Array.from({ length: FASCIST_TO_WIN }, (_, i) => {
          const power = track[i] ?? null;
          if (i < s.fascist) return <Enacted key={`e${i}`} policy="fascist" w={slotW} h={slotH} />;
          return (
            <View
              key={i}
              style={[
                styles.slot,
                { width: slotW, height: slotH, borderColor: SH_COLORS.fascist + '55' },
                { backgroundColor: SH_COLORS.fascistDeep + '88' },
              ]}
            >
              {i === FASCIST_TO_WIN - 1 ? (
                <Ionicons name="trophy-outline" size={16} color={SH_COLORS.fascist + 'aa'} />
              ) : power ? (
                <Ionicons
                  name={POWER_ICON[power]}
                  size={17}
                  color={SH_COLORS.fascistLight + 'bb'}
                />
              ) : null}
              {i === VETO_AT - 1 ? (
                <View style={[styles.vetoTag, rtl ? { left: 2 } : { right: 2 }]}>
                  <Ionicons name="hand-left" size={9} color={theme.colors.warning} />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      {/* the Hitler zone spans the slots after the third fascist policy */}
      <View style={[styles.zoneRow, row]}>
        <View style={{ width: HITLER_ZONE * (slotW + GAP) }} />
        <View
          style={[
            styles.zone,
            row,
            {
              width: zoneSlots * slotW + (zoneSlots - 1) * GAP,
              borderColor: zoneOn ? SH_COLORS.hitler : SH_COLORS.hitler + '55',
              backgroundColor: zoneOn ? SH_COLORS.hitler + '44' : 'transparent',
            },
          ]}
        >
          <Ionicons
            name="skull-sharp"
            size={9}
            color={zoneOn ? SH_COLORS.hitlerLight : SH_COLORS.hitler}
          />
          <Text
            style={[
              styles.zoneText,
              { color: zoneOn ? SH_COLORS.hitlerLight : SH_COLORS.hitler + 'cc' },
              rtl && { writingDirection: 'rtl' },
            ]}
            numberOfLines={1}
          >
            {sht('hitlerZone')}
          </Text>
        </View>
      </View>

      <View style={[styles.legend, row]}>
        {powers.map((p) => (
          <View key={p} style={[styles.legendItem, row]}>
            <Ionicons name={POWER_ICON[p]} size={11} color={SH_COLORS.fascistLight} />
            <Text style={styles.legendText}>{sht(POWER_NAME[p])}</Text>
          </View>
        ))}
        <View style={[styles.legendItem, row]}>
          <Ionicons name="hand-left" size={11} color={theme.colors.warning} />
          <Text style={styles.legendText}>{sht('vetoMark')}</Text>
        </View>
      </View>

      <View style={[styles.footer, row]}>
        <View style={[styles.trackerBox, row]}>
          <Text style={styles.footText}>{sht('electionTracker')}</Text>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={[styles.dot, i < s.tracker && styles.dotOn, i === 2 && styles.dotLast]}
            >
              {i === 2 ? (
                <Ionicons
                  name="flash"
                  size={8}
                  color={i < s.tracker ? theme.colors.inkOnGold : theme.colors.warning}
                />
              ) : null}
            </View>
          ))}
        </View>
        <View style={[styles.trackerBox, row]}>
          <Ionicons name="trash-outline" size={12} color={theme.colors.inkFaint} />
          <Text style={styles.footText}>{sht('discardPile', { n: s.discard.length })}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rowReverse: { flexDirection: 'row-reverse' },
  rtlText: { textAlign: 'right', writingDirection: 'rtl' },
  board: {
    alignSelf: 'center',
    padding: PAD,
    gap: 4,
    borderRadius: theme.radius.md,
    backgroundColor: 'rgba(23,26,32,0.92)',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headText: {
    flexShrink: 1,
    fontSize: 11,
    fontFamily: font('bold'),
  },
  headCount: {
    fontSize: 11,
    fontFamily: latinFont('bold'),
  },
  slots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: GAP,
  },
  slot: {
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  enacted: {
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  vetoTag: {
    position: 'absolute',
    top: 2,
  },
  zoneRow: {
    flexDirection: 'row',
  },
  zone: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 15,
    borderRadius: 4,
    borderWidth: 1,
    paddingHorizontal: 3,
    overflow: 'hidden',
  },
  zoneText: {
    flexShrink: 1,
    fontSize: 8.5,
    lineHeight: 12,
    fontFamily: font('bold'),
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 10,
    rowGap: 2,
    marginTop: 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  legendText: {
    fontSize: 10,
    lineHeight: 15,
    fontFamily: font('semibold'),
    color: theme.colors.inkSoft,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
    paddingTop: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  trackerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  footText: {
    fontSize: 10.5,
    lineHeight: 15,
    fontFamily: font('semibold'),
    color: theme.colors.inkSoft,
  },
  dot: {
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: theme.colors.warning + 'aa',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotOn: {
    backgroundColor: theme.colors.warning,
    borderColor: theme.colors.warning,
  },
  dotLast: {
    width: 15,
    height: 15,
    borderRadius: 8,
  },
});
