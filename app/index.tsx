/**
 * Tab host — all tabs (Play / Chat / Rules / More) are mounted
 * side-by-side inside a PagerView; nothing unmounts on tab change and
 * swipe navigation works. The Play tab morphs between Home → Lobby →
 * Game following the active room's state.
 * A wide landscape window gets a split view instead: Play on the left,
 * the other tabs in a side panel with its own switcher (src/layout.ts).
 */
import React, { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import PagerView from '../src/components/Pager';
import { ChatScreen } from '../src/screens/ChatScreen';
import { HomeScreen } from '../src/screens/HomeScreen';
import { LobbyScreen } from '../src/screens/LobbyScreen';
import { GameScreen } from '../src/screens/GameScreen';
import { RulesScreen } from '../src/screens/RulesScreen';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { SHGameScreen } from '../src/sh/SHGameScreen';
import { isSH } from '../src/games';
import { PanelTabs, TABS_IDLE, TABS_IN_ROOM, TabBar, TabName } from '../src/components/TabBar';
import { DIVIDER_W, useSplitLayout } from '../src/layout';
import { useRoom } from '../src/net/RoomContext';
import { useSettings } from '../src/settings';
import * as music from '../src/music';
import * as sound from '../src/sound';
import { Theme, useStyles } from '../src/theme';

function PlayTab() {
  const { room } = useRoom();
  const stage = !room ? 'home' : room.status === 'lobby' ? 'lobby' : 'game';
  return (
    <Animated.View key={stage} entering={FadeIn.duration(380)} style={{ flex: 1 }}>
      {stage === 'home' ? (
        <HomeScreen />
      ) : stage === 'lobby' ? (
        <LobbyScreen />
      ) : isSH(room!.game) ? (
        <SHGameScreen />
      ) : (
        <GameScreen />
      )}
    </Animated.View>
  );
}

export default function TabsHost() {
  const styles = useStyles(makeStyles);
  const pagerRef = useRef<PagerView>(null);
  const [page, setPage] = useState(0);
  const [chatSeen, setChatSeen] = useState(0);
  const { room, myId } = useRoom();
  const { music: musicOn } = useSettings();
  const insets = useSafeAreaInsets();
  const split = useSplitLayout();
  /** The side panel's page in split view; follows the pager's last non-Play page. */
  const [panelTab, setPanelTab] = useState<TabName>('chat');
  // The pager (and the Play tab in it) stays mounted across layouts; it starts back on Play.
  const [wasSplit, setWasSplit] = useState(!!split);
  if (wasSplit !== !!split) {
    setWasSplit(!!split);
    setPage(0);
  }

  // Joining/creating a room snaps back to the Play tab.
  const roomCode = room?.code ?? null;
  useEffect(() => {
    // joining or leaving a room returns to Play (and leaving removes the
    // chat page, so we must not be sitting on it)
    pagerRef.current?.setPage(0);
    setChatSeen(0);
    // in split view the chat opens beside the table
    if (roomCode) setPanelTab('chat');
  }, [roomCode]);

  // Preload every sound once, so the first cue never gets swallowed.
  useEffect(() => {
    sound.warmup();
  }, []);

  // Each table has its own cue; menus and the lobby share the calm one.
  const scene: music.Scene =
    room?.status !== 'playing' ? 'menu' : room.kind === 'sh' ? 'sh' : 'table';
  useEffect(() => {
    music.setScene(scene);
  }, [scene]);

  // Music plays everywhere in the app (home included) while the toggle
  // is on, and pauses whenever the app goes to the background.
  useEffect(() => {
    if (musicOn) music.start(scene);
    else music.stop();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        // no argument: the scene may have changed since this effect ran
        if (musicOn) music.start();
      } else {
        music.stop();
      }
    });
    // watchdog: sound effects and focus changes can stop the loop
    const tick = setInterval(() => {
      if (musicOn && AppState.currentState === 'active') music.ensurePlaying();
    }, 2000);
    return () => {
      sub.remove();
      clearInterval(tick);
      music.stop();
    };
  }, [musicOn]);

  // The chat page only exists while in a room — otherwise it isn't in the
  // pager at all, so it can't be reached by swiping either.
  const tabs = room ? TABS_IN_ROOM : TABS_IDLE;
  const chatIndex = tabs.indexOf('chat');
  // Split view: the pager holds only Play; the rest live in the side panel.
  const pagerTabs: TabName[] = split ? ['play'] : tabs;
  const panelTabs: TabName[] = tabs.filter((tab) => tab !== 'play');
  const panel = panelTabs.includes(panelTab) ? panelTab : panelTabs[0];
  const chatOpen = chatIndex >= 0 && (split ? panel === 'chat' : page === chatIndex);

  // Unread chat: everything after the last time the chat tab was open.
  const chatLen = room?.chat.length ?? 0;
  useEffect(() => {
    if (chatOpen) setChatSeen(chatLen);
  }, [chatOpen, chatLen]);
  const lastMsg = chatLen > 0 ? room!.chat[chatLen - 1] : null;
  const prevLen = useRef(chatLen);
  useEffect(() => {
    // ping for incoming messages while the chat tab is closed
    if (chatLen > prevLen.current && !chatOpen && lastMsg && lastMsg.u !== myId) {
      sound.play('chat');
    }
    prevLen.current = chatLen;
  }, [chatLen, chatOpen, lastMsg, myId]);
  const chatBadge = chatOpen ? 0 : Math.max(0, chatLen - chatSeen);

  // Android hardware back: return to the Play tab first, then exit.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!split && page !== 0) {
        pagerRef.current?.setPage(0);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [page, split]);

  const screen = (tab: TabName) =>
    tab === 'play' ? (
      <PlayTab />
    ) : tab === 'chat' ? (
      <ChatScreen />
    ) : tab === 'rules' ? (
      <RulesScreen />
    ) : (
      <SettingsScreen />
    );

  // The same element tree in both layouts, so switching never remounts the Play tab.
  return (
    <View style={[styles.root, split && styles.splitRoot]}>
      <View
        style={
          split
            ? [styles.splitFrame, { width: split.total, paddingBottom: insets.bottom }]
            : styles.fill
        }
      >
        <View style={split ? { width: split.game } : styles.fill}>
          <PagerView
            ref={pagerRef}
            style={styles.pager}
            initialPage={0}
            offscreenPageLimit={3}
            onPageSelected={(e) => {
              const i = e.nativeEvent.position;
              setPage(i);
              const tab = pagerTabs[i];
              if (tab && tab !== 'play') setPanelTab(tab);
            }}
          >
            {pagerTabs.map((tab) => (
              <View key={tab} style={styles.page}>
                {screen(tab)}
              </View>
            ))}
          </PagerView>
          {split ? null : (
            <TabBar
              tabs={tabs}
              activeIndex={page}
              onPress={(i) => pagerRef.current?.setPage(i)}
              chatBadge={chatBadge}
            />
          )}
        </View>
        {split ? <View style={styles.divider} /> : null}
        {split ? (
          <View style={{ width: split.panel }}>
            <PanelTabs tabs={panelTabs} active={panel} onPress={setPanelTab} chatBadge={chatBadge} />
            {/* the switcher above already clears the status bar */}
            <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
              {panelTabs.map((tab) => (
                <View
                  key={tab}
                  testID={`panel-${tab}`}
                  style={[styles.page, tab !== panel && styles.hidden]}
                >
                  {screen(tab)}
                </View>
              ))}
            </SafeAreaInsetsContext.Provider>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    fill: {
      flex: 1,
    },
    splitRoot: {
      backgroundColor: '#08090b',
    },
    splitFrame: {
      flex: 1,
      flexDirection: 'row',
      alignSelf: 'center',
      backgroundColor: theme.colors.background,
      shadowColor: '#000',
      shadowOpacity: 0.6,
      shadowRadius: 60,
      shadowOffset: { width: 0, height: 0 },
    },
    divider: {
      width: DIVIDER_W,
      backgroundColor: theme.colors.borderBright,
    },
    hidden: {
      display: 'none',
    },
    pager: {
      flex: 1,
    },
    page: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
  });
