import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useStore } from '@/data/store';
import { useColors } from '@/ui/theme';

/** Entry gate: signed-in users go to the dashboard, everyone else to login. */
export default function Index() {
  const { ready, profile } = useStore();
  const c = useColors();
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }
  return <Redirect href={profile ? '/home' : '/login'} />;
}
