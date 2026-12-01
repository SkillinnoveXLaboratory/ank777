import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, router } from 'expo-router';
import AuthShell from '../../components/AuthShell';
import { Btn, ErrorText, PasswordField } from '../../components/ui';
import { api } from '../../lib/api';
import { flow } from '../../lib/flow';
import { useSession } from '../../lib/session';

export default function Reset() {
  const { notify } = useSession();
  const { otpToken } = flow.get();
  const [p, setP] = useState('');
  const [c, setC] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!otpToken) return <Redirect href="/forgot" />;
  const submit = async () => {
    if (p.length < 8) return setError('Password must be at least 8 characters.');
    if (p !== c) return setError('Passwords do not match.');
    setBusy(true); setError('');
    try {
      await api('/auth/reset', { method: 'POST', body: { otpToken, password: p }, auth: false });
      flow.clear(); notify('Password updated. Please log in.');
      router.replace('/login');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Reset Password" subtitle="Create a new password for your account">
      <View style={{ gap: 14 }}>
        <PasswordField placeholder="New Password" value={p} onChangeText={(v) => { setP(v); setError(''); }} />
        <PasswordField placeholder="Confirm New Password" value={c} onChangeText={(v) => { setC(v); setError(''); }} onSubmitEditing={submit} />
        <ErrorText>{error}</ErrorText>
        <Btn title="UPDATE PASSWORD" kind="green" onPress={submit} loading={busy} />
      </View>
    </AuthShell>
  );
}
