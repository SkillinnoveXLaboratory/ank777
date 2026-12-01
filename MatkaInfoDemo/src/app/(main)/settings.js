import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Btn, Card, Header, Section, Toggle, Txt } from '../../components/ui';
import { api } from '../../lib/api';
import { pushStatus, pushSupported, registerPush } from '../../lib/push';
import { useSession } from '../../lib/session';
import { C, S } from '../../lib/theme';

const ROWS = [
  ['results', 'Result notifications', 'When a market result is declared', 'trophy-outline'],
  ['market', 'Market updates', 'Timing changes and holidays', 'time-outline'],
  ['announce', 'Announcements', 'News from the team', 'megaphone-outline'],
];

export default function Settings() {
  const { user, setUser, notify, refreshUnread } = useSession();
  const [perm, setPerm] = useState('unknown');
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushStatus().then(setPerm); }, []);

  const toggle = async (k) => {
    const next = !user.prefs[k];
    setUser({ ...user, prefs: { ...user.prefs, [k]: next } });
    try { const r = await api('/me/prefs', { method: 'PATCH', body: { [k]: next } }); setUser(r.user); refreshUnread(); } catch (e) { setUser(user); notify(e.message, 'err'); }
  };
  const enablePush = async () => {
    setBusy(true);
    const r = await registerPush({ ask: true });
    setPerm(await pushStatus()); setBusy(false);
    notify(r.ok ? 'Push notifications enabled' : r.reason, r.ok ? 'ok' : 'err');
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title="Notification Settings" />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
        <Card style={styles.push}>
          <Ionicons name={perm === 'granted' ? 'notifications' : 'notifications-off-outline'} size={26} color={perm === 'granted' ? C.green : C.deep} />
          <View style={{ flex: 1 }}>
            <Txt w="bold">Push notifications</Txt>
            <Txt size={S.sm} color={C.sub}>{!pushSupported() ? 'Available in the installed phone app.' : perm === 'granted' ? 'On for this phone.' : 'Get results the moment they are declared.'}</Txt>
          </View>
          {pushSupported() && perm !== 'granted' && <Btn title="Enable" small onPress={enablePush} loading={busy} style={{ paddingHorizontal: 4 }} />}
        </Card>
        <Section title="Notify me about" />
        <Card style={{ padding: 4 }}>
          {ROWS.map(([k, label, desc, icon], i) => (
            <View key={k} style={[styles.row, i === ROWS.length - 1 && { borderBottomWidth: 0 }]}>
              <View style={styles.ic}><Ionicons name={icon} size={20} color={C.deep} /></View>
              <View style={{ flex: 1 }}><Txt w="semibold">{label}</Txt><Txt size={S.xs} color={C.muted}>{desc}</Txt></View>
              <Toggle value={user?.prefs?.[k] !== false} onChange={() => toggle(k)} />
            </View>
          ))}
        </Card>
        <Txt size={S.xs} color={C.muted} style={{ marginTop: 12, textAlign: 'center' }}>Turned-off types are also hidden from your Alerts list.</Txt>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  push: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderBottomWidth: 1, borderColor: '#F3EEE8' },
  ic: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.amberSoft, alignItems: 'center', justifyContent: 'center' },
});
