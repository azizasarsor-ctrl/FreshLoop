import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';
import { I18nManager, Platform, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { StoreProvider } from '@/data/store';
import { t } from '@/i18n';
import { useColors } from '@/ui/theme';

// Hebrew is the default language, so the layout is right-to-left.
// On native, a change of direction takes effect after the app restarts.
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

export default function RootLayout() {
  const scheme = useColorScheme();
  const c = useColors();

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.dir = 'rtl';
      document.documentElement.lang = 'he';
      document.title = t.appName;
    }
  }, []);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, background: c.bg, card: c.surface, primary: c.primary, text: c.text, border: c.border } };

  return (
    <SafeAreaProvider>
      <StoreProvider>
        <ThemeProvider value={theme}>
          <Stack screenOptions={{ headerShadowVisible: false, headerTitleAlign: 'center', headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="scan" options={{ title: t.scanTitle, presentation: 'modal' }} />
            <Stack.Screen name="review" options={{ title: t.reviewTitle }} />
            <Stack.Screen name="add" options={{ title: t.addTitle, presentation: 'modal' }} />
            <Stack.Screen name="item/[id]" options={{ title: '' }} />
            <Stack.Screen name="accessibility" options={{ title: t.a11yStatementTitle }} />
          </Stack>
        </ThemeProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
