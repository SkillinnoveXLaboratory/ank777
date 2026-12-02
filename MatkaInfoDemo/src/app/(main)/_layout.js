import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { Redirect, router, Stack } from 'expo-router';
import BottomBar from '../../components/BottomBar';
import { DrawerProvider } from '../../components/Drawer';
import Splash from '../../components/Splash';
import { useSession } from '../../lib/session';
import { onNotificationTap, registerPush } from '../../lib/push';
import { C } from '../../lib/theme';

export default function MainLayout() {
  const { ready, restoreError, retryStartup, token, refreshUnread, refreshConfig } = useSession();

  useEffect(() => {
    if (!ready || !token) return undefined;
    refreshUnread();
    registerPush(); // silently re-registers if permission was already granted
    const poll = setInterval(refreshUnread, 60_000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { refreshUnread(); refreshConfig(); } });
    const off = onNotificationTap((data) => router.push(data?.marketId ? `/market/${data.marketId}` : '/notifications'));
    return () => { clearInterval(poll); sub.remove(); off(); };
  }, [ready, token, refreshUnread, refreshConfig]);

  if (!ready || restoreError) return <Splash error={ready ? restoreError : ''} onRetry={retryStartup} />;
  if (!token) return <Redirect href="/login" />;
  return (
    <DrawerProvider>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={{ flex: 1 }}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'slide_from_right' }}>
            {['home', 'charts', 'stats', 'notifications', 'support'].map((n) => <Stack.Screen key={n} name={n} options={{ animation: 'fade' }} />)}
          </Stack>
        </View>
        <BottomBar />
      </View>
    </DrawerProvider>
  );
}
