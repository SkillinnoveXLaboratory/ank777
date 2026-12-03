import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Btn, Card, Header, Pill, Section, StateView, Txt } from '../../../components/ui';
import { dayName, fmt12, fmtDay, fmtLong, isRedJodi, nextPracticeLabel, practiceEntryLabel, useApi } from '../../../lib/format';
import { useSession } from '../../../lib/session';
import { C, G, S, STATUS, shadow } from '../../../lib/theme';

export default function MarketDetail() {
  const { id } = useLocalSearchParams();
  const { config } = useSession();
  const { data: m, error, loading, refreshing, reload, pull } = useApi(`/markets/${id}`, { auth: false, pollMs: 60_000 });
  const st = STATUS[m?.status] || STATUS.closed;
  const r = m?.result;
  const resultDate = r?.date || m?.date || config?.serverDate;
  const separatePlayRound = m?.playDate && m.playDate !== resultDate;
  const entryWindow = m?.entryWindow;
  const canPlay = !entryWindow || entryWindow.open || entryWindow.close;
  return (
    <View style={{ flex: 1 }}>
      <Header title={m?.name || 'Market'} subtitle={m ? `${fmt12(m.openTime)} – ${fmt12(m.closeTime)}` : ''} />
      {!m ? <StateView loading={loading} error={error} onRetry={reload} /> : (
        <ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pull} colors={[C.orange]} />}>
          <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={styles.bubble} />
            <View style={styles.heroTop}>
              <Txt w="semibold" size={S.sm}>{resultDate ? fmtLong(resultDate) : 'Market round'}</Txt>
              <Pill label={m.statusLabel} fg={st.fg} bg="#fff" />
            </View>
            <Txt size={S.sm} color={C.brown} style={{ marginTop: 12 }}>Market result</Txt>
            <Txt w="black" size={34} style={{ letterSpacing: 3, lineHeight: 44 }}>{m.text}</Txt>
            <View style={styles.tiles}>
              <Tile label="Open Panna" value={r?.openPanna || '***'} />
              <Tile label="Jodi" value={r ? (r.jodi || `${r.openAnk}*`) : '**'} red />
              <Tile label="Close Panna" value={r?.closePanna || '***'} />
            </View>
            <View style={styles.heroTimes}>
              <View style={styles.row}><Ionicons name="time-outline" size={16} color={C.ink} /><Txt w="semibold" size={S.sm}>Open {fmt12(m.openTime)}</Txt></View>
              <View style={styles.row}><Ionicons name="time-outline" size={16} color={C.ink} /><Txt w="semibold" size={S.sm}>Close {fmt12(m.closeTime)}{m.closesNextDay ? '\n(next day)' : ''}</Txt></View>
            </View>
          </LinearGradient>

          <View style={styles.tools}>
            <Tool icon="grid-outline" label="Jodi Chart" onPress={() => router.push(`/charts?m=${m.id}&t=jodi`)} />
            <Tool icon="calendar-outline" label="Panna Chart" onPress={() => router.push(`/charts?m=${m.id}&t=panna`)} />
            <Tool icon="stats-chart-outline" label="Statistics" onPress={() => router.push(`/stats?m=${m.id}`)} />
          </View>

          {m.practice && (
            <Card style={{ marginVertical: 12, gap: 8 }}>
              {entryWindow && <Txt w="bold">{practiceEntryLabel(entryWindow)}</Txt>}
              {!!entryWindow?.nextRound && <Txt size={S.sm} color={C.sub}>{nextPracticeLabel(entryWindow.nextRound)}</Txt>}
              {canPlay && <Btn title={separatePlayRound ? `Play ${fmtDay(m.playDate)} round` : 'Play with demo points'} icon="game-controller-outline"
                onPress={() => router.push(`/play/${m.id}`)} />}
            </Card>
          )}
          <Section title="Previous Results" />
          {m.history.length ? (
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {m.history.map((h, i) => (
                <View key={h.date} style={[styles.hist, i === m.history.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={{ width: 70 }}><Txt w="bold" size={S.sm}>{fmtDay(h.date)}</Txt><Txt size={S.xs} color={C.muted}>{dayName(h.date)}</Txt></View>
                  <Txt w="bold" size={S.md} style={{ flex: 1, letterSpacing: 1.5 }}>{h.text}</Txt>
                  <View style={[styles.jodi, isRedJodi(h.jodi) && { backgroundColor: C.redSoft }]}>
                    <Txt w="black" color={isRedJodi(h.jodi) ? C.red : C.deep}>{h.jodi}</Txt>
                  </View>
                </View>
              ))}
            </Card>
          ) : <StateView empty="No previous results yet." emptyIcon="time-outline" />}
        </ScrollView>
      )}
    </View>
  );
}

const Tile = ({ label, value, red }) => (
  <View style={styles.tile}><Txt size={S.xs} w="medium" color={C.muted}>{label}</Txt><Txt w="black" size={S.xl} color={red ? C.red : C.ink}>{value}</Txt></View>
);
const Tool = ({ icon, label, onPress }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [styles.tool, pressed && { transform: [{ scale: 0.97 }] }]}>
    <View style={styles.toolIc}><Ionicons name={icon} size={22} color={C.deep} /></View>
    <Txt w="semibold" size={S.sm}>{label}</Txt>
  </Pressable>
);

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 30 },
  hero: { borderRadius: 24, padding: 18, overflow: 'hidden', ...shadow(3) },
  bubble: { position: 'absolute', width: 190, height: 190, borderRadius: 95, backgroundColor: 'rgba(255,255,255,0.16)', right: -60, top: -70 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 12 },
  tile: { flex: 1, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 16, paddingVertical: 10, alignItems: 'center' },
  heroTimes: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tools: { flexDirection: 'row', gap: 10, marginTop: 16 },
  tool: { flex: 1, backgroundColor: '#fff', borderRadius: 18, paddingVertical: 16, alignItems: 'center', gap: 8, ...shadow(1) },
  toolIc: { width: 46, height: 46, borderRadius: 14, backgroundColor: C.amberSoft, alignItems: 'center', justifyContent: 'center' },
  hist: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1, borderColor: '#F3EEE8' },
  jodi: { minWidth: 46, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: C.amberSoft, alignItems: 'center' },
});
