import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { Header, StateView, Txt } from '../../../components/ui';
import { fmt12, fmtLong, useApi } from '../../../lib/format';
import { C, G, S, shadow } from '../../../lib/theme';

const STATE = { declared: ['Declared', C.green], awaiting: ['Awaiting', C.deep], upcoming: ['Upcoming', C.blue] };

export default function SlotResults() {
  const { kind } = useLocalSearchParams();
  const k = kind === 'jackpot' ? 'jackpot' : 'starline';
  const { data, error, loading, refreshing, reload, pull } = useApi(`/slots/${k}`, { auth: false, pollMs: 60_000 });
  return (
    <View style={{ flex: 1 }}>
      <Header title={data?.name || (k === 'jackpot' ? 'Jackpot' : 'Starline')} subtitle={data ? fmtLong(data.date) : ''} />
      {!data ? <StateView loading={loading} error={error} onRetry={reload} /> : (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pull} colors={[C.orange]} />}>
          <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={styles.heroIc}><Ionicons name={k === 'jackpot' ? 'trophy' : 'star'} size={26} color={C.ink} /></View>
            <View style={{ flex: 1 }}>
              <Txt w="bold" size={S.md}>{data.name} Results</Txt>
              <Txt size={S.sm} color={C.brown}>{data.slots.filter((s) => s.state === 'declared').length} of {data.slots.length} declared today</Txt>
            </View>
          </LinearGradient>
          {!data.slots.length ? <StateView empty="No result times are set yet." emptyIcon="time-outline" /> : (
            <View style={styles.grid}>
              {data.slots.map((s) => {
                const [label, color] = STATE[s.state];
                return (
                  <View key={s.time} style={[styles.slot, s.state === 'awaiting' && styles.awaiting]}>
                    <Txt w="semibold" size={S.xs} color={C.muted}>{fmt12(s.time)}</Txt>
                    <Txt w="black" size={S.lg + 1} color={s.value ? C.deep : '#CFC6BC'} style={{ letterSpacing: 1.5 }}>{s.value || (k === 'starline' ? '***-*' : '**')}</Txt>
                    <Txt w="bold" size={11} color={color}>{label}</Txt>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14, ...shadow(2) },
  heroIc: { width: 52, height: 52, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slot: { width: '31.3%', flexGrow: 1, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, alignItems: 'center', ...shadow(1) },
  awaiting: { borderWidth: 2, borderColor: C.amber },
});
