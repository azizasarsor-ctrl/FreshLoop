import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { t } from '@/i18n';
import { Row, T } from './components';
import { space, useColors } from './theme';

/** Receipt flow progress: 1 photo -> 2 review -> 3 save. */
export function Steps({ current }: { current: 1 | 2 | 3 }) {
  const c = useColors();
  const steps = [t.scanStep1, t.scanStep2, t.scanStep3];
  return (
    // Read as one sentence, e.g. "step 2 of 3: review", instead of separate numbers and lines.
    <View accessible accessibilityRole="progressbar" accessibilityLabel={`${steps[current - 1]}, ${current} / ${steps.length}`}
      accessibilityValue={{ min: 1, max: steps.length, now: current }} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      {steps.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const on = n === current;
        return (
          <Row key={label} gap={space.xs} style={{ flex: 1 }}>
            <View style={{
              width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
              backgroundColor: done || on ? c.primary : c.surfaceAlt,
            }}>
              {done
                ? <Ionicons name="checkmark" size={14} color={c.onPrimary} />
                : <T v="caption" style={{ color: on ? c.onPrimary : c.textMuted }}>{n}</T>}
            </View>
            <T v="label" color={on ? 'text' : 'textMuted'}>{label}</T>
            {n < 3 ? <View style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: done ? c.primary : c.border }} /> : null}
          </Row>
        );
      })}
    </View>
  );
}
