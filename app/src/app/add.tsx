import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useStore } from '@/data/store';
import type { DateType } from '@/domain/types';
import { t } from '@/i18n';
import { Button, Card, Field, Notice, Row, Screen, Segmented, Stepper, T } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { space } from '@/ui/theme';

export default function Add() {
  const { addItems } = useStore();
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState<'unit' | 'kg'>('unit');
  const [expiryDate, setExpiry] = useState<string>();
  const [dateType, setDateType] = useState<DateType>('use_by');
  const [price, setPrice] = useState('');
  const [tried, setTried] = useState(false);

  const save = () => {
    setTried(true);
    if (!name.trim()) return;
    addItems([{
      name: name.trim(), quantity, unit, expiryDate, dateType, dateSource: 'user',
      price: price ? Number(price.replace(',', '.')) || undefined : undefined,
    }]);
    router.back();
  };

  return (
    <Screen edges={['bottom']} footer={<Button size="lg" icon="add-circle" label={t.addCta} onPress={save} />}>
      <Card>
        <Field
          label={t.name} value={name} onChangeText={setName} autoFocus
          error={tried && !name.trim() ? t.required : undefined} placeholder="חלב, ביצים, עגבניות..."
        />
        <Row gap={space.lg} style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <View style={{ gap: space.xs }}>
            <T v="label" color="textMuted">{t.quantity}</T>
            <Stepper value={quantity} step={unit === 'kg' ? 0.1 : 1} onChange={setQuantity} />
          </View>
          <View style={{ width: 120 }}>
            <Segmented value={unit} onChange={setUnit} options={[{ key: 'unit', label: t.unit_unit }, { key: 'kg', label: t.unit_kg }]} />
          </View>
        </Row>
      </Card>
      <Card>
        <DateField value={expiryDate} onChange={setExpiry} dateType={dateType} onDateType={setDateType} />
        <Notice text={dateType === 'use_by' ? t.useByNote : t.bestBeforeNote} />
      </Card>
      <Card>
        <Field label={`${t.price} ₪`} value={price} onChangeText={setPrice} keyboardType="decimal-pad" hint="לא חובה" />
      </Card>
    </Screen>
  );
}
