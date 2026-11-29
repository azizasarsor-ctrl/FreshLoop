import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** Decorative elements (icons next to text, color stripes) are hidden from screen readers. */
export const decorative = {
  accessible: false,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  'aria-hidden': true,
} as const;

/** True when the user asked the OS to reduce motion. Animations then stay still (WCAG 2.3.3 / 2.2.2). */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduce(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduce;
}

/** True while VoiceOver / TalkBack is running. */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isScreenReaderEnabled().then((v) => alive && setOn(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => { alive = false; sub.remove(); };
  }, []);
  return on;
}

/** Reads a status change aloud for screen reader users (e.g. "item added", a new agent reply). */
export function announce(text: string) {
  if (Platform.OS === 'web') return;
  AccessibilityInfo.announceForAccessibility(text);
}
