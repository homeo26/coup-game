/**
 * One seat in the grid: avatar, name and office, plus marks only this viewer
 * may see (roles they know, their own investigation results) and public ones
 * (term limit, vote progress, the last revealed ballot, executed).
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { Avatar } from '../../components/Avatar';
import { DeadAvatar, SeatFx, StrikeFx, useRecoil } from '../../components/KillFx';
import { Hourglass } from '../../components/Hourglass';
import { Pressy } from '../../components/Pressy';
import { font, theme } from '../../theme';
import { Party, SHRole } from '../types';
import { isRTL } from '../../i18n';
import { sht } from '../i18n';
import { ROLE_LOOK, SH_COLORS } from './palette';

export interface SeatInfo {
  id: string;
  name: string;
  avatar?: string;
  isMe: boolean;
  alive: boolean;
  /** Walked out rather than executed. */
  gone: boolean;
  office: 'president' | 'chancellor' | 'candidate' | null;
  termLocked: boolean;
  /** What this viewer knows: a role (teammate, own seat) or an investigated party. */
  know: { role: SHRole } | { party: Party } | null;
  /** Last election's ballot, revealed. */
  ballot: boolean | null;
  voting: 'done' | 'waiting' | null;
  selectable: boolean;
  selected: boolean;
}

export function Seat({
  info,
  width,
  onPress,
  fx,
}: {
  info: SeatInfo;
  width: number;
  onPress: () => void;
  /** An execution playing on this seat. */
  fx?: SeatFx;
}) {
  const size = width < 64 ? 34 : 40;
  const rtl = isRTL();
  const recoil = useRecoil(fx?.strike, rtl ? -1 : 1);
  const ring = size + 6;
  const knowLook = info.know
    ? 'role' in info.know
      ? ROLE_LOOK[info.know.role]
      : ROLE_LOOK[info.know.party]
    : null;
  const isHitler = !!info.know && 'role' in info.know && info.know.role === 'hitler';
  const officeColor =
    info.office === 'president'
      ? SH_COLORS.president
      : info.office
        ? theme.colors.goldLight
        : null;
  let status: string | null = null;
  let statusColor: string = theme.colors.inkFaint;
  if (!info.alive) {
    status = sht(info.gone ? 'leftGame' : 'executed');
    statusColor = theme.colors.danger;
  } else if (info.office) {
    status = sht(info.office);
    statusColor = officeColor!;
  } else if (info.know && 'role' in info.know && !info.isMe) {
    status = sht(ROLE_LOOK[info.know.role].name);
    statusColor = ROLE_LOOK[info.know.role].light;
  } else if (info.know && 'party' in info.know) {
    status = sht(ROLE_LOOK[info.know.party].name);
    statusColor = ROLE_LOOK[info.know.party].light;
  } else if (info.isMe) {
    status = sht('you');
  }

  return (
    <Pressy
      scaleTo={0.94}
      disabled={!info.selectable}
      noDimWhenDisabled
      onPress={onPress}
      accessibilityRole={info.selectable ? 'button' : undefined}
      accessibilityLabel={info.name}
      testID="sh-seat"
      style={[
        styles.seat,
        { width },
        info.isMe && styles.seatMe,
        info.selectable && styles.seatSelectable,
        info.selected && styles.seatSelected,
      ]}
    >
      <View style={{ width: size + 6, height: size + 6 }}>
        <View
          style={[
            styles.ring,
            { width: size + 6, height: size + 6, borderRadius: (size + 6) / 2 },
            officeColor ? { borderColor: officeColor } : null,
          ]}
        >
          <Animated.View style={recoil}>
            <DeadAvatar
              dead={!info.alive}
              size={size}
              stamp={fx?.skull}
              icon={info.gone ? 'exit-outline' : 'skull'}
            >
              <Avatar id={info.avatar} size={size} ring={1.5} />
            </DeadAvatar>
          </Animated.View>
        </View>
        {knowLook ? (
          isHitler ? (
            <View style={[styles.badge, styles.badgeTopEnd, styles.hitlerBadge]}>
              <Ionicons name={knowLook.icon} size={11} color={SH_COLORS.fascistLight} />
            </View>
          ) : (
            <View style={[styles.badge, styles.badgeTopEnd, { backgroundColor: knowLook.color }]}>
              <Ionicons
                name={info.know && 'party' in info.know ? 'search' : knowLook.icon}
                size={10}
                color="#fff"
              />
            </View>
          )
        ) : null}
        {info.office === 'president' ? (
          <View
            style={[styles.badge, styles.badgeTopStart, { backgroundColor: SH_COLORS.president }]}
          >
            <Ionicons name="star" size={9} color={theme.colors.inkOnGold} />
          </View>
        ) : info.office ? (
          <View
            style={[styles.badge, styles.badgeTopStart, styles.chancellorBadge]}
          >
            <Ionicons name="ribbon" size={9} color={theme.colors.inkOnGold} />
          </View>
        ) : null}
        {info.termLocked ? (
          <View style={[styles.badge, styles.badgeBottomStart, styles.lockBadge]}>
            <Ionicons name="lock-closed" size={9} color={theme.colors.inkSoft} />
          </View>
        ) : null}
        {info.voting ? (
          <View style={[styles.badge, styles.badgeBottomEnd, styles.voteBadge]}>
            {info.voting === 'done' ? (
              <Ionicons name="checkmark-sharp" size={10} color={theme.colors.success} />
            ) : (
              <Hourglass size={9} color={theme.colors.warning} hold={1200} />
            )}
          </View>
        ) : null}
        {info.ballot !== null && !info.voting ? (
          <View style={styles.ballotWrap} pointerEvents="none">
            <Animated.View
              entering={ZoomIn.duration(260)}
              style={[
                styles.ballot,
                { backgroundColor: info.ballot ? SH_COLORS.ja : SH_COLORS.nein },
              ]}
            >
              <Text style={styles.ballotText} numberOfLines={1}>
                {sht(info.ballot ? 'ja' : 'nein')}
              </Text>
            </Animated.View>
          </View>
        ) : null}
      </View>
      <Text
        style={[styles.name, !info.alive && styles.nameDead]}
        numberOfLines={1}
        testID="sh-seat-name"
      >
        {info.name}
      </Text>
      <Text
        style={[styles.status, { color: statusColor }]}
        numberOfLines={1}
        testID="sh-seat-status"
      >
        {status ?? ' '}
      </Text>
      {fx?.strike ? (
        <StrikeFx
          key={fx.strike.key}
          kind={fx.strike.kind}
          delay={fx.strike.delay}
          size={size}
          // the avatar box sits 5px down (padding), inside a 1.5px border
          center={{ x: width / 2 - 1.5, y: 5 + ring / 2 }}
          mirror={rtl}
        />
      ) : null}
    </Pressy>
  );
}

const styles = StyleSheet.create({
  seat: {
    alignItems: 'center',
    paddingTop: 5,
    paddingBottom: 3,
    paddingHorizontal: 2,
    borderRadius: theme.radius.sm,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  seatMe: {
    backgroundColor: 'rgba(233,235,240,0.05)',
    borderColor: theme.colors.border,
  },
  seatSelectable: {
    borderColor: theme.colors.borderBright,
    backgroundColor: 'rgba(233,235,240,0.06)',
  },
  seatSelected: {
    borderColor: theme.colors.goldLight,
    backgroundColor: 'rgba(233,235,240,0.16)',
  },
  ring: {
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: theme.colors.background,
  },
  badgeTopEnd: { top: -3, right: -5 },
  badgeTopStart: { top: -3, left: -5 },
  badgeBottomStart: { bottom: -2, left: -5 },
  badgeBottomEnd: { bottom: -2, right: -5 },
  lockBadge: { backgroundColor: theme.colors.surfaceHover },
  chancellorBadge: { backgroundColor: theme.colors.goldLight },
  hitlerBadge: {
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: SH_COLORS.hitlerDeep,
    borderWidth: 2,
    borderColor: SH_COLORS.fascist,
  },
  voteBadge: { backgroundColor: 'rgba(8,10,14,0.95)', borderColor: theme.colors.borderBright },
  ballotWrap: {
    position: 'absolute',
    bottom: -7,
    left: -12,
    right: -12,
    alignItems: 'center',
  },
  ballot: {
    paddingHorizontal: 5,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: theme.colors.background,
  },
  ballotText: {
    fontSize: 9,
    lineHeight: 13,
    fontFamily: font('black'),
    color: '#fff',
  },
  name: {
    marginTop: 6,
    maxWidth: '100%',
    fontSize: 11,
    lineHeight: 16,
    fontFamily: font('bold'),
    color: theme.colors.ink,
  },
  nameDead: {
    color: theme.colors.inkFaint,
    textDecorationLine: 'line-through',
  },
  status: {
    maxWidth: '100%',
    fontSize: 9.5,
    lineHeight: 13,
    fontFamily: font('bold'),
  },
});
