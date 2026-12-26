import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';

import { useStore } from '@/data/store';
import { t } from '@/i18n';
import { announce, decorative } from '@/ui/a11y';
import { Button, Card, Field, Notice, Screen, Segmented, T } from '@/ui/components';
import { radius, space, useColors } from '@/ui/theme';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Login() {
  const c = useColors();
  const { authenticate } = useStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string>();

  const emailErr = tried && !EMAIL_RE.test(email.trim()) ? t.invalidEmail : undefined;
  const passErr = tried && password.length < 6 ? t.shortPassword : undefined;

  const submit = async () => {
    if (busy) return;
    setTried(true);
    setAuthError(undefined);
    if (!EMAIL_RE.test(email.trim()) || password.length < 6) return;
    setBusy(true);
    const result = await authenticate(mode, email, password);
    setBusy(false);
    if (!result.ok) {
      const message = {
        invalid_credentials: t.authInvalid,
        email_taken: t.authEmailTaken,
        weak_password: t.authWeakPassword,
        network: t.authNetwork,
        unknown: t.authUnknown,
      }[result.error];
      setAuthError(message);
      announce(message);
      return;
    }
    router.replace('/home');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={['top', 'bottom']} contentStyle={{ flexGrow: 1, justifyContent: 'center', maxWidth: 480, width: '100%', alignSelf: 'center' }}>
        <View style={{ alignItems: 'center', gap: space.md, marginBottom: space.lg }}>
          <View style={{ width: 84, height: 84, borderRadius: radius.lg + 8, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons {...decorative} name="leaf" size={44} color={c.onPrimary} />
          </View>
          <T v="display" header style={{ letterSpacing: 1 }}>{t.appName}</T>
          <T color="textMuted" style={{ textAlign: 'center' }}>{t.tagline}</T>
        </View>

        <Card style={{ gap: space.lg }}>
          <Segmented
            value={mode}
            onChange={(m) => { setMode(m); setTried(false); }}
            options={[{ key: 'login', label: t.login }, { key: 'register', label: t.register }]}
          />
          <Field
            label={t.email} value={email} onChangeText={setEmail} error={emailErr}
            keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress"
            placeholder="name@example.com"
          />
          <Field
            label={t.password} value={password} onChangeText={setPassword} error={passErr}
            secureTextEntry autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            onSubmitEditing={submit}
          />
          {authError ? (
            <View accessibilityLiveRegion="polite" accessibilityRole="alert">
              <Notice tone="danger" text={authError} />
            </View>
          ) : null}
          <Button size="lg" label={mode === 'login' ? t.loginCta : t.registerCta} onPress={submit} loading={busy} disabled={busy} />
        </Card>

        <Pressable onPress={() => { setMode(mode === 'login' ? 'register' : 'login'); setTried(false); }} style={{ alignSelf: 'center', padding: space.md }}>
          <T v="label" color="primary">{mode === 'login' ? t.toRegister : t.toLogin}</T>
        </Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}
