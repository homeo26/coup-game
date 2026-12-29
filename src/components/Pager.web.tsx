/**
 * Web stand-in for react-native-pager-view: a horizontal, scroll-snapped
 * ScrollView with every page mounted. It keeps the native props and ref
 * API (`setPage`, `onPageSelected`), so the tab host doesn't branch.
 * Each page gets the pager's measured size: a horizontal content container
 * is only as tall as its content, so flex alone would collapse the table.
 */
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleProp,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';

type Props = {
  style?: StyleProp<ViewStyle>;
  initialPage?: number;
  offscreenPageLimit?: number;
  onPageSelected?: (e: { nativeEvent: { position: number } }) => void;
  children?: React.ReactNode;
};

export type PagerHandle = {
  setPage: (index: number) => void;
  setPageWithoutAnimation: (index: number) => void;
};

/** A swipe counts as settled once scroll events stop for this long. */
const SETTLE_MS = 90;

const Pager = forwardRef<PagerHandle, Props>(function Pager(
  { style, initialPage = 0, onPageSelected, children },
  ref,
) {
  const scrollRef = useRef<ScrollView>(null);
  const { width: winW } = useWindowDimensions();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const width = box.w || winW;
  const pages = React.Children.toArray(children);
  const count = pages.length;

  const page = useRef(initialPage);
  const onSelected = useRef(onPageSelected);
  onSelected.current = onPageSelected;
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  const select = (index: number) => {
    if (index === page.current) return;
    page.current = index;
    onSelected.current?.({ nativeEvent: { position: index } });
  };

  const go = (index: number, animated: boolean) => {
    const target = Math.max(0, Math.min(count - 1, index));
    scrollRef.current?.scrollTo({ x: target * width, y: 0, animated });
    select(target);
  };

  useImperativeHandle(ref, () => ({
    setPage: (i) => go(i, true),
    setPageWithoutAnimation: (i) => go(i, false),
  }));

  // A resize (rotation, desktop window) keeps the current page in view.
  useEffect(() => {
    scrollRef.current?.scrollTo({ x: page.current * width, y: 0, animated: false });
  }, [width]);

  // A page removed from the end (leaving a room drops Chat) can't stay selected.
  useEffect(() => {
    if (count > 0 && page.current > count - 1) go(count - 1, false);
  }, [count]);

  useEffect(() => () => {
    if (settle.current) clearTimeout(settle.current);
  }, []);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      if (width > 0) select(Math.max(0, Math.min(count - 1, Math.round(x / width))));
    }, SETTLE_MS);
  };

  return (
    <ScrollView
      ref={scrollRef}
      style={style}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={onScroll}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      contentOffset={{ x: initialPage * width, y: 0 }}
    >
      {pages.map((child, i) => (
        <View
          key={React.isValidElement(child) && child.key != null ? child.key : i}
          style={[{ width, height: box.h || '100%' }, snapStart]}
        >
          {child}
        </View>
      ))}
    </ScrollView>
  );
});

// react-native-web understands scroll-snap styles; RN's types don't list them.
const snapStart = { scrollSnapAlign: 'start' } as unknown as ViewStyle;

export default Pager;
