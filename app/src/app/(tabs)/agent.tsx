import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useStore } from '@/data/store';
import { t } from '@/i18n';
import { createSession } from '@/services/agent/session';
import { mockTranscribe, speak, stopSpeaking } from '@/services/agent/voice';
import { announce, decorative, useScreenReader } from '@/ui/a11y';
import { AgentAvatar, MessageBubble, MicButton, TypingDots, Waveform, type ChatMessage, type VoicePhase } from '@/ui/agent';
import { Chip, IconButton, Notice, Row, T } from '@/ui/components';
import { font, radius, space, TOUCH, useColors } from '@/ui/theme';

let seq = 0;
const id = () => `m${seq++}`;
const welcome = (): ChatMessage => ({ id: id(), role: 'agent', text: t.agentWelcome });
const QUICK = [t.quickCook, t.quickExpiring, t.quickInventory, t.quickSubstitute];

export default function Agent() {
  const c = useColors();
  const { items } = useStore();
  const session = useMemo(() => createSession(), []);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [welcome()]);
  const [exclude, setExclude] = useState<string[]>([]);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [draft, setDraft] = useState('');
  const [readAloud, setReadAloud] = useState(true);
  const [showNote, setShowNote] = useState(false);
  const list = useRef<FlatList<ChatMessage>>(null);
  const screenReader = useScreenReader();

  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => {
    const h = setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(h);
  }, [messages, phase]);

  const ask = useCallback(async (text: string, viaVoice = false) => {
    const q = text.trim();
    if (!q || phase === 'thinking') return;
    stopSpeaking();
    setDraft('');
    setMessages((m) => [...m, { id: id(), role: 'user', text: q, viaVoice }]);
    setPhase('thinking');
    const reply = await session.send(q, { items, exclude });
    if (reply.excludeAdd?.length) setExclude((e) => [...e, ...reply.excludeAdd!]);
    setMessages((m) => [...m, { id: id(), role: 'agent', text: reply.text, reply }]);
    // With VoiceOver/TalkBack on, the screen reader reads the reply (no second voice on top of it).
    if (screenReader) {
      announce(t.a11yAgentSays(reply.text));
      setPhase('idle');
    } else if (readAloud || viaVoice) {
      // Replies to spoken questions are read aloud; typed ones only when the toggle is on.
      setPhase('speaking');
      speak(reply.text, () => setPhase((p) => (p === 'speaking' ? 'idle' : p)));
    } else {
      setPhase('idle');
    }
  }, [phase, session, items, exclude, readAloud, screenReader]);

  const onMic = async () => {
    if (phase === 'speaking') { stopSpeaking(); setPhase('idle'); return; }
    if (phase === 'listening') {
      const text = await mockTranscribe();
      setPhase('idle');
      ask(text, true);
      return;
    }
    stopSpeaking();
    setPhase('listening');
  };

  const reset = () => { stopSpeaking(); setPhase('idle'); setExclude([]); setMessages([welcome()]); };
  const busy = phase === 'thinking';

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      {/* Header */}
      <View style={{ paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.sm, borderBottomWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
        <Row gap={space.md}>
          <AgentAvatar size={40} />
          <View style={{ flex: 1 }}>
            <T v="heading" header>{t.agentTitle}</T>
            <Pressable
              onPress={() => setShowNote((v) => !v)} hitSlop={8} style={{ alignSelf: 'flex-start' }}
              accessibilityRole="button" accessibilityLabel={t.mockMode} accessibilityState={{ expanded: showNote }}>
              <Row gap={4} style={{ backgroundColor: c.expiringSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 }}>
                <Ionicons {...decorative} name="flask" size={12} color={c.expiring} />
                <T v="caption" color="expiring">{t.mockMode}</T>
                <Ionicons {...decorative} name={showNote ? 'chevron-up' : 'information-circle-outline'} size={12} color={c.expiring} />
              </Row>
            </Pressable>
          </View>
          <IconButton
            icon={readAloud ? 'volume-high' : 'volume-mute'}
            label={readAloud ? t.readAloudOn : t.readAloudOff}
            onPress={() => { if (readAloud) stopSpeaking(); setReadAloud(!readAloud); }}
          />
          <IconButton icon="refresh" label={t.clearChat} onPress={reset} />
        </Row>
        {showNote ? <Notice tone="warning" text={t.mockModeNote} icon="flask" /> : null}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
        {/* Conversation */}
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => (
            <MessageBubble msg={item} onAsk={(q) => ask(q)} onOpenItem={(itemId) => router.push(`/item/${itemId}`)} />
          )}
          contentContainerStyle={{ padding: space.lg, gap: space.md }}
          ListFooterComponent={busy ? <TypingDots /> : undefined}
          keyboardShouldPersistTaps="handled"
        />

        {/* Voice panel */}
        {phase === 'listening' || phase === 'speaking' ? (
          <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: space.xs, paddingVertical: space.md, backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.border }}>
            <Waveform active color={phase === 'listening' ? c.danger : c.primary} />
            <T v="heading" color={phase === 'listening' ? 'danger' : 'primary'}>{phase === 'listening' ? t.listening : t.speaking}</T>
            <T v="caption" color="textMuted">{phase === 'listening' ? t.listeningHint : t.stop}</T>
          </View>
        ) : null}

        {/* Quick actions */}
        {phase === 'idle' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.sm }} keyboardShouldPersistTaps="handled">
            {QUICK.map((q) => <Chip key={q} label={q} onPress={() => ask(q)} />)}
          </ScrollView>
        ) : null}

        {/* Composer */}
        <Row gap={space.sm} style={{ paddingHorizontal: space.lg, paddingVertical: space.sm, backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.border }}>
          <Row style={{ flex: 1, backgroundColor: c.bg, borderRadius: radius.pill, borderWidth: 1, borderColor: c.inputBorder, paddingStart: space.lg, paddingEnd: 4, minHeight: TOUCH + 4 }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={t.typeMessage}
              accessibilityLabel={t.typeMessage}
              placeholderTextColor={c.textFaint}
              onSubmitEditing={() => ask(draft)}
              returnKeyType="send"
              editable={phase !== 'listening'}
              style={[font.body, { flex: 1, color: c.text, minHeight: TOUCH }]}
            />
            {draft.trim() ? (
              <Pressable
                accessibilityRole="button" accessibilityLabel={t.send} onPress={() => ask(draft)} disabled={busy}
                style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
                <Ionicons {...decorative} name="arrow-up" size={20} color={c.onPrimary} />
              </Pressable>
            ) : null}
          </Row>
          <MicButton phase={phase} onPress={onMic} />
        </Row>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
