import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { activeItems, useStore } from '@/data/store';
import { computeStatus } from '@/domain/status';
import type { ActiveStatus } from '@/domain/types';
import { t } from '@/i18n';
import { Chip, EmptyState, Row, T } from '@/ui/components';
import { decorative } from '@/ui/a11y';
import { ItemRow } from '@/ui/ItemRow';
import { font, radius, space, TOUCH, useColors } from '@/ui/theme';

type Filter = 'all' | ActiveStatus;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: t.filterAll },
  { key: 'needs_check', label: t.status_needs_check },
  { key: 'expiring', label: t.status_expiring },
  { key: 'fresh', label: t.status_fresh },
  { key: 'no_date', label: t.status_no_date },
];

export default function Inventory() {
  const c = useColors();
  const { items } = useStore();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const list = useMemo(() => {
    const term = q.trim();
    return activeItems(items)
      .filter((i) => filter === 'all' || computeStatus(i) === filter)
      .filter((i) => !term || i.name.includes(term))
      // Soonest expiry first; items without a date go last.
      .sort((a, b) => (a.expiryDate ?? '9999').localeCompare(b.expiryDate ?? '9999'));
  }, [items, q, filter]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ padding: space.lg, paddingBottom: space.sm, gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="display" header>{t.tabInventory}</T>
          <Pressable
            accessibilityRole="button" accessibilityLabel={t.addManual} onPress={() => router.push('/add')}
            style={{ width: TOUCH, height: TOUCH, borderRadius: radius.pill, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons {...decorative} name="add" size={26} color={c.onPrimary} />
          </Pressable>
        </Row>
        <Row style={{ backgroundColor: c.surface, borderRadius: radius.md, borderWidth: 1, borderColor: c.inputBorder, paddingHorizontal: space.md }}>
          <Ionicons {...decorative} name="search" size={18} color={c.textFaint} />
          <TextInput
            value={q} onChangeText={setQ} placeholder={t.search} accessibilityLabel={t.search} accessibilityRole="search" placeholderTextColor={c.textFaint}
            style={[font.body, { flex: 1, minHeight: TOUCH, color: c.text }]}
          />
        </Row>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={list}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => <ItemRow item={item} />}
        contentContainerStyle={{ padding: space.lg, paddingTop: space.sm, gap: space.sm }}
        ListEmptyComponent={<EmptyState icon="search" title={t.inventoryEmpty} />}
      />
    </SafeAreaView>
  );
}
