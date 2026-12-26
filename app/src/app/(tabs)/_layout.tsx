import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';

import { useStore } from '@/data/store';
import { t } from '@/i18n';
import { SyncBanner } from '@/ui/SyncBanner';
import { useColors } from '@/ui/theme';

export default function TabsLayout() {
  const c = useColors();
  const { ready, profile } = useStore();
  if (ready && !profile) return <Redirect href="/login" />;

  return (
    <View style={{ flex: 1 }}>
    <SyncBanner />
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textFaint,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        tabBarLabelStyle: { fontWeight: '600' },
      }}>
      <Tabs.Screen
        name="home"
        options={{ title: t.tabHome, tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color as string} /> }}
      />
      <Tabs.Screen
        name="inventory"
        options={{ title: t.tabInventory, tabBarIcon: ({ color, size }) => <Ionicons name="file-tray-full" size={size} color={color as string} /> }}
      />
      <Tabs.Screen
        name="agent"
        options={{ title: t.tabAgent, tabBarIcon: ({ color, size }) => <Ionicons name="mic-circle" size={size + 2} color={color as string} /> }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: t.tabSettings, tabBarIcon: ({ color, size }) => <Ionicons name="settings-sharp" size={size} color={color as string} /> }}
      />
    </Tabs>
    </View>
  );
}
