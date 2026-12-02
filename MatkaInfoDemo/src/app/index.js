import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import Splash from '../components/Splash';
import { useSession } from '../lib/session';

export default function Index() {
  const { ready, restoreError, retryStartup, token, config, configError, refreshConfig } = useSession();
  const [minTimePassed, setMinTimePassed] = useState(false);
  useEffect(() => { const t = setTimeout(() => setMinTimePassed(true), 1200); return () => clearTimeout(t); }, []);

  const error = restoreError || (!config ? configError : '');
  if (!ready || !minTimePassed || error) {
    return <Splash name={config?.appName} tagline={config?.tagline} error={ready && minTimePassed ? error : ''} onRetry={restoreError ? retryStartup : refreshConfig} />;
  }
  return <Redirect href={token ? '/home' : '/login'} />;
}
