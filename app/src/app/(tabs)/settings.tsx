import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Switch, View } from 'react-native';

import { useStore } from '@/data/store';
import { LANGS, t } from '@/i18n';
import { Button, Card, Chip, Notice, Row, Screen, T, s } from '@/ui/components';
import { radius, space, useColors, type Palette } from '@/ui/theme';
import type { IconName } from '@/ui/components';
import { decorative } from '@/ui/a11y';

function SettingIcon({ name, c }: { name: IconName; c: Palette }) {
  return (
    <View {...decorative} style={{ width: 36, height: 36, borderRadius: radius.sm, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={20} color={c.primary} />
    </View>
  );
}

export default function Settings() {
  const c = useColors();
  const { settings, setSettings, profile, signOut } = useStore();

  return (
    <Screen>
      <T v="display" header>{t.tabSettings}</T>

      <Card>
        <Row gap={space.md}>
          <SettingIcon name="notifications" c={c} />
          <View style={{ flex: 1 }}>
            <T v="heading">{t.notifications}</T>
            <T v="caption" color="textMuted">{t.notificationsHint}</T>
          </View>
          {/* direction: ltr keeps the switch thumb on the expected side under RTL on web. */}
          <View style={{ direction: 'ltr' }}>
            <Switch
              accessibilityLabel={t.notifications}
              accessibilityHint={t.notificationsHint}
              value={settings.notifications}
              onValueChange={(v) => setSettings({ notifications: v })}
              trackColor={{ true: c.primary, false: c.border }}
              thumbColor="#fff"
            />
          </View>
        </Row>
      </Card>

      <Card>
        <Row gap={space.md}>
          <SettingIcon name="language" c={c} />
          <T v="heading">{t.language}</T>
        </Row>
        <Row style={s.wrap}>
          {LANGS.map((l) => (
            <Chip
              key={l.code}
              label={l.ready ? l.label : `${l.label} · ${t.soon}`}
              selected={settings.lang === l.code}
              onPress={l.ready ? () => setSettings({ lang: l.code }) : undefined}
            />
          ))}
        </Row>
      </Card>

      <Card onPress={() => router.push('/accessibility')}>
        <Row gap={space.md}>
          <SettingIcon name="accessibility" c={c} />
          <View style={{ flex: 1 }}>
            <T v="heading">{t.accessibility}</T>
            <T v="caption" color="textMuted">{t.accessibilityHint}</T>
          </View>
          <Ionicons {...decorative} name="chevron-back" size={18} color={c.textFaint} />
        </Row>
      </Card>

      <Card>
        <Row gap={space.md}>
          <SettingIcon name="person" c={c} />
          <View style={{ flex: 1 }}>
            <T v="heading">{t.account}</T>
            <T v="caption" color="textMuted">{profile?.email}</T>
          </View>
        </Row>
        <Notice text={t.localMode} />
        <Button kind="danger" icon="log-out-outline" label={t.logout} onPress={() => { signOut(); router.replace('/login'); }} />
      </Card>
    </Screen>
  );
}
