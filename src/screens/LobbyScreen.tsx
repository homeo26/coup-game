/**
 * LobbyScreen — waiting room: big shareable code, live roster, and the
 * start button for the host (2–6 players).
 */
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Theme, font, latinFont, useStyles, useTheme } from '../theme';
import { Pressy } from '../components/Pressy';
import { Avatar } from '../components/Avatar';
import { Breathing } from '../components/Breathing';
import { MessageSheet, SheetMessage } from '../components/MessageSheet';
import { useRoom } from '../net/RoomContext';
import { joinLink } from '../net/deeplink';
import { shareText } from '../share';
import { useSettings } from '../settings';
import { t, isRTL } from '../i18n';
import { GAMES } from '../games';
import * as haptics from '../haptics';
import * as sound from '../sound';

export function LobbyScreen() {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const { lang } = useSettings();
  const { room, myId, start, leave, setTimer } = useRoom();
  const [notice, setNotice] = useState<SheetMessage | null>(null);
  const [starting, setStarting] = useState(false);
  void lang;

  // a friend walking into the room gets a little chime
  const seats = room?.roster.length ?? 0;
  const prevSeats = useRef(seats);
  useEffect(() => {
    if (seats > prevSeats.current) sound.play('join');
    prevSeats.current = seats;
  }, [seats]);

  if (!room) return null;
  const isHost = room.hostId === myId;
  const limits = GAMES[room.kind];
  const canStart = room.roster.length >= limits.minPlayers;
  const rtl = isRTL();

  const onStart = async () => {
    setStarting(true);
    try {
      haptics.success();
      await start();
    } catch {
      setNotice({ icon: 'cloud-offline-outline', title: t('appName'), body: t('offline') });
    } finally {
      setStarting(false);
    }
  };

  const onLeave = () => {
    setNotice({
      icon: 'exit-outline',
      title: t('leaveGameTitle'),
      body: t('leaveLobbyBody'),
      actionLabel: t('leave'),
      destructive: true,
      onAction: () => leave(),
    });
  };

  const shareCode = () => {
    haptics.light();
    shareText(t('shareMessage', { code: room.code, link: joinLink(room.code) }))
      .then((r) => {
        if (r === 'copied') setNotice({ icon: 'copy-outline', title: t('lobby'), body: t('inviteCopied') });
      })
      .catch(() => {});
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <Breathing />
      <View style={[styles.header, rtl && styles.rowReverse]}>
        <Pressy scaleTo={0.85} style={styles.iconBtn} onPress={onLeave} hitSlop={8}>
          <Ionicons name="exit-outline" size={20} color={theme.colors.danger} />
        </Pressy>
        <Text style={styles.title}>
          {room.kind === 'sh' ? `${t('lobby')} · ${t('gameSH')}` : t('lobby')}
        </Text>
        <View style={{ width: 38 }} />
      </View>

      {/* Scrolls when the room doesn't fit (six players, a short screen);
          otherwise the footer sits at the bottom as before. */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(350)} style={styles.codeCard}>
          <Text style={styles.codeLabel}>{t('roomCode')}</Text>
          <Pressy scaleTo={0.97} onPress={shareCode}>
            <Text style={styles.code}>{room.code}</Text>
          </Pressy>
          <View style={[styles.shareRow, rtl && styles.rowReverse]}>
            <Ionicons name="share-social-outline" size={14} color={theme.colors.inkSoft} />
            <Text style={styles.shareHint}>{t('shareCode')}</Text>
          </View>
        </Animated.View>

        <Text style={[styles.section, rtl && styles.rtlText]}>{t('timerTitle')}</Text>
        <View style={[styles.timerRow, rtl && styles.rowReverse]}>
          {[0, 30, 60].map((secs) => {
            const selected = (room.timerSec ?? 0) === secs;
            return (
              <Pressy
                key={secs}
                scaleTo={0.94}
                disabled={!isHost}
                noDimWhenDisabled
                onPress={() => {
                  haptics.selection();
                  sound.play('select');
                  setTimer(secs);
                }}
                style={[styles.timerChip, selected && styles.timerChipSel]}
              >
                <Text style={[styles.timerChipText, selected && styles.timerChipTextSel]}>
                  {secs === 0 ? t('timerOff') : t('timerSecs', { n: secs })}
                </Text>
              </Pressy>
            );
          })}
        </View>
        <Text style={[styles.timerHint, rtl && styles.rtlText]}>
          {isHost ? t('timerHint') : t('timerHintGuest')}
        </Text>

        <Text style={[styles.section, rtl && styles.rtlText]}>
          {t('players')} ({room.roster.length}/{limits.maxPlayers})
        </Text>
        <View style={styles.list}>
          {room.roster.map((p, i) => (
            <Animated.View
              key={p.id}
              entering={FadeInDown.duration(300).delay(Math.min(i * 50, 250))}
              layout={LinearTransition.duration(200)}
              style={[styles.playerRow, rtl && styles.rowReverse]}
            >
              <Avatar id={p.avatar} size={36} ring={2} />
              <Text style={[styles.playerName, rtl && styles.rtlText]} numberOfLines={1}>
                {p.name}
              </Text>
              {p.id === room.hostId ? (
                <View style={styles.badge}>
                  <Ionicons name="star" size={10} color={theme.colors.inkOnGold} />
                  <Text style={styles.badgeText}>{t('host')}</Text>
                </View>
              ) : null}
              {p.id === myId ? (
                <View style={[styles.badge, styles.youBadge]}>
                  <Text style={styles.badgeText}>{t('you')}</Text>
                </View>
              ) : null}
            </Animated.View>
          ))}
        </View>

        <View style={styles.footer}>
          {isHost ? (
            <>
              {!canStart ? (
                <Text style={styles.waitText}>
                  {limits.minPlayers === 2 ? t('needTwo') : t('needPlayers', { n: limits.minPlayers })}
                </Text>
              ) : null}
              <Pressy
                scaleTo={0.96}
                style={[styles.startBtn, (!canStart || starting) && styles.btnDisabled]}
                disabled={!canStart || starting}
                onPress={onStart}
              >
                <Ionicons name="play" size={20} color={theme.colors.inkOnGold} />
                <Text style={styles.startText}>{starting ? '…' : t('startGame')}</Text>
              </Pressy>
            </>
          ) : (
            <Text style={styles.waitText}>{t('waitingHost')}</Text>
          )}
        </View>
      </ScrollView>
      <MessageSheet message={notice} onClose={() => setNotice(null)} />
    </SafeAreaView>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    scroll: { flex: 1 },
    scrollContent: { flexGrow: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingTop: 6,
    },
    rowReverse: {
      flexDirection: 'row-reverse',
    },
    rtlText: {
      textAlign: 'right',
      writingDirection: 'rtl',
    },
    iconBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.colors.surfaceHover,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontSize: 18,
      fontFamily: font('black'),
      color: theme.colors.ink,
    },
    codeCard: {
      margin: 20,
      marginBottom: 8,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.borderBright,
      alignItems: 'center',
      paddingVertical: 20,
      ...theme.shadow.card,
    },
    codeLabel: {
      fontSize: 12,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
    },
    code: {
      fontSize: 52,
      fontFamily: latinFont('black'),
      color: theme.colors.goldLight,
      letterSpacing: 14,
      marginVertical: 2,
    },
    shareRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    shareHint: {
      fontSize: 12,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
    },
    section: {
      fontSize: 15,
      fontFamily: font('bold'),
      color: theme.colors.ink,
      paddingHorizontal: 22,
      marginTop: 14,
      marginBottom: 8,
    },
    list: {
      paddingHorizontal: 20,
      gap: 8,
    },
    timerRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 6,
      paddingHorizontal: 20,
    },
    timerChip: {
      flex: 1,
      height: 44,
      borderRadius: theme.radius.md,
      borderWidth: 1.5,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    timerChipSel: {
      borderColor: theme.colors.gold,
      backgroundColor: theme.colors.surfaceHover,
    },
    timerChipText: {
      fontSize: 13.5,
      fontFamily: font('bold'),
      color: theme.colors.inkSoft,
    },
    timerChipTextSel: {
      color: theme.colors.goldLight,
    },
    timerHint: {
      fontSize: 11.5,
      fontFamily: font('semibold'),
      color: theme.colors.inkFaint,
      marginBottom: 14,
      paddingHorizontal: 22,
    },
    playerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingHorizontal: 14,
      height: 54,
    },
    avatar: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.colors.surfaceHover,
      borderWidth: 1,
      borderColor: theme.colors.borderBright,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      fontSize: 14,
      fontFamily: font('bold'),
      color: theme.colors.goldLight,
    },
    playerName: {
      flex: 1,
      fontSize: 15,
      fontFamily: font('bold'),
      color: theme.colors.ink,
    },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: theme.colors.gold,
      borderRadius: theme.radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    youBadge: {
      backgroundColor: theme.colors.surfaceHover,
      borderWidth: 1,
      borderColor: theme.colors.gold,
    },
    badgeText: {
      fontSize: 11,
      fontFamily: font('bold'),
      color: theme.colors.ink,
    },
    footer: {
      marginTop: 'auto',
      padding: 20,
      gap: 10,
      alignItems: 'center',
    },
    waitText: {
      fontSize: 13,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
    },
    startBtn: {
      alignSelf: 'stretch',
      height: 56,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.gold,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 8,
      ...theme.shadow.goldGlow,
    },
    btnDisabled: {
      opacity: 0.5,
    },
    startText: {
      fontSize: 16,
      fontFamily: font('bold'),
      color: theme.colors.inkOnGold,
    },
  });
