import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { addDays, toDay } from '@/domain/dates';
import type { DateType } from '@/domain/types';
import { t } from '@/i18n';
import { Chip, Field, Row, Segmented, s } from './components';
import { displayDate, parseDisplayDate } from './format';
import { space } from './theme';

const QUICK: { label: string; days: number }[] = [
  { label: t.plus3, days: 3 },
  { label: t.plusWeek, days: 7 },
  { label: t.plus2Weeks, days: 14 },
  { label: t.plusMonth, days: 30 },
];

/**
 * Expiry date input: quick chips for the common cases plus typed entry (dd/mm/yyyy).
 * Picking a chip still records a date the user chose, i.e. dateSource stays 'user'.
 */
export function DateField({
  value, onChange, dateType, onDateType, compact,
}: {
  value?: string;
  onChange: (iso: string | undefined) => void;
  dateType?: DateType;
  onDateType?: (d: DateType) => void;
  compact?: boolean;
}) {
  const [text, setText] = useState(displayDate(value));
  const [error, setError] = useState<string>();
  useEffect(() => setText(displayDate(value)), [value]);

  const commit = (raw: string) => {
    if (!raw.trim()) { setError(undefined); onChange(undefined); return; }
    const iso = parseDisplayDate(raw);
    setError(iso ? undefined : t.datePlaceholder);
    if (iso) onChange(iso);
  };

  return (
    <View style={{ gap: space.sm }}>
      <Field
        label={t.expiry}
        value={text}
        onChangeText={setText}
        onEndEditing={() => commit(text)}
        onBlur={() => commit(text)}
        placeholder={t.datePlaceholder}
        keyboardType="numbers-and-punctuation"
        error={error}
      />
      <Row style={s.wrap}>
        {QUICK.map((q) => {
          const iso = toDay(addDays(new Date(), q.days));
          return <Chip key={q.days} label={q.label} selected={value === iso} onPress={() => onChange(iso)} />;
        })}
        {!compact ? <Chip label={t.clearDate} selected={!value} onPress={() => onChange(undefined)} /> : null}
      </Row>
      {dateType && onDateType ? (
        <Segmented<DateType>
          value={dateType}
          onChange={onDateType}
          options={[{ key: 'use_by', label: t.useBy }, { key: 'best_before', label: t.bestBefore }]}
        />
      ) : null}
    </View>
  );
}
