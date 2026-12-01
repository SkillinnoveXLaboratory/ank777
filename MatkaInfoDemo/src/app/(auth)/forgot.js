import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import AuthShell from '../../components/AuthShell';
import { Btn, ErrorText, PhoneField } from '../../components/ui';
import { api } from '../../lib/api';
import { flow } from '../../lib/flow';

export default function Forgot() {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (phone.length !== 10) return setError('Enter your registered 10-digit mobile number.');
    setBusy(true); setError('');
    try {
      const r = await api('/auth/otp/send', { method: 'POST', body: { phone, purpose: 'reset' }, auth: false });
      flow.clear(); flow.set({ phone, purpose: 'reset', ...r });
      router.push('/otp');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Forgot Password?" subtitle="We'll send an OTP to your registered mobile number">
      <View style={{ gap: 14 }}>
        <PhoneField value={phone} onChangeText={(v) => { setPhone(v); setError(''); }} onSubmitEditing={submit} />
        <ErrorText>{error}</ErrorText>
        <Btn title="SEND OTP" kind="green" onPress={submit} loading={busy} />
      </View>
    </AuthShell>
  );
}
