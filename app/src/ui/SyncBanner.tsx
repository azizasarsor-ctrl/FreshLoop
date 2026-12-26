import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '@/data/store';
import { t } from '@/i18n';
import { announce } from '@/ui/a11y';
import { Button, Notice } from '@/ui/components';
import { space } from '@/ui/theme';

/** Shown when the server refused or could not be reached for a change; the change was already rolled back. */
export function SyncBanner() {
  const { syncError, clearSyncError } = useStore();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (syncError) announce(t.syncFailed);
  }, [syncError]);

  if (!syncError) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={{ paddingTop: insets.top + space.sm, paddingHorizontal: space.md, paddingBottom: space.sm, gap: space.sm }}>
      <Notice tone="danger" text={t.syncFailed} />
      <Button kind="ghost" label={t.dismiss} onPress={clearSyncError} />
    </View>
  );
}
