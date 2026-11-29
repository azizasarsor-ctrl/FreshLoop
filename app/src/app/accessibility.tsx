import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, Pressable, View } from 'react-native';

import { ACCESSIBILITY } from '@/config/accessibility';
import { statement as st } from '@/i18n';
import { decorative } from '@/ui/a11y';
import { Card, Notice, Row, Screen, T } from '@/ui/components';
import { displayDate } from '@/ui/format';
import { space, TOUCH, useColors } from '@/ui/theme';

/**
 * Accessibility statement (הצהרת נגישות), following the Israeli Equal Rights for Persons with
 * Disabilities regulations for digital services (Israeli Standard 5568, based on WCAG, level AA).
 * Keep it honest: list what was done, what is known not to be accessible yet, and how to report a problem.
 * The text lives in src/i18n/statement.he.ts.
 */
function Bullets({ items }: { items: string[] }) {
  const c = useColors();
  return (
    <View style={{ gap: space.sm }}>
      {items.map((x) => (
        <Row key={x} gap={space.sm} style={{ alignItems: 'flex-start' }}>
          <View {...decorative} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.primary, marginTop: 8 }} />
          <T style={{ flex: 1 }}>{x}</T>
        </Row>
      ))}
    </View>
  );
}

function Contact({ icon, label, value, href }: { icon: 'mail' | 'call' | 'person'; label: string; value: string; href?: string }) {
  const c = useColors();
  const body = (
    <Row gap={space.md} style={{ minHeight: TOUCH }}>
      <Ionicons {...decorative} name={icon} size={20} color={c.primary} />
      <View style={{ flex: 1 }}>
        <T v="caption" color="textMuted">{label}</T>
        <T color={href ? 'primary' : 'text'}>{value}</T>
      </View>
    </Row>
  );
  if (!href) return body;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${label}: ${value}`} onPress={() => Linking.openURL(href)}>
      {body}
    </Pressable>
  );
}

export default function AccessibilityStatement() {
  const { coordinator, lastUpdated } = ACCESSIBILITY;
  const hasContact = Boolean(coordinator.name || coordinator.email || coordinator.phone);

  return (
    <Screen edges={['bottom']}>
      <T v="display" header>{st.title}</T>
      <T color="textMuted">{st.updated(displayDate(lastUpdated))}</T>

      <Card>
        <T v="heading" header>{st.commitmentTitle}</T>
        <T>{st.commitment}</T>
      </Card>

      <Card>
        <T v="heading" header>{st.doneTitle}</T>
        <Bullets items={st.done} />
      </Card>

      <Card>
        <T v="heading" header>{st.limitsTitle}</T>
        <T color="textMuted">{st.limitsIntro}</T>
        <Bullets items={st.limits} />
      </Card>

      <Card>
        <T v="heading" header>{st.contactTitle}</T>
        <T>{st.contactBody}</T>
        {hasContact ? (
          <View style={{ gap: space.xs }}>
            {coordinator.name ? <Contact icon="person" label={st.coordinator} value={coordinator.name} /> : null}
            {coordinator.email ? <Contact icon="mail" label={st.email} value={coordinator.email} href={`mailto:${coordinator.email}`} /> : null}
            {coordinator.phone ? <Contact icon="call" label={st.phone} value={coordinator.phone} href={`tel:${coordinator.phone}`} /> : null}
          </View>
        ) : (
          <Notice tone="warning" text={st.contactPending} />
        )}
      </Card>
    </Screen>
  );
}
