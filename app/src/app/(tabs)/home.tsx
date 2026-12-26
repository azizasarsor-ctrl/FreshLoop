import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { activeItems, useStore } from '@/data/store';
import { computeStatus, needsAttention } from '@/domain/status';
import { t } from '@/i18n';
import { Button, Card, EmptyState, Row, Screen, SectionHeader, T } from '@/ui/components';
import { decorative } from '@/ui/a11y';
import { ItemRow } from '@/ui/ItemRow';
import { font, radius, space, useColors, type Palette } from '@/ui/theme';

function Stat({ value, label, color, bg }: { value: number; label: string; color: string; bg: string }) {
  return (
    <View accessible accessibilityLabel={t.a11yStat(value, label)} style={{ flex: 1, backgroundColor: bg, borderRadius: radius.md, padding: space.md, gap: 2 }}>
      <T v="display" style={{ color }}>{value}</T>
      <T v="caption" style={{ color }}>{label}</T>
    </View>
  );
}

function ScanHero({ c }: { c: Palette }) {
  return (
    <Pressable
      accessibilityRole="button"
      // WCAG 2.5.3 (label in name): the spoken name must contain all the visible text, subtitle included.
      accessibilityLabel={`${t.scanReceipt} ${t.scanReceiptHint}`}
      onPress={() => router.push('/scan')}
      style={({ pressed }) => ({
        backgroundColor: c.primary, borderRadius: radius.lg, padding: space.lg, flexDirection: 'row',
        alignItems: 'center', gap: space.lg, opacity: pressed ? 0.9 : 1,
      })}>
      <View {...decorative} style={{ width: 56, height: 56, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="receipt" size={30} color={c.onPrimary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="title" style={{ color: c.onPrimary }}>{t.scanReceipt}</T>
        <T v="label" style={{ color: c.onPrimary, fontWeight: '500' }}>{t.scanReceiptHint}</T>
      </View>
      <Ionicons {...decorative} name="chevron-back" size={22} color={c.onPrimary} />
    </Pressable>
  );
}

export default function Home() {
  const c = useColors();
  const { items, profile } = useStore();
  const active = activeItems(items);
  const attention = needsAttention(active);
  const expiring = active.filter((i) => computeStatus(i) === 'expiring').length;
  const check = active.filter((i) => computeStatus(i) === 'needs_check').length;
  const name = profile?.email.split('@')[0];

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <T v="caption" color="textMuted" style={{ letterSpacing: 1.5, alignSelf: 'flex-start' }}>{t.appName}</T>
        <T v="display" header>{`${t.hello}${name ? `, ${name}` : ''}`}</T>
      </View>

      {active.length === 0 ? (
        <>
          <ScanHero c={c} />
          <Card>
            <EmptyState icon="basket" title={t.emptyTitle} body={t.emptyBody}>
              <Button kind="ghost" icon="create-outline" label={t.addManual} onPress={() => router.push('/add')} />
            </EmptyState>
          </Card>
        </>
      ) : (
        <>
          <Row gap={space.sm}>
            <Stat value={check} label={t.statNeedsCheck} color={c.danger} bg={c.dangerSoft} />
            <Stat value={expiring} label={t.statExpiring} color={c.expiring} bg={c.expiringSoft} />
            <Stat value={active.length} label={t.statTotal} color={c.primary} bg={c.primarySoft} />
          </Row>

          <ScanHero c={c} />
          <Row gap={space.sm}>
            <Button style={{ flex: 1 }} kind="ghost" icon="create-outline" label={t.addManual} onPress={() => router.push('/add')} />
            <Button style={{ flex: 1 }} kind="secondary" icon="mic" label={t.askAgent} onPress={() => router.push('/agent')} />
          </Row>

          <View style={{ gap: space.md }}>
            <SectionHeader title={t.attentionTitle} action={t.seeAll} onAction={() => router.push('/inventory')} />
            {attention.length ? (
              attention.slice(0, 6).map((i) => <ItemRow key={i.id} item={i} />)
            ) : (
              <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons {...decorative} name="checkmark-circle" size={22} color={c.fresh} />
                <T style={{ ...font.body, flex: 1 }} color="textMuted">{t.attentionEmpty}</T>
              </Card>
            )}
          </View>
        </>
      )}
    </Screen>
  );
}
