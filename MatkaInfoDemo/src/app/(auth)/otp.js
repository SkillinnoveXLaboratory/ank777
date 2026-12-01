import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import AuthShell from '../../components/AuthShell';
import { Btn, ErrorText, Txt } from '../../components/ui';
import { api } from '../../lib/api';
import { flow } from '../../lib/flow';
import { useSession } from '../../lib/session';
import { C, F, S } from '../../lib/theme';

export default function Otp() {
  const { signIn, notify } = useSession();
  const [info, setInfo] = useState(flow.get());
  const length = info.length || 6;
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(30);
  const input = useRef(null);

  useEffect(() => { if (left <= 0) return undefined; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [left]);
  if (!info.phone) return <Redirect href="/login" />;

  const verify = async (value = code) => {
    if (value.length !== length) return setError(`Enter the ${length}-digit OTP.`);
    setBusy(true); setError('');
    try {
      const r = await api('/auth/otp/verify', { method: 'POST', body: { phone: info.phone, purpose: info.purpose, code: value }, auth: false });
      if (info.purpose === 'login') {
        await signIn(r.token, r.user); flow.clear(); notify('Logged in successfully');
        router.replace('/home');
      } else if (info.purpose === 'register') {
        const reg = await api('/auth/register', { method: 'POST', body: { ...info.pending, otpToken: r.otpToken }, auth: false });
        await signIn(reg.token, reg.user); flow.clear(); notify('Welcome! Your account is ready.');
        router.replace('/home');
      } else {
        flow.set({ otpToken: r.otpToken });
        router.replace('/reset');
      }
    } catch (e) { setError(e.message); setCode(''); } finally { setBusy(false); }
  };

  const resend = async () => {
    try {
      const r = await api('/auth/otp/send', { method: 'POST', body: { phone: info.phone, purpose: info.purpose }, auth: false });
      flow.set(r); setInfo(flow.get()); setLeft(30); setCode(''); notify('A new OTP has been sent');
    } catch (e) { setError(e.message); }
  };

  return (
    <AuthShell title="Verify OTP" subtitle={`Enter the ${length}-digit code sent to +91 ${info.phone}`}>
      <Pressable onPress={() => input.current?.focus()} style={styles.boxes}>
        {Array.from({ length }, (_, i) => (
          <View key={i} style={[styles.box, code.length === i && styles.boxActive, !!code[i] && styles.boxFilled]}>
            <Txt w="bold" size={S.xl}>{code[i] || ''}</Txt>
          </View>
        ))}
        <TextInput
          ref={input} value={code} autoFocus keyboardType="number-pad" maxLength={length} textContentType="oneTimeCode" autoComplete="sms-otp"
          onChangeText={(t) => { const v = t.replace(/\D/g, ''); setCode(v); setError(''); if (v.length === length) verify(v); }}
          style={styles.hidden} accessibilityLabel="OTP code"
        />
      </Pressable>
      <ErrorText>{error}</ErrorText>
      <Btn title="VERIFY" kind="green" onPress={() => verify()} loading={busy} style={{ marginTop: 14 }} />
      <View style={{ alignItems: 'center', marginTop: 20 }}>
        {left > 0 ? <Txt color={C.sub}>Resend OTP in <Txt w="bold" color={C.ink}>00:{String(left).padStart(2, '0')}</Txt></Txt>
          : <Pressable onPress={resend} hitSlop={8}><Txt w="bold" color={C.deep}>Resend OTP</Txt></Pressable>}
      </View>
      {!!info.devCode && (
        <View style={styles.dev}><Txt size={S.sm} color={C.brown}>Test mode (no SMS provider configured). Code: <Txt w="bold" color={C.brown}>{info.devCode}</Txt></Txt></View>
      )}
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', justifyContent: 'center', gap: 9, marginBottom: 16 },
  box: { width: 46, height: 56, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  boxActive: { borderColor: C.orange, backgroundColor: '#FFFCF7' },
  boxFilled: { borderColor: C.amber },
  hidden: { position: 'absolute', opacity: 0, width: 1, height: 1, fontFamily: F.regular },
  dev: { marginTop: 18, padding: 12, borderRadius: 12, backgroundColor: C.amberSoft, borderWidth: 1, borderStyle: 'dashed', borderColor: C.amber },
});
