import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import AuthShell from '../../components/AuthShell';
import { Btn, ErrorText, PasswordField, PhoneField, Txt } from '../../components/ui';
import { api } from '../../lib/api';
import { flow } from '../../lib/flow';
import { useSession } from '../../lib/session';
import { C, S } from '../../lib/theme';

export default function Login() {
  const { signIn, notify } = useSession();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const login = async () => {
    if (phone.length !== 10) return setError('Enter your 10-digit mobile number.');
    if (!password) return setError('Enter your password.');
    setBusy('login'); setError('');
    try {
      const r = await api('/auth/login', { method: 'POST', body: { phone, password }, auth: false });
      await signIn(r.token, r.user);
      notify(`Welcome back, ${r.user.name.split(' ')[0]}!`);
      router.replace('/home');
    } catch (e) { setError(e.message); } finally { setBusy(''); }
  };

  const otpLogin = async () => {
    if (phone.length !== 10) return setError('Enter your mobile number to receive an OTP.');
    setBusy('otp'); setError('');
    try {
      const r = await api('/auth/otp/send', { method: 'POST', body: { phone, purpose: 'login' }, auth: false });
      flow.clear(); flow.set({ phone, purpose: 'login', ...r });
      router.push('/otp');
    } catch (e) { setError(e.message); } finally { setBusy(''); }
  };

  return (
    <AuthShell title="Welcome Back!" subtitle="Login to continue your experience" back={false}>
      <View style={{ gap: 14 }}>
        <PhoneField value={phone} onChangeText={(v) => { setPhone(v); setError(''); }} />
        <PasswordField value={password} onChangeText={(v) => { setPassword(v); setError(''); }} placeholder="Password" onSubmitEditing={login} returnKeyType="go" />
      </View>
      <Pressable onPress={() => router.push('/forgot')} style={styles.forgot} hitSlop={8}><Txt w="bold" size={S.sm} color={C.brown}>Forgot Password?</Txt></Pressable>
      <ErrorText>{error}</ErrorText>
      <Btn title="LOGIN" kind="green" onPress={login} loading={busy === 'login'} style={{ marginTop: 14 }} />
      <View style={styles.or}><View style={styles.line} /><Txt size={S.xs} w="semibold" color={C.muted}>OR</Txt><View style={styles.line} /></View>
      <Btn title="Login with OTP" kind="outline" icon="chatbox-ellipses-outline" onPress={otpLogin} loading={busy === 'otp'} />
      <View style={styles.row}>
        <Txt color={C.sub}>New user? </Txt>
        <Pressable onPress={() => router.push('/register')} hitSlop={6}><Txt w="bold" color={C.deep}>Create an account</Txt></Pressable>
      </View>
      <Pressable onPress={() => router.push('/help')} style={styles.help}>
        <Ionicons name="headset-outline" size={19} color={C.sub} />
        <Txt w="medium" color={C.sub}>Need Help? </Txt><Txt w="bold" color={C.brown}>Contact Support</Txt>
      </Pressable>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  forgot: { alignSelf: 'flex-end', marginVertical: 12 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 18 },
  line: { flex: 1, height: 1, backgroundColor: C.line },
  row: { flexDirection: 'row', justifyContent: 'center', marginTop: 20, marginBottom: 14 },
  help: { height: 52, borderRadius: 14, borderWidth: 1.2, borderColor: C.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
