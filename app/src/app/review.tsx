import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useStore } from '@/data/store';
import type { DateType } from '@/domain/types';
import { t } from '@/i18n';
import { Button, Card, EmptyState, Field, IconButton, Notice, Row, Screen, Segmented, Stepper, T } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { displayDate } from '@/ui/format';
import { announce } from '@/ui/a11y';
import { Steps } from '@/ui/Steps';
import { space, useColors } from '@/ui/theme';

interface Line {
  key: string;
  name: string;
  quantity: number;
  unit: 'unit' | 'kg';
  price: string;
  expiryDate?: string;
  dateType: DateType;
  lowConfidence: boolean;
  open: boolean;
}

let seq = 0;
const blank = (): Line => ({
  key: `new-${seq++}`, name: '', quantity: 1, unit: 'unit', price: '', dateType: 'use_by', lowConfidence: false, open: true,
});

/**
 * Review step. Everything is editable and nothing is saved until the user confirms.
 * Built for speed: one card per line, the date opens only when needed (target: 15 lines in under 2 minutes).
 */
export default function Review() {
  const c = useColors();
  const { draft, addItems, setDraft } = useStore();
  const [receiptId] = useState(() => `r-${Date.now().toString(36)}`);
  const [lines, setLines] = useState<Line[]>(() =>
    draft.map((d, i) => ({
      key: `d-${i}`, name: d.name, quantity: d.quantity, unit: d.unit ?? 'unit',
      price: d.price !== undefined ? String(d.price) : '', dateType: 'use_by',
      lowConfidence: d.confidence === 'low', open: false,
    })));

  const update = (key: string, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const valid = lines.filter((l) => l.name.trim());
  const missingDates = valid.filter((l) => !l.expiryDate).length;

  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    const saved = await addItems(valid.map((l) => ({
      name: l.name.trim(), quantity: l.quantity, unit: l.unit,
      price: l.price ? Number(l.price.replace(',', '.')) || undefined : undefined,
      expiryDate: l.expiryDate, dateType: l.dateType, dateSource: 'user', receiptId,
    })));
    setSaving(false);
    if (!saved) {
      // The review stays exactly as the user left it so nothing has to be typed again.
      setFailed(true);
      announce(t.saveFailed);
      return;
    }
    setDraft([]);
    announce(t.a11yAdded(valid.length));
    router.dismissTo('/home');
  };

  if (!lines.length) {
    return (
      <Screen edges={['bottom']}>
        <EmptyState icon="receipt-outline" title={t.noLinesFound}>
          <Button label={t.addLine} icon="add" onPress={() => setLines([blank()])} />
        </EmptyState>
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']} footer={
      <View style={{ gap: space.sm }}>
        {failed ? (
          <View accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Notice tone="danger" text={t.saveFailed} />
          </View>
        ) : null}
        {missingDates ? <T v="caption" color="textMuted" style={{ textAlign: 'center' }}>{t.missingDates(missingDates)}</T> : null}
        <Button size="lg" icon="checkmark-done" label={t.reviewSave(valid.length)} onPress={save} disabled={!valid.length || saving} loading={saving} />
      </View>
    }>
      <Steps current={2} />
      <T color="textMuted">{t.reviewHint}</T>

      {lines.map((l) => (
        <Card key={l.key} style={l.lowConfidence ? { borderColor: c.expiring, borderWidth: 1.5 } : undefined}>
          {l.lowConfidence ? <Notice tone="warning" text={t.lowConfidence} /> : null}
          <Row gap={space.sm} style={{ alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Field label={t.name} value={l.name} onChangeText={(v) => update(l.key, { name: v })} />
            </View>
            <IconButton icon="trash-outline" tone="danger" label={`${t.removeLine}: ${l.name || t.name}`} onPress={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />
          </Row>
          <Row gap={space.md} style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <View style={{ gap: space.xs }}>
              <T v="label" color="textMuted">{t.quantity}</T>
              <Stepper value={l.quantity} step={l.unit === 'kg' ? 0.1 : 1} onChange={(v) => update(l.key, { quantity: v })} />
            </View>
            <View style={{ width: 96 }}>
              <Field label={`${t.price} ₪`} value={l.price} onChangeText={(v) => update(l.key, { price: v })} keyboardType="decimal-pad" />
            </View>
            <View style={{ width: 120 }}>
              <Segmented value={l.unit} onChange={(u) => update(l.key, { unit: u })} options={[{ key: 'unit', label: t.unit_unit }, { key: 'kg', label: t.unit_kg }]} />
            </View>
          </Row>
          {l.open ? (
            <DateField
              compact value={l.expiryDate} onChange={(d) => update(l.key, { expiryDate: d })}
              dateType={l.dateType} onDateType={(d) => update(l.key, { dateType: d })}
            />
          ) : (
            <Pressable onPress={() => update(l.key, { open: true })} hitSlop={8}>
              <T v="label" color="primary">
                {l.expiryDate ? `${t.expiry}: ${displayDate(l.expiryDate)}` : `+ ${t.expiry}`}
              </T>
            </Pressable>
          )}
        </Card>
      ))}

      <Button kind="ghost" icon="add" label={t.addLine} onPress={() => setLines((ls) => [...ls, blank()])} />
    </Screen>
  );
}
