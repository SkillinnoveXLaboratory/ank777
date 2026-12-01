import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Btn, Card, ErrorText, Field, Header, Txt } from '../../components/ui';
import { api } from '../../lib/api';
import { initials } from '../../lib/format';
import { useSession } from '../../lib/session';
import { C, G, S, shadow } from '../../lib/theme';

export default function Profile() {
  const { user, setUser, signOut, notify } = useSession();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ name: user?.name || '', email: user?.email || '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  const save = async () => {
    setBusy(true); setError('');
    try {
      const r = await api('/me', { method: 'PATCH', body: { name: f.name.trim(), email: f.email.trim() } });
      setUser(r.user); setEdit(false); notify('Profile updated');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const joined = new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const menu = [
    ['notifications-outline', 'Notification Settings', '/settings'],
    ['chatbubbles-outline', 'My Support Requests', '/tickets'],
    ['key-outline', 'Change Password', '/password'],
    ['shield-checkmark-outline', 'About & Disclaimer', '/about'],
  ];
  return (
    <View style={{ flex: 1 }}>
      <Header title="My Profile" />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <Card style={styles.profile}>
          <LinearGradient colors={G.brand} style={styles.avatar}><Txt w="black" size={30}>{initials(user.name)}</Txt></LinearGradient>
          <Txt w="bold" size={S.xl}>{user.name}</Txt>
          <Txt w="medium" color={C.sub}>+91 {user.phone}</Txt>
          {!!user.email && <Txt size={S.sm} color={C.muted}>{user.email}</Txt>}
          <Txt size={S.xs} color={C.muted} style={{ marginTop: 4 }}>Member since {joined}</Txt>
          {!edit && <Btn title="Edit Profile" icon="create-outline" kind="outline" small onPress={() => setEdit(true)} style={{ marginTop: 14, alignSelf: 'center', paddingHorizontal: 8 }} />}
        </Card>
        {edit && (
          <Card style={{ marginTop: 12, gap: 12 }}>
            <Txt w="bold" size={S.md}>Edit details</Txt>
            <Field icon="person-outline" placeholder="Full name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />
            <Field icon="mail-outline" placeholder="Email (optional)" value={f.email} onChangeText={(v) => setF({ ...f, email: v })} keyboardType="email-address" autoCapitalize="none" />
            <Field icon="call-outline" value={`+91 ${user.phone}`} editable={false} />
            <ErrorText>{error}</ErrorText>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Btn title="Cancel" kind="outline" onPress={() => { setEdit(false); setF({ name: user.name, email: user.email }); }} style={{ flex: 1 }} />
              <Btn title="Save" onPress={save} loading={busy} style={{ flex: 1 }} />
            </View>
          </Card>
        )}
        <Card style={{ marginTop: 12, padding: 6 }}>
          {menu.map(([icon, label, href]) => (
            <Pressable key={href} onPress={() => router.push(href)} style={({ pressed }) => [styles.item, pressed && { backgroundColor: C.amberSoft }]}>
              <View style={styles.ic}><Ionicons name={icon} size={20} color={C.deep} /></View>
              <Txt w="medium" style={{ flex: 1 }}>{label}</Txt>
              <Ionicons name="chevron-forward" size={18} color="#C3BBB3" />
            </Pressable>
          ))}
        </Card>
        <Btn title="Logout" icon="log-out-outline" kind="soft" onPress={signOut} style={{ marginTop: 14 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { alignItems: 'center', paddingVertical: 24 },
  avatar: { width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center', marginBottom: 10, borderWidth: 4, borderColor: C.amberSoft, ...shadow(2) },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 14 },
  ic: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.amberSoft, alignItems: 'center', justifyContent: 'center' },
});
