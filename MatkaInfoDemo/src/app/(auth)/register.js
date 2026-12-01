import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import AuthShell from '../../components/AuthShell';
import { Btn, ErrorText, Field, PasswordField, PhoneField, Txt } from '../../components/ui';
import { api } from '../../lib/api';
import { flow } from '../../lib/flow';
import { C } from '../../lib/theme';

export default function Register() {
  const [f, setF] = useState({ name: '', phone: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => { setF({ ...f, [k]: v }); setError(''); };

  const submit = async () => {
    if (f.name.trim().length < 2) return setError('Enter your full name.');
    if (f.phone.length !== 10) return setError('Enter a valid 10-digit mobile number.');
    if (f.password.length < 8) return setError('Password must be at least 8 characters.');
    if (f.password !== f.confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      const r = await api('/auth/otp/send', { method: 'POST', body: { phone: f.phone, purpose: 'register' }, auth: false });
      flow.clear(); flow.set({ phone: f.phone, purpose: 'register', pending: { name: f.name.trim(), password: f.password }, ...r });
      router.push('/otp');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <AuthShell title="Create Account" subtitle="Register to get live results, charts & alerts">
      <View style={{ gap: 14 }}>
        <Field icon="person-outline" placeholder="Full Name" value={f.name} onChangeText={set('name')} autoCapitalize="words" />
        <PhoneField value={f.phone} onChangeText={set('phone')} />
        <PasswordField placeholder="Password (min 8 characters)" value={f.password} onChangeText={set('password')} />
        <PasswordField placeholder="Confirm Password" value={f.confirm} onChangeText={set('confirm')} onSubmitEditing={submit} />
        <ErrorText>{error}</ErrorText>
        <Btn title="SEND OTP" kind="green" onPress={submit} loading={busy} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 20 }}>
        <Txt color={C.sub}>Already registered? </Txt>
        <Pressable onPress={() => router.replace('/login')}><Txt w="bold" color={C.deep}>Login</Txt></Pressable>
      </View>
    </AuthShell>
  );
}
