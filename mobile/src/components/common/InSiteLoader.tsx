import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';

interface InSiteLoaderProps {
  /** White outer ring and label, for dark or green surfaces. */
  white?: boolean;
  size?: 'sm' | 'md' | 'lg';
  /** Visible text under the rings. */
  label?: string;
  /** What a screen reader says when there is no visible label (default "Loading"). */
  accessibilityLabel?: string;
  /** No padding: for a spot that already lays the loader out (a sheet row, a picker). */
  inline?: boolean;
}

/** Sizes as the web loader's (`web/src/components/Loader.tsx`): box, outer border, inner inset and border. */
const SIZES = {
  sm: { box: 24, outer: 3, inset: 6, inner: 2 },
  md: { box: 36, outer: 3, inset: 8, inner: 3 },
  lg: { box: 48, outer: 4, inset: 11, inner: 3 },
} as const;

const GREEN = '#00715D';
const AMBER = '#FFBF00';
/** Turn times as the web's `ubec-spinner-*` (`web/src/index.css`); Reduce Motion slows them right down. */
const DURATION = { outer: 1100, inner: 800 };
const SLOW_DURATION = { outer: 6000, inner: 5000 };

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduce(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

function useTurn(duration: number): Animated.Value {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    value.setValue(0);
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [value, duration]);
  return value;
}

/**
 * The loading spinner, as on the web: two open (three-quarter) rings turning in opposite directions,
 * the outer UBEC green (white with `white`) and the inner UBEC amber.
 */
export const InSiteLoader: React.FC<InSiteLoaderProps> = ({ white = false, size = 'md', label, accessibilityLabel, inline = false }) => {
  const reduce = useReduceMotion();
  const outer = useTurn(reduce ? SLOW_DURATION.outer : DURATION.outer);
  const inner = useTurn(reduce ? SLOW_DURATION.inner : DURATION.inner);
  const s = SIZES[size];
  const outerColor = white ? '#FFFFFF' : GREEN;
  const innerBox = s.box - 2 * s.inset;

  return (
    <View
      style={[styles.container, inline && styles.inline]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? accessibilityLabel ?? 'Loading'}
      accessibilityState={{ busy: true }}
    >
      <View style={{ width: s.box, height: s.box }}>
        <Animated.View
          style={[
            styles.ring,
            {
              width: s.box,
              height: s.box,
              borderRadius: s.box / 2,
              borderWidth: s.outer,
              borderColor: outerColor,
              borderRightColor: 'transparent',
              transform: [{ rotate: outer.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.ring,
            {
              top: s.inset,
              left: s.inset,
              width: innerBox,
              height: innerBox,
              borderRadius: innerBox / 2,
              borderWidth: s.inner,
              borderColor: AMBER,
              borderLeftColor: 'transparent',
              transform: [{ rotate: inner.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] }) }],
            },
          ]}
        />
      </View>
      {label ? <Text style={[styles.label, white && styles.labelWhite]}>{label}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
  },
  inline: {
    paddingVertical: 0,
  },
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  labelWhite: {
    color: '#E2E8F0',
  },
});
