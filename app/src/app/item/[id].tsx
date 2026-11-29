import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useStore } from '@/data/store';
import { computeStatus } from '@/domain/status';
import { t } from '@/i18n';
import { Button, Card, Chip, EmptyState, Notice, Row, Screen, StatusPill, Stepper, T, Tag } from '@/ui/components';
import { decorative } from '@/ui/a11y';
import { DateField } from '@/ui/DateField';
import { displayDate, formatQty, relativeDays } from '@/ui/format';
import { space, useColors } from '@/ui/theme';

const REASONS = ['reason_spoiled', 'reason_expired', 'reason_forgot', 'reason_too_much', 'reason_taste'] as const;

export default function ItemDetail() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, updateItem, removeItem } = useStore();
  const item = items.find((i) => i.id === id);
  const [discarding, setDiscarding] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]>();

  if (!item) return <Screen><EmptyState icon="help-circle" title={t.inventoryEmpty} /></Screen>;

  const status = computeStatus(item);
  const finish = (how: 'consumed' | 'discarded', why?: string) => { removeItem(item.id, how, why); router.back(); };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: item.name }} />

      <View style={{ gap: space.sm }}>
        <StatusPill status={status} />
        <T v="display" header>{item.name}</T>
        <Row gap={space.sm}>
          <Ionicons {...decorative} name="calendar-outline" size={16} color={c.textMuted} />
          <T color="textMuted">
            {item.expiryDate ? `${displayDate(item.expiryDate)} · ${relativeDays(item.expiryDate)}` : t.noDate}
          </T>
          {item.expiryDate && item.dateSource === 'estimated' ? <Tag label={t.estimated} tone="expiring" /> : null}
        </Row>
      </View>

      {status === 'needs_check' ? <Notice tone="danger" text={t.checkPrompt} /> : null}
      {status === 'expiring' ? <Notice tone="warning" text={t.checkPrompt} /> : null}
      {item.dateSource === 'estimated' ? <Notice tone="warning" text={t.estimatedNote} /> : null}

      <Card>
        <T v="heading">{t.quantity}</T>
        <Stepper
          value={item.quantity} unit={item.unit === 'kg' ? t.unit_kg : t.unit_unit}
          step={item.unit === 'kg' ? 0.1 : 1} onChange={(q) => updateItem(item.id, { quantity: q })}
        />
        {item.quantity === 0 ? <Notice tone="info" icon="help-circle" text={t.finished} /> : null}
      </Card>

      <Card>
        <DateField
          value={item.expiryDate}
          onChange={(d) => updateItem(item.id, { expiryDate: d, dateSource: 'user' })}
          dateType={item.dateType}
          onDateType={(d) => updateItem(item.id, { dateType: d })}
        />
        <Notice text={item.dateType === 'use_by' ? t.useByNote : t.bestBeforeNote} />
      </Card>

      <Card>
        <T v="heading">{t.finished}</T>
        {discarding ? (
          <>
            <T v="label" color="textMuted">{t.reasonTitle}</T>
            <View accessibilityRole="radiogroup" accessibilityLabel={t.reasonTitle} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {REASONS.map((r) => <Chip key={r} label={t[r]} selected={reason === r} onPress={() => setReason(reason === r ? undefined : r)} />)}
            </View>
            <Row>
              <Button style={{ flex: 1 }} kind="danger" icon="trash" label={t.confirm} onPress={() => finish('discarded', reason ? t[reason] : undefined)} />
              <Button style={{ flex: 1 }} kind="ghost" label={t.cancel} onPress={() => { setDiscarding(false); setReason(undefined); }} />
            </Row>
          </>
        ) : (
          <Row>
            <Button style={{ flex: 1 }} icon="checkmark-circle" label={t.consumed} onPress={() => finish('consumed')} />
            <Button style={{ flex: 1 }} kind="danger" icon="trash-outline" label={t.discarded} onPress={() => setDiscarding(true)} />
          </Row>
        )}
      </Card>

      <T v="caption" color="textFaint" style={{ textAlign: 'center' }}>
        {`${t.addedOn(displayDate(item.addedAt))} · ${formatQty(item.quantity, item.unit)}${item.price ? ` · ₪${item.price}` : ''}`}
      </T>
    </Screen>
  );
}
