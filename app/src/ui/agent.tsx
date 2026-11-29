import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';

import type { AgentReply } from '@/domain/mockAgent';
import type { RecipeMatch } from '@/domain/recipes';
import { t } from '@/i18n';
import { decorative, useReduceMotion } from './a11y';
import { Chip, Row, T, s } from './components';
import { relativeDays } from './format';
import { font, radius, space, useColors } from './theme';

const native = Platform.OS !== 'web';

export type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  reply?: AgentReply;
  viaVoice?: boolean;
}

/* ---------- Avatar ---------- */

export function AgentAvatar({ size = 32 }: { size?: number }) {
  const c = useColors();
  return (
    <View {...decorative} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="leaf" size={size * 0.55} color={c.onPrimary} />
    </View>
  );
}

/* ---------- Recipe card ---------- */

export function RecipeCard({ match }: { match: RecipeMatch }) {
  const c = useColors();
  const label = t.a11yRecipe(match.recipe.title, match.recipe.minutes, match.have.map((h) => h.ingredient).join(', '), match.missing.join(', '))
    + (match.urgent.length ? ` ${t.recipeUrgent(match.urgent.map((i) => i.name).join(', '))}` : '');
  return (
    <View accessible accessibilityLabel={label} style={{ backgroundColor: c.bg, borderRadius: radius.md, padding: space.md, gap: space.sm, borderWidth: 1, borderColor: c.border }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="heading">{match.recipe.title}</T>
        <Row gap={4}>
          <Ionicons name="time-outline" size={14} color={c.textMuted} />
          <T v="caption" color="textMuted">{t.recipeMinutes(match.recipe.minutes)}</T>
        </Row>
      </Row>
      {match.urgent.length ? (
        <Row gap={4} style={{ backgroundColor: c.expiringSoft, borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: 4, alignSelf: 'flex-start' }}>
          <Ionicons name="time" size={13} color={c.expiring} />
          <T v="caption" color="expiring">{t.recipeUrgent(match.urgent.map((i) => i.name).join(', '))}</T>
        </Row>
      ) : null}
      <Row style={[s.wrap, { gap: 6 }]}>
        {match.have.map((h) => (
          <Row key={h.ingredient} gap={3} style={{ backgroundColor: c.freshSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Ionicons name="checkmark" size={12} color={c.fresh} />
            <T v="caption" color="fresh">{h.ingredient}</T>
          </Row>
        ))}
        {match.missing.map((m) => (
          <Row key={m} gap={3} style={{ backgroundColor: c.neutralSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Ionicons name="add" size={12} color={c.neutral} />
            <T v="caption" color="neutral">{`${t.recipeMissing}: ${m}`}</T>
          </Row>
        ))}
      </Row>
    </View>
  );
}

/* ---------- Message bubble ---------- */

export function MessageBubble({ msg, onAsk, onOpenItem }: { msg: ChatMessage; onAsk: (text: string) => void; onOpenItem: (id: string) => void }) {
  const c = useColors();
  if (msg.role === 'user') {
    return (
      <View style={{ alignSelf: 'flex-start', maxWidth: '82%', gap: 2 }}>
        <View style={{ backgroundColor: c.primary, borderRadius: radius.lg, borderTopStartRadius: 6, paddingHorizontal: space.md, paddingVertical: space.sm }}>
          <Text style={[font.body, { color: c.onPrimary }]}>{msg.text}</Text>
        </View>
        {msg.viaVoice ? (
          <Row gap={3} style={{ paddingHorizontal: 4 }}>
            <Ionicons name="mic" size={11} color={c.textFaint} />
            <T v="caption" color="textFaint">{t.mockMode}</T>
          </Row>
        ) : null}
      </View>
    );
  }
  const r = msg.reply;
  return (
    <Row gap={space.sm} style={{ alignItems: 'flex-start', alignSelf: 'flex-end', maxWidth: '92%' }}>
      <AgentAvatar size={28} />
      <View style={{ flexShrink: 1, gap: space.sm, backgroundColor: c.surface, borderRadius: radius.lg, borderTopEndRadius: 6, padding: space.md, borderWidth: 1, borderColor: c.border }}>
        <T>{msg.text}</T>
        {r?.items?.length && !r.text.includes('•') ? (
          <View style={{ gap: 4 }}>
            {r.items.slice(0, 8).map((i) => (
              <Pressable key={i.id} onPress={() => onOpenItem(i.id)}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T v="label">{`• ${i.name}`}</T>
                  <T v="caption" color={i.status === 'needs_check' ? 'danger' : i.status === 'expiring' ? 'expiring' : 'textMuted'}>{relativeDays(i.expiryDate)}</T>
                </Row>
              </Pressable>
            ))}
          </View>
        ) : null}
        {r?.recipes?.map((m) => <RecipeCard key={m.recipe.id} match={m} />)}
        {r?.actions?.length ? (
          <Row style={s.wrap}>
            {r.actions.map((a) => (
              <Chip
                key={a.label}
                label={a.label}
                icon={a.kind === 'open_item' ? 'open-outline' : 'chatbubble-ellipses-outline'}
                onPress={() => (a.kind === 'open_item' ? onOpenItem(a.itemId) : onAsk(a.text))}
              />
            ))}
          </Row>
        ) : null}
      </View>
    </Row>
  );
}

/* ---------- Typing indicator ---------- */

export function TypingDots() {
  const c = useColors();
  const reduce = useReduceMotion();
  const v = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    if (reduce) { v.forEach((val) => val.setValue(0.7)); return; }
    const loops = v.map((val, i) =>
      Animated.loop(Animated.sequence([
        Animated.delay(i * 150),
        Animated.timing(val, { toValue: 1, duration: 300, useNativeDriver: native }),
        Animated.timing(val, { toValue: 0.3, duration: 300, useNativeDriver: native }),
        Animated.delay(300 - i * 150),
      ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [v, reduce]);
  return (
    <Row gap={space.sm} style={{ alignSelf: 'flex-end' }}>
      <View accessible accessibilityLabel={t.a11yThinking} accessibilityLiveRegion="polite" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
      <AgentAvatar size={28} />
      <Row gap={5} style={{ backgroundColor: c.surface, borderRadius: radius.lg, paddingHorizontal: space.lg, paddingVertical: space.md, borderWidth: 1, borderColor: c.border }}>
        {v.map((val, i) => <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.textMuted, opacity: val }} />)}
      </Row>
    </Row>
  );
}

/* ---------- Voice ---------- */

/** Animated level bars shown while listening or speaking. */
export function Waveform({ active, color }: { active: boolean; color: string }) {
  const reduce = useReduceMotion();
  const bars = useRef([0, 1, 2, 3, 4, 5, 6].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    if (!active || reduce) { bars.forEach((b, i) => b.setValue(reduce && active ? 0.35 + (i % 3) * 0.2 : 0.3)); return; }
    const loops = bars.map((b, i) =>
      Animated.loop(Animated.sequence([
        Animated.timing(b, { toValue: 0.4 + ((i * 37) % 60) / 100, duration: 220 + i * 40, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
        Animated.timing(b, { toValue: 0.25, duration: 240 + i * 30, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
      ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [active, bars, reduce]);
  return (
    <Row gap={4} style={{ height: 36 }}>
      {/* Purely visual: the state is also written in words next to it. */}
      {bars.map((b, i) => (
        <Animated.View {...decorative} key={i} style={{ width: 5, height: 36, borderRadius: 3, backgroundColor: color, transform: [{ scaleY: b }] }} />
      ))}
    </Row>
  );
}

/** The main mic button. Pulses while listening; turns into a stop button while speaking. */
export function MicButton({ phase, onPress, size = 52 }: { phase: VoicePhase; onPress: () => void; size?: number }) {
  const c = useColors();
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (phase !== 'listening' || reduce) { pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1200, easing: Easing.out(Easing.quad), useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [phase, pulse, reduce]);

  const listening = phase === 'listening';
  const speaking = phase === 'speaking';
  const busy = phase === 'thinking';
  const bg = listening ? c.danger : c.primary;
  const icon = listening ? 'stop' : speaking ? 'volume-mute' : 'mic';

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {listening && !reduce ? (
        <Animated.View
          {...decorative}
          pointerEvents="none"
          style={{
            position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: c.danger,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.8] }) }],
          }}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={listening ? t.micStop : speaking ? t.stop : t.micStart}
        accessibilityState={{ busy, disabled: busy }}
        onPress={onPress}
        disabled={busy}
        style={({ pressed }) => ({
          width: size, height: size, borderRadius: size / 2, backgroundColor: bg,
          alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.5 : pressed ? 0.85 : 1,
        })}>
        <Ionicons {...decorative} name={icon} size={size * 0.46} color={c.onPrimary} />
      </Pressable>
    </View>
  );
}
