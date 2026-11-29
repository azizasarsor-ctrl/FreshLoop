import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { computeStatus } from '@/domain/status';
import type { Item } from '@/domain/types';
import { t } from '@/i18n';
import { decorative } from './a11y';
import { Row, StatusPill, T, Tag, statusTone } from './components';
import { formatQty, relativeDays } from './format';
import { radius, space, TOUCH, useColors } from './theme';

/** One inventory line: status stripe, name, quantity, and how many days are left. */
export function ItemRow({ item }: { item: Item }) {
  const c = useColors();
  const status = computeStatus(item);
  const tone = statusTone(status, c);
  const urgent = status === 'needs_check' || status === 'expiring';
  const estimated = item.expiryDate && item.dateSource === 'estimated' ? `, ${t.estimated}` : '';
  return (
    <Pressable
      accessibilityRole="button"
      // One spoken summary per row instead of five separate fragments.
      accessibilityLabel={t.a11yItem(item.name, formatQty(item.quantity, item.unit), relativeDays(item.expiryDate) + estimated, urgent ? t[`status_${status}`] : '')}
      accessibilityHint={t.a11yOpenItem}
      onPress={() => router.push(`/item/${item.id}`)}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TOUCH + 20,
        backgroundColor: c.surface, borderRadius: radius.md, borderWidth: 1, borderColor: c.border,
        paddingVertical: space.md, paddingStart: space.md, paddingEnd: space.sm, overflow: 'hidden',
        opacity: pressed ? 0.85 : 1,
      })}>
      <View {...decorative} style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: tone.fg }} />
      <View style={{ flex: 1, gap: 4 }}>
        <T v="heading" numberOfLines={1}>{item.name}</T>
        <Row gap={space.sm}>
          <T v="caption" color="textMuted">{formatQty(item.quantity, item.unit)}</T>
          <T v="caption" color="textFaint">·</T>
          <T v="caption" color={status === 'needs_check' ? 'danger' : status === 'expiring' ? 'expiring' : 'textMuted'}>
            {relativeDays(item.expiryDate)}
          </T>
          {item.expiryDate && item.dateSource === 'estimated' ? <Tag label={t.estimated} tone="expiring" /> : null}
        </Row>
      </View>
      {urgent ? <StatusPill status={status} /> : null}
      <Ionicons {...decorative} name="chevron-back" size={18} color={c.textFaint} />
    </Pressable>
  );
}
