import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { planReminders } from '@/domain/notifications';
import type { Item } from '@/domain/types';
import { t } from '@/i18n';

const TAG = 'freshloop-expiry';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    }),
  });
}

export async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Rebuilds every scheduled expiry reminder from the current inventory (spec section 7). */
export async function syncReminders(items: Item[], enabled: boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.tag === TAG)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if (!enabled || !(await ensurePermission())) return;

  for (const item of items) {
    for (const r of planReminders(item)) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: r.kind === 'warning' ? t.notifWarnTitle : t.notifDayTitle,
          body: r.kind === 'warning' ? t.notifWarnBody(item.name) : t.notifDayBody(item.name),
          data: { tag: TAG, itemId: item.id, url: `/item/${item.id}` },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.fireAt },
      });
    }
  }
}
