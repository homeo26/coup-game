/**
 * Bottom tab bar — three tabs (Play / Rules / More), gold active state,
 * fixed heights so labels align in both languages. PanelTabs is the split
 * view's switcher for the side panel.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as haptics from '../haptics';
import { Theme, font, useStyles, useTheme } from '../theme';
import { Pressy } from './Pressy';
import { isRTL, t } from '../i18n';

export type TabName = 'play' | 'chat' | 'rules' | 'settings';
/** Pages when in a room (chat included) and when idle (chat absent). */
export const TABS_IN_ROOM: TabName[] = ['play', 'chat', 'rules', 'settings'];
export const TABS_IDLE: TabName[] = ['play', 'rules', 'settings'];

const ICONS: Record<TabName, keyof typeof Ionicons.glyphMap> = {
  play: 'game-controller',
  chat: 'chatbubbles',
  rules: 'book',
  settings: 'ellipsis-horizontal-circle',
};

interface Props {
  /** The pager's current page list — the bar mirrors it exactly. */
  tabs: TabName[];
  activeIndex: number;
  onPress: (index: number) => void;
  /** Unread chat messages since the tab was last open. */
  chatBadge: number;
}

const tabLabels = (): Record<TabName, string> => ({
  play: t('tabPlay'),
  chat: t('tabChat'),
  rules: t('tabRules'),
  settings: t('tabSettings'),
});

export function TabBar({ tabs, activeIndex, onPress, chatBadge }: Props) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const labels = tabLabels();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {tabs.map((tab, index) => {
        const focused = activeIndex === index;
        return (
          <Pressy
            key={tab}
            style={styles.item}
            scaleTo={0.88}
            onPress={() => {
              if (!focused) {
                haptics.selection();
                onPress(index);
              }
            }}
          >
            <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
              <Ionicons
                name={ICONS[tab]}
                size={22}
                color={focused ? theme.colors.gold : theme.colors.tabInactive}
              />
              {tab === 'chat' && chatBadge > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{chatBadge > 9 ? '9+' : chatBadge}</Text>
                </View>
              ) : null}
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: focused ? theme.colors.goldLight : theme.colors.tabInactive,
                  fontFamily: focused ? font('bold') : font('semibold'),
                },
              ]}
            >
              {labels[tab]}
            </Text>
          </Pressy>
        );
      })}
    </View>
  );
}

interface PanelProps {
  /** The side panel's pages (the Play tab sits beside it, so it is never listed). */
  tabs: TabName[];
  active: TabName;
  onPress: (tab: TabName) => void;
  chatBadge: number;
}

/** Split view: the side panel's own switcher, a segmented row along its top edge. */
export function PanelTabs({ tabs, active, onPress, chatBadge }: PanelProps) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const labels = tabLabels();
  const rtl = isRTL();

  return (
    <View style={[styles.panelBar, { paddingTop: insets.top + 10 }]} role="tablist">
      {tabs.map((tab) => {
        const focused = active === tab;
        return (
          <Pressy
            key={tab}
            testID={`panel-tab-${tab}`}
            role="tab"
            aria-selected={focused}
            style={[styles.panelItem, rtl && styles.rowReverse, focused && styles.iconWrapActive]}
            scaleTo={0.94}
            onPress={() => {
              if (!focused) {
                haptics.selection();
                onPress(tab);
              }
            }}
          >
            <View>
              <Ionicons
                name={ICONS[tab]}
                size={18}
                color={focused ? theme.colors.gold : theme.colors.tabInactive}
              />
              {tab === 'chat' && chatBadge > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{chatBadge > 9 ? '9+' : chatBadge}</Text>
                </View>
              ) : null}
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.panelLabel,
                {
                  color: focused ? theme.colors.goldLight : theme.colors.tabInactive,
                  fontFamily: focused ? font('bold') : font('semibold'),
                },
              ]}
            >
              {labels[tab]}
            </Text>
          </Pressy>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    rowReverse: { flexDirection: 'row-reverse' },
    panelBar: {
      flexDirection: 'row',
      gap: 6,
      paddingHorizontal: 12,
      paddingBottom: 10,
      backgroundColor: theme.colors.tabBar,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    panelItem: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      height: 38,
      borderRadius: theme.radius.md,
    },
    panelLabel: {
      fontSize: 13,
      lineHeight: 18,
    },
    bar: {
      flexDirection: 'row',
      backgroundColor: theme.colors.tabBar,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
      paddingTop: 8,
    },
    item: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      height: 52,
    },
    iconWrap: {
      width: 40,
      height: 30,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWrapActive: {
      backgroundColor: 'rgba(212, 168, 84, 0.14)',
    },
    label: {
      fontSize: 11,
      marginTop: 3,
      lineHeight: 15,
    },
    badge: {
      position: 'absolute',
      top: -4,
      right: -6,
      minWidth: 17,
      height: 17,
      borderRadius: 9,
      backgroundColor: theme.colors.danger,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 3,
      borderWidth: 1.5,
      borderColor: theme.colors.tabBar,
    },
    badgeText: {
      fontSize: 9.5,
      fontFamily: font('bold'),
      color: '#fff',
    },
  });
