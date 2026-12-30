/**
 * Secret Hitler rules for the Rules tab, in our own words. Rendered inside
 * the Rules tab's ScrollView, so it has no scroller of its own.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Theme, font, latinFont, useStyles, useTheme } from '../theme';
import { useSettings } from '../settings';
import { isRTL } from '../i18n';
import { fascistTrack } from './engine';
import { Power } from './types';
import { sht } from './i18n';
import { POWER_ICON, POWER_NAME, ROLE_LOOK, SH_COLORS } from './components/palette';

/** Liberals and fascists (besides Hitler) by player count. */
const SETUP: [number, number, number][] = [
  [5, 3, 1],
  [6, 4, 1],
  [7, 4, 2],
  [8, 5, 2],
  [9, 5, 3],
  [10, 6, 3],
];

const POWER_GROUPS: { label: string; players: number }[] = [
  { label: '5–6', players: 5 },
  { label: '7–8', players: 7 },
  { label: '9–10', players: 9 },
];

const POWER_TEXT: Record<Power, string> = {
  investigate: 'rulesInvestigateText',
  special_election: 'rulesSpecialText',
  peek: 'rulesPeekText',
  execute: 'rulesExecuteText',
};

export function SHRules() {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const { lang } = useSettings();
  void lang;
  const rtl = isRTL();
  const rtlText = rtl ? styles.rtlText : null;
  const row = rtl ? styles.rowReverse : null;

  const Section = ({ title, body }: { title: string; body: string }) => (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, rtlText]}>{title}</Text>
      <Text style={[styles.paragraph, rtlText]}>{body}</Text>
    </View>
  );

  return (
    <View>
      <Text style={[styles.paragraph, rtlText, styles.intro]}>{sht('rulesIntro')}</Text>

      <Section title={sht('rulesGoalTitle')} body={sht('rulesGoalText')} />

      {/* Setup by player count */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, rtlText]}>{sht('rulesSetupTitle')}</Text>
        <View style={styles.card}>
          <View style={[styles.tRow, row]}>
            <Text style={[styles.tHead, rtlText]} numberOfLines={1}>
              {sht('rulesPlayers')}
            </Text>
            {SETUP.map(([n]) => (
              <Text key={n} style={[styles.tCell, styles.tCellHead]}>
                {n}
              </Text>
            ))}
          </View>
          <View style={[styles.tRow, row]}>
            <View style={[styles.tHeadBox, row]}>
              <Ionicons name={ROLE_LOOK.liberal.icon} size={12} color={SH_COLORS.liberal} />
              <Text
                style={[styles.tHead, styles.tHeadFlex, { color: SH_COLORS.liberalLight }, rtlText]}
                numberOfLines={1}
              >
                {sht('liberals')}
              </Text>
            </View>
            {SETUP.map(([n, l]) => (
              <Text key={n} style={[styles.tCell, { color: SH_COLORS.liberalLight }]}>
                {l}
              </Text>
            ))}
          </View>
          <View style={[styles.tRow, row]}>
            <View style={[styles.tHeadBox, row]}>
              <Ionicons name={ROLE_LOOK.fascist.icon} size={12} color={SH_COLORS.fascist} />
              <Text
                style={[styles.tHead, styles.tHeadFlex, { color: SH_COLORS.fascistLight }, rtlText]}
                numberOfLines={1}
              >
                {sht('fascists')}
              </Text>
            </View>
            {SETUP.map(([n, , f]) => (
              <Text key={n} style={[styles.tCell, { color: SH_COLORS.fascistLight }]}>
                {f}
              </Text>
            ))}
          </View>
          <View style={[styles.tRow, row, styles.tRowLast]}>
            <View style={[styles.tHeadBox, row]}>
              <Ionicons name={ROLE_LOOK.hitler.icon} size={12} color={SH_COLORS.hitlerLight} />
              <Text
                style={[styles.tHead, styles.tHeadFlex, { color: SH_COLORS.hitlerLight }, rtlText]}
                numberOfLines={1}
              >
                {sht('roleHitler')}
              </Text>
            </View>
            {SETUP.map(([n]) => (
              <Text key={n} style={[styles.tCell, { color: SH_COLORS.hitlerLight }]}>
                1
              </Text>
            ))}
          </View>
        </View>
        <Text style={[styles.paragraph, rtlText, styles.after]}>{sht('rulesSetupText')}</Text>
      </View>

      <Section title={sht('rulesRoundTitle')} body={sht('rulesRoundText')} />
      <Section title={sht('rulesElectionTitle')} body={sht('rulesElectionText')} />
      <Section title={sht('rulesTermTitle')} body={sht('rulesTermText')} />
      <Section title={sht('rulesChaosTitle')} body={sht('rulesChaosText')} />
      <Section title={sht('rulesSessionTitle')} body={sht('rulesSessionText')} />

      {/* Powers by player count */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, rtlText]}>{sht('rulesPowersTitle')}</Text>
        <Text style={[styles.paragraph, rtlText, styles.before]}>{sht('rulesPowersText')}</Text>
        <View style={styles.card}>
          <View style={[styles.tRow, row]}>
            <Text style={[styles.tHead, rtlText]} numberOfLines={1}>
              {sht('rulesPlayers')}
            </Text>
            {[1, 2, 3, 4, 5].map((i) => (
              <View key={i} style={styles.tCellBox}>
                <Ionicons name="skull" size={11} color={SH_COLORS.fascist} />
                <Text style={[styles.tCellSmall, { color: SH_COLORS.fascistLight }]}>{i}</Text>
              </View>
            ))}
          </View>
          {POWER_GROUPS.map((g, gi) => (
            <View
              key={g.label}
              style={[styles.tRow, row, gi === POWER_GROUPS.length - 1 && styles.tRowLast]}
            >
              <Text style={[styles.tHead, styles.num, rtlText]}>{g.label}</Text>
              {fascistTrack(g.players).map((p, i) => (
                <View key={i} style={styles.tCellBox}>
                  {p ? (
                    <Ionicons name={POWER_ICON[p]} size={16} color={theme.colors.goldLight} />
                  ) : (
                    <Text style={[styles.tCellSmall, { color: theme.colors.inkFaint }]}>—</Text>
                  )}
                </View>
              ))}
            </View>
          ))}
        </View>
        <View style={styles.powerList}>
          {(['investigate', 'special_election', 'peek', 'execute'] as Power[]).map((p) => (
            <View key={p} style={[styles.powerRow, row]}>
              <View style={styles.powerIcon}>
                <Ionicons name={POWER_ICON[p]} size={16} color={theme.colors.goldLight} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.powerName, rtlText]}>{sht(POWER_NAME[p])}</Text>
                <Text style={[styles.powerText, rtlText]}>{sht(POWER_TEXT[p])}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <Section title={sht('rulesVetoTitle')} body={sht('rulesVetoText')} />
      <Section title={sht('rulesHouseTitle')} body={sht('rulesHouseText')} />

      <View style={[styles.credit, row]}>
        <Ionicons name="information-circle-outline" size={14} color={theme.colors.inkFaint} />
        <Text style={[styles.creditText, rtlText]}>{sht('rulesCredit')}</Text>
      </View>
      <View style={{ height: 24 }} />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    rtlText: {
      textAlign: 'right',
      writingDirection: 'rtl',
    },
    rowReverse: {
      flexDirection: 'row-reverse',
    },
    intro: {
      marginBottom: 14,
    },
    section: {
      marginBottom: 14,
    },
    sectionTitle: {
      fontSize: 16,
      fontFamily: font('bold'),
      color: theme.colors.goldLight,
      marginBottom: 4,
    },
    paragraph: {
      fontSize: 13.5,
      lineHeight: 22,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
    },
    before: { marginBottom: 8 },
    after: { marginTop: 8 },
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    tRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 34,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    tRowLast: {
      borderBottomWidth: 0,
    },
    tHeadBox: {
      width: 84,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    tHead: {
      width: 84,
      fontSize: 12,
      fontFamily: font('bold'),
      color: theme.colors.inkSoft,
    },
    tHeadFlex: {
      width: undefined,
      flex: 1,
    },
    num: {
      fontFamily: latinFont('semibold'),
    },
    tCell: {
      flex: 1,
      textAlign: 'center',
      fontSize: 13,
      fontFamily: latinFont('bold'),
      color: theme.colors.ink,
    },
    tCellHead: {
      color: theme.colors.inkSoft,
    },
    tCellBox: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    tCellSmall: {
      fontSize: 12,
      fontFamily: latinFont('bold'),
    },
    powerList: {
      marginTop: 8,
      gap: 8,
    },
    powerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 10,
    },
    powerIcon: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: theme.colors.borderBright,
      backgroundColor: theme.colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    powerName: {
      fontSize: 14,
      fontFamily: font('bold'),
      color: theme.colors.ink,
    },
    powerText: {
      fontSize: 12.5,
      lineHeight: 19,
      fontFamily: font('semibold'),
      color: theme.colors.inkSoft,
      marginTop: 1,
    },
    credit: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 6,
      marginTop: 4,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    creditText: {
      flex: 1,
      fontSize: 11.5,
      lineHeight: 17,
      fontFamily: font('semibold'),
      color: theme.colors.inkFaint,
    },
  });
