import { Redirect, Stack } from 'expo-router';
import { useSession } from '../../lib/session';
import Splash from '../../components/Splash';

export default function AuthLayout() {
  const { ready, restoreError, retryStartup, token } = useSession();
  if (!ready || restoreError) return <Splash error={ready ? restoreError : ''} onRetry={retryStartup} />;
  if (token) return <Redirect href="/home" />;
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
