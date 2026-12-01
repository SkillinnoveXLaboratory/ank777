import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Btn, Card, ErrorText, Header, PasswordField, Txt } from '../../components/ui';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import { C, S } from '../../lib/theme';

export default function ChangePassword() {
  const { signIn, user, notify } = useSession();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => { setF({ ...f, [k]: v }); setError(''); };
  const submit = async () => {
    if (!f.current) return setError('Enter your current password.');
    if (f.next.length < 8) return setError('New password must be at least 8 characters.');
    if (f.next !== f.confirm) return setError('New passwords do not match.');
    setBusy(true);
    try {
      const r = await api('/me/password', { method: 'POST', body: { current: f.current, next: f.next } });
      await signIn(r.token, user);
      notify('Password changed. Other devices have been logged out.');
      router.back();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <View style={{ flex: 1 }}>
      <Header title="Change Password" />
      <ScrollView contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 14 }}>
          <Txt size={S.sm} color={C.sub}>Use at least 8 characters. Changing your password signs you out on other devices.</Txt>
          <PasswordField placeholder="Current password" value={f.current} onChangeText={set('current')} />
          <PasswordField placeholder="New password" value={f.next} onChangeText={set('next')} />
          <PasswordField placeholder="Confirm new password" value={f.confirm} onChangeText={set('confirm')} onSubmitEditing={submit} />
          <ErrorText>{error}</ErrorText>
          <Btn title="UPDATE PASSWORD" kind="green" onPress={submit} loading={busy} />
        </Card>
      </ScrollView>
    </View>
  );
}
