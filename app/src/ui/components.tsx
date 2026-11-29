import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import type { ItemStatus } from '@/domain/types';
import { t } from '@/i18n';
import { decorative } from './a11y';
import { font, radius, space, TOUCH, useColors, type Palette } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/* ---------- Layout ---------- */

export function Screen({
  children, scroll = true, edges = ['top'], footer, contentStyle,
}: {
  children: ReactNode; scroll?: boolean; edges?: Edge[]; footer?: ReactNode; contentStyle?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const body = scroll ? (
    <ScrollView
      // Keyboard users on the web can focus and scroll the page even when it has no buttons (WCAG 2.1.1).
      tabIndex={Platform.OS === 'web' ? 0 : undefined}
      contentContainerStyle={[{ padding: space.lg, paddingBottom: space.xxl, gap: space.lg }, contentStyle]}
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1, padding: space.lg, gap: space.lg }, contentStyle]}>{children}</View>
  );
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: c.bg }}>
      {body}
      {footer ? (
        <View style={{ padding: space.lg, paddingTop: space.md, borderTopWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
          {footer}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const c = useColors();
  const base: ViewStyle = {
    backgroundColor: c.surface, borderRadius: radius.lg, padding: space.lg,
    borderWidth: 1, borderColor: c.border, gap: space.md,
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.85 }, style]}>
      {children}
    </Pressable>
  );
}

export function Row({ children, gap = space.sm, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

/* ---------- Text ---------- */

type Variant = keyof typeof font;
export function T({
  children, v = 'body', color, style, numberOfLines, header,
}: { children: ReactNode; v?: Variant; color?: keyof Palette; style?: StyleProp<TextStyle>; numberOfLines?: number; header?: boolean }) {
  const c = useColors();
  return (
    <Text
      numberOfLines={numberOfLines}
      // Screen titles are headers so screen reader users can jump between sections (WCAG 1.3.1 / 2.4.6).
      accessibilityRole={header ? 'header' : undefined}
      style={[font[v], { color: c[color ?? 'text'] }, style]}>
      {children}
    </Text>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const c = useColors();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <T v="title" header>{title}</T>
      {action ? (
        <Pressable accessibilityRole="link" onPress={onAction} hitSlop={12} style={{ minHeight: TOUCH, justifyContent: 'center' }}>
          <Text style={[font.label, { color: c.primary }]}>{action}</Text>
        </Pressable>
      ) : null}
    </Row>
  );
}

/* ---------- Controls ---------- */

type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Button({
  label, onPress, kind = 'primary', icon, disabled, loading, style, size = 'md',
}: {
  label: string; onPress?: () => void; kind?: ButtonKind; icon?: IconName; disabled?: boolean;
  loading?: boolean; style?: StyleProp<ViewStyle>; size?: 'md' | 'lg';
}) {
  const c = useColors();
  const bg = { primary: c.primary, secondary: c.primarySoft, ghost: 'transparent', danger: c.dangerSoft }[kind];
  const fg = { primary: c.onPrimary, secondary: c.primary, ghost: c.primary, danger: c.danger }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          minHeight: size === 'lg' ? 56 : TOUCH, paddingHorizontal: space.lg, borderRadius: radius.md,
          backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
          borderWidth: kind === 'ghost' ? 1 : 0, borderColor: c.border,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons {...decorative} name={icon} size={20} color={fg} /> : null}
      <Text style={[size === 'lg' ? font.heading : font.label, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, tone = 'muted' }: { icon: IconName; onPress: () => void; label: string; tone?: 'muted' | 'danger' }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}
      style={({ pressed }) => ({ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name={icon} size={22} color={tone === 'danger' ? c.danger : c.textMuted} />
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!selected, disabled: !onPress }} onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => ({
        minHeight: 36, paddingHorizontal: space.md, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: space.xs,
        backgroundColor: selected ? c.primary : c.surface, borderWidth: 1, borderColor: selected ? c.primary : c.border,
        opacity: pressed ? 0.8 : 1,
      })}>
      {icon ? <Ionicons {...decorative} name={icon} size={16} color={selected ? c.onPrimary : c.textMuted} /> : null}
      <Text style={[font.label, { color: selected ? c.onPrimary : c.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, error, hint, style, ...props }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: space.xs, flex: (style as ViewStyle | undefined)?.flex }}>
      <T v="label" color="textMuted">{label}</T>
      <TextInput
        placeholderTextColor={c.textFaint}
        // The visible label is also the accessible name; the error/hint is read as the hint (WCAG 1.3.1, 3.3.1).
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        aria-invalid={!!error}
        {...props}
        style={[
          font.body,
          {
            minHeight: TOUCH, borderWidth: 1, borderColor: error ? c.danger : c.inputBorder, borderRadius: radius.sm,
            paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: c.surface, color: c.text,
          },
          style,
        ]}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={[font.caption, { color: c.danger }]}>{error}</Text>
      ) : hint ? <T v="caption" color="textFaint">{hint}</T> : null}
    </View>
  );
}

export function Stepper({ value, onChange, step = 1, unit }: { value: number; onChange: (v: number) => void; step?: number; unit?: string }) {
  const c = useColors();
  const round = (v: number) => Math.max(0, Math.round(v * 1000) / 1000);
  const text = `${value}${unit ? ` ${unit}` : ''}`;
  const btn = (icon: IconName, delta: number, label: string) => (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={() => onChange(round(value + delta))}
      style={({ pressed }) => ({ width: TOUCH, height: TOUCH, borderRadius: radius.sm, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Ionicons {...decorative} name={icon} size={20} color={c.text} />
    </Pressable>
  );
  return (
    <Row gap={space.md}>
      {btn('remove', -step, t.a11yDecrease)}
      {/* The value is an "adjustable" element: screen reader users swipe up/down to change it. */}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t.quantity}
        accessibilityValue={{ min: 0, max: 9999, now: value, text }}
        aria-valuenow={value} aria-valuemin={0} aria-valuemax={9999} aria-valuetext={text}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onChange(round(value + (e.nativeEvent.actionName === 'increment' ? step : -step)))}>
        <T v="heading" style={{ minWidth: 64, textAlign: 'center' }}>{text}</T>
      </View>
      {btn('add', step, t.a11yIncrease)}
    </Row>
  );
}

export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const c = useColors();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surfaceAlt, borderRadius: radius.sm, padding: 3 }}>
      {options.map((o, i) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key} onPress={() => onChange(o.key)}
            accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }} aria-checked={on}
            accessibilityHint={`${i + 1} / ${options.length}`}
            style={{ flex: 1, minHeight: TOUCH - 6, borderRadius: radius.sm - 2, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.surface : 'transparent' }}>
            <Text style={[font.label, { color: on ? c.text : c.textMuted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Status ---------- */

export function statusTone(status: ItemStatus, c: Palette): { fg: string; bg: string; icon: IconName } {
  switch (status) {
    case 'needs_check': return { fg: c.danger, bg: c.dangerSoft, icon: 'alert-circle' };
    case 'expiring': return { fg: c.expiring, bg: c.expiringSoft, icon: 'time' };
    case 'fresh': return { fg: c.fresh, bg: c.freshSoft, icon: 'leaf' };
    case 'consumed': return { fg: c.fresh, bg: c.freshSoft, icon: 'checkmark-circle' };
    case 'discarded': return { fg: c.neutral, bg: c.neutralSoft, icon: 'trash' };
    default: return { fg: c.neutral, bg: c.neutralSoft, icon: 'help-circle' };
  }
}

export function StatusPill({ status }: { status: ItemStatus }) {
  const c = useColors();
  const tone = statusTone(status, c);
  return (
    <Row gap={4} style={{ backgroundColor: tone.bg, paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' }}>
      <Ionicons {...decorative} name={tone.icon} size={13} color={tone.fg} />
      <Text style={[font.caption, { color: tone.fg }]}>{t[`status_${status}`]}</Text>
    </Row>
  );
}

export function Tag({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'expiring' }) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: tone === 'expiring' ? c.expiringSoft : c.neutralSoft, paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.sm }}>
      <Text style={[font.caption, { color: tone === 'expiring' ? c.expiring : c.neutral }]}>{label}</Text>
    </View>
  );
}

export function Notice({ text, tone = 'info', icon }: { text: string; tone?: 'info' | 'warning' | 'danger'; icon?: IconName }) {
  const c = useColors();
  const map = {
    info: { bg: c.surfaceAlt, fg: c.textMuted, icon: 'information-circle' as IconName },
    warning: { bg: c.expiringSoft, fg: c.expiring, icon: 'warning' as IconName },
    danger: { bg: c.dangerSoft, fg: c.danger, icon: 'alert-circle' as IconName },
  }[tone];
  return (
    <Row gap={space.sm} style={{ backgroundColor: map.bg, padding: space.md, borderRadius: radius.md, alignItems: 'flex-start' }}>
      <Ionicons {...decorative} name={icon ?? map.icon} size={18} color={map.fg} style={{ marginTop: 1 }} />
      <Text style={[font.label, { color: map.fg, flex: 1, fontWeight: '500' }]}>{text}</Text>
    </Row>
  );
}

export function EmptyState({ icon, title, body, children }: { icon: IconName; title: string; body?: string; children?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
      <View {...decorative} style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={34} color={c.primary} />
      </View>
      <T v="heading" header style={{ textAlign: 'center' }}>{title}</T>
      {body ? <T color="textMuted" style={{ textAlign: 'center' }}>{body}</T> : null}
      {children}
    </View>
  );
}

export const s = StyleSheet.create({ flex1: { flex: 1 }, wrap: { flexWrap: 'wrap' } });
