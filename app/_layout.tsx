import React, { useEffect, useState } from 'react';
import { I18nManager, LogBox, Platform, View } from 'react-native';

// The Firestore web SDK logs WebChannel transport noise on RN; the LogBox
// pill it spawns overlays (and steals taps from) the bottom action area.
// Reanimated's layout-animation advisory is likewise dev-only noise.
LogBox.ignoreLogs([/WebChannelConnection/, /@firebase\/firestore/, /\[Reanimated\]/]);
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import {
  useFonts,
  Cairo_400Regular,
  Cairo_600SemiBold,
  Cairo_700Bold,
  Cairo_900Black,
} from '@expo-google-fonts/cairo';
import {
  Poppins_400Regular,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_900Black,
} from '@expo-google-fonts/poppins';
import { theme } from '../src/theme';
import { SettingsProvider } from '../src/settings';
import { RoomProvider } from '../src/net/RoomContext';

/** Web: start with the fallback fonts if ours are slow; they swap in when they arrive. */
const FONT_WAIT_MS = 2500;

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Cairo_400Regular,
    Cairo_600SemiBold,
    Cairo_700Bold,
    Cairo_900Black,
    Poppins_400Regular,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_900Black,
  });

  useEffect(() => {
    // Keep native direction pinned to LTR — RTL is handled manually per
    // component (row-reverse / textAlign) driven by the app language.
    if (I18nManager.isRTL) {
      I18nManager.allowRTL(false);
      I18nManager.forceRTL(false);
    }
  }, []);

  const [fontWaitOver, setFontWaitOver] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const id = setTimeout(() => setFontWaitOver(true), FONT_WAIT_MS);
    return () => clearTimeout(id);
  }, []);
  // A font that fails (or times out on a slow connection) must not leave the screen blank.
  const ready = fontsLoaded || !!fontError || fontWaitOver;

  // Web: lift the boot screen in index.html once the app has drawn.
  useEffect(() => {
    if (ready && Platform.OS === 'web') {
      (window as unknown as { __coupReady?: () => void }).__coupReady?.();
    }
  }, [ready]);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: theme.colors.background }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <SettingsProvider>
          <RoomProvider>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: theme.colors.background },
              }}
            >
              <Stack.Screen name="index" />
            </Stack>
          </RoomProvider>
        </SettingsProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
