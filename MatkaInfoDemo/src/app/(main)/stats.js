import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Card, Chips, Header, Segmented, StateView, Txt } from '../../components/ui';
import MarketPicker from '../../components/MarketPicker';
import { isRedJodi, useApi } from '../../lib/format';
import { C, G, S } from '../../lib/theme';

export default function Stats() {
  const params = useLocalSearchParams();
  const markets = useApi('/markets', { auth: false });
  const list = markets.data || [];
  const marketId = list.some((m) => m.id === params.m) ? params.m : list[0]?.id;
  const [days, setDays] = useState(30);
  const [side, setSide] = useState('total');
  const st = useApi(marketId ? `/markets/${marketId}/stats?days=${days}` : null, { auth: false });
  const s = st.data;
  const data = s?.[side] || [];
  const max = Math.max(...data, 1);

  return (
    <View style={{ flex: 1 }}>
      <Header title="Number Statistics" subtitle={s?.market?.name} />
      <ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={st.refreshing} onRefresh={st.pull} colors={[C.orange]} />}>
        {list.length > 0 && <MarketPicker markets={list} value={marketId} onChange={(v) => router.setParams({ m: v })} />}
        <Chips options={[[30, 'Last 30 days'], [60, 'Last 60 days'], [90, 'Last 90 days']]} value={days} onChange={setDays} style={{ marginVertical: 12 }} />
        {!s ? <StateView loading={st.loading || markets.loading} error={st.error || markets.error} onRetry={st.reload} /> : !s.days ? <StateView empty="No declared results in this period yet." emptyIcon="stats-chart-outline" /> : <>
          <View style={styles.cards}>
            <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.stat}>
              <Ionicons name="flame" size={20} color={C.ink} /><Txt w="medium" size={S.xs} color={C.brown}>Hot Digit</Txt>
              <Txt w="black" size={30} style={{ lineHeight: 36 }}>{s.hot}</Txt><Txt size={S.xs} color={C.brown}>{s.total[s.hot]} times</Txt>
            </LinearGradient>
            <View style={[styles.stat, { backgroundColor: C.blueSoft }]}>
              <Ionicons name="snow" size={20} color={C.blue} /><Txt w="medium" size={S.xs} color={C.blue}>Cold Digit</Txt>
              <Txt w="black" size={30} color={C.blue} style={{ lineHeight: 36 }}>{s.cold}</Txt><Txt size={S.xs} color={C.blue}>{s.total[s.cold]} times</Txt>
            </View>
            <View style={[styles.stat, { backgroundColor: '#fff' }]}>
              <Ionicons name="trophy" size={20} color={C.deep} /><Txt w="medium" size={S.xs} color={C.sub}>Top Jodi</Txt>
              <Txt w="black" size={30} style={{ lineHeight: 36 }}>{s.topJodi[0]?.value}</Txt><Txt size={S.xs} color={C.sub}>{s.topJodi[0]?.count} times</Txt>
            </View>
          </View>

          <Card style={{ marginTop: 14 }}>
            <View style={styles.panelHead}>
              <Txt w="bold" size={S.md}>Digit Frequency</Txt>
              <Txt size={S.xs} color={C.muted}>{s.days} results</Txt>
            </View>
            <Segmented options={[['total', 'All'], ['open', 'Open'], ['close', 'Close']]} value={side} onChange={setSide} />
            <View style={styles.bars}>
              {data.map((v, i) => (
                <View key={i} style={styles.barCol}>
                  <Txt size={10.5} w="semibold" color={C.muted}>{v}</Txt>
                  <View style={styles.track}>
                    <LinearGradient colors={i === s.hot && side === 'total' ? [C.orange, C.deep] : ['#FFD98A', '#FFB74D']} style={[styles.bar, { height: `${Math.max(3, (v / max) * 100)}%` }]} />
                  </View>
                  <Txt w="black" size={S.base}>{i}</Txt>
                </View>
              ))}
            </View>
          </Card>

          <View style={styles.two}>
            <TopList title="Top 5 Jodi" rows={s.topJodi} red />
            <TopList title="Top 5 Panna" rows={s.topPanna} />
          </View>

          <Card>
            <Txt w="bold" size={S.md} style={{ marginBottom: 12 }}>Days Since Last Seen</Txt>
            <View style={styles.gapGrid}>
              {s.lastSeen.map((g, d) => (
                <View key={d} style={[styles.gap, g === null || g >= 5 ? { backgroundColor: C.redSoft } : null]}>
                  <Txt w="black" size={S.lg}>{d}</Txt>
                  <Txt size={S.xs} w="semibold" color={g === null || g >= 5 ? C.red : C.sub}>{g === null ? '—' : g === 0 ? 'Latest' : `${g}d`}</Txt>
                </View>
              ))}
            </View>
          </Card>
          <Txt size={S.xs} color={C.muted} style={{ textAlign: 'center', marginTop: 14 }}>Statistics summarise published results only and do not predict future results.</Txt>
        </>}
      </ScrollView>
    </View>
  );
}

function TopList({ title, rows, red }) {
  return (
    <Card style={{ flex: 1 }}>
      <Txt w="bold" style={{ marginBottom: 6 }}>{title}</Txt>
      {rows.map((r, i) => (
        <View key={r.value} style={[styles.rank, i === rows.length - 1 && { borderBottomWidth: 0 }]}>
          <Txt size={S.xs} color={C.muted} style={{ width: 22 }}>#{i + 1}</Txt>
          <Txt w="black" size={S.md} color={red && isRedJodi(r.value) ? C.red : C.ink} style={{ flex: 1, letterSpacing: 1 }}>{r.value}</Txt>
          <Txt w="bold" size={S.sm} color={C.deep}>{r.count}×</Txt>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { padding: 14, paddingBottom: 30 },
  cards: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, borderRadius: 18, padding: 12, gap: 1 },
  panelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  bars: { flexDirection: 'row', height: 190, gap: 6, marginTop: 14, alignItems: 'flex-end' },
  barCol: { flex: 1, height: '100%', alignItems: 'center', gap: 4 },
  track: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  two: { flexDirection: 'row', gap: 10, marginVertical: 14 },
  rank: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: C.line },
  gapGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gap: { width: '18%', flexGrow: 1, borderRadius: 14, backgroundColor: C.bg, alignItems: 'center', paddingVertical: 8 },
});
