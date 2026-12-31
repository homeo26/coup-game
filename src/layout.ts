/**
 * Split view for wide landscape windows (desktop browsers, a tablet held
 * sideways): the Play tab on the left, a side panel (Chat / Rules / More)
 * on the right. Anything narrower keeps the phone layout with the pager.
 */
import { useEffect, useLayoutEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/** Narrowest window that gets the split view (it must also be wider than tall). */
export const SPLIT_MIN_W = 900;
const GAME_MIN_W = 500;
const GAME_MAX_W = 620;
const PANEL_MAX_W = 460;
export const DIVIDER_W = 1;

export interface SplitLayout {
  /** Width of the game column, the side panel and both with the divider. */
  game: number;
  panel: number;
  total: number;
  /** Left edge of the game column in the window (the pair is centred). */
  left: number;
}

// A touch screen held upright is never split: an Android keyboard opening also makes the
// viewport wider than tall (see index.html).
function portraitTouchScreen(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const type = window.screen?.orientation?.type;
  return !!type && type.startsWith('portrait') && window.matchMedia('(pointer: coarse)').matches;
}

export function splitLayout(width: number, height: number): SplitLayout | null {
  if (width < SPLIT_MIN_W || width <= height || portraitTouchScreen()) return null;
  const game = Math.round(Math.min(GAME_MAX_W, Math.max(GAME_MIN_W, width * 0.58)));
  const panel = Math.min(PANEL_MAX_W, width - game - DIVIDER_W);
  const total = game + DIVIDER_W + panel;
  return { game, panel, total, left: (width - total) / 2 };
}

/** The split layout for the current window; re-evaluated on resize and rotation. */
export function useSplitLayout(): SplitLayout | null {
  const { width, height } = useWindowDimensions();
  // the screen's orientation can settle after the resize that a rotation fires
  const [, setTurns] = useState(0);
  useEffect(() => {
    const o = Platform.OS === 'web' && typeof window !== 'undefined' ? window.screen?.orientation : null;
    if (!o?.addEventListener) return;
    const onTurn = () => setTurns((n) => n + 1);
    o.addEventListener('change', onTurn);
    return () => o.removeEventListener('change', onTurn);
  }, []);
  const layout = splitLayout(width, height);
  const { game = 0, left = 0 } = layout ?? {};

  // Web: index.html widens #root and lines modals up with the game column from these.
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const html = document.documentElement;
    html.classList.toggle('split', !!layout);
    html.style.setProperty('--play-left', `${left}px`);
    html.style.setProperty('--play-width', `${game}px`);
  }, [!!layout, game, left]);

  return layout;
}
