import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Chips, Field, Header, Segmented, StateView, Txt } from '../../components/ui';
import MarketPicker from '../../components/MarketPicker';
import { fmtDay, isRedJodi, useApi } from '../../lib/format';
import { C, S, shadow } from '../../lib/theme';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function Charts() {
  const params = useLocalSearchParams();
  const markets = useApi('/markets', { auth: false });
  const list = markets.data || [];
  const marketId = list.some((m) => m.id === params.m) ? params.m : list[0]?.id;
  const type = params.t === 'panna' ? 'panna' : 'jodi';
  const [weeks, setWeeks] = useState(12);
  const [q, setQ] = useState('');
  const chart = useApi(marketId ? `/markets/${marketId}/chart?weeks=${weeks}` : null, { auth: false });
  const scroller = useRef(null);
  const setParam = (k, v) => router.setParams({ [k]: v });

  useEffect(() => { if (chart.data) setTimeout(() => scroller.current?.scrollToEnd({ animated: false }), 50); }, [chart.data, type]);
  const matches = useMemo(() => (q.length === 2 && chart.data ? chart.data.rows.flatMap((r) => r.days).filter((d) => d.result?.jodi === q).length : 0), [q, chart.data]);

  return (
    <View style={{ flex: 1 }}>
      <Header plain title={type === 'jodi' ? 'Jodi Chart' : 'Panel Chart'} subtitle={chart.data?.market?.name} />
      <View style={styles.controls}>
        <Segmented options={[['jodi', 'Jodi Chart'], ['panna', 'Panel Chart']]} value={type} onChange={(v) => setParam('t', v)} />
        {list.length > 0 && <MarketPicker markets={list} value={marketId} onChange={(v) => setParam('m', v)} />}
        <Field icon="search" placeholder="Find Jodi e.g. 45" value={q} onChangeText={(t) => setQ(t.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" />
        <Chips options={[[8, '8 Weeks'], [12, '12 Weeks'], [26, '6 Months'], [52, '1 Year']]} value={weeks} onChange={setWeeks} />
        {q.length === 2 && chart.data && <View style={styles.match}><Txt size={S.sm} color={C.brown}>Jodi <Txt w="bold">{q}</Txt> appeared <Txt w="bold">{matches}</Txt> time{matches === 1 ? '' : 's'} in this period</Txt></View>}
      </View>
      {!chart.data ? <StateView loading={chart.loading || markets.loading} error={chart.error || markets.error} onRetry={chart.data ? chart.reload : markets.reload} empty={!list.length && !markets.loading ? 'No markets available.' : ''} /> : (
        <View style={styles.table}>
          <View style={[styles.tr, styles.thead]}>
            <View style={styles.dateCol}><Txt w="bold" size={S.xs}>Date</Txt></View>
            {WEEKDAYS.map((d) => <View key={d} style={styles.td}><Txt w="bold" size={S.xs}>{d}</Txt></View>)}
          </View>
          <ScrollView ref={scroller}>
            {chart.data.rows.map((row) => (
              <View key={row.start} style={[styles.tr, type === 'panna' && { minHeight: 66 }]}>
                <View style={styles.dateCol}><Txt size={10} w="medium" color={C.sub} style={{ textAlign: 'center', lineHeight: 13 }}>{fmtDay(row.start)}{'\n'}to{'\n'}{fmtDay(row.end)}</Txt></View>
                {row.days.map((d) => <Cell key={d.date} r={d.result} type={type} hit={q.length === 2 && d.result?.jodi === q} />)}
              </View>
            ))}
          </ScrollView>
        </View>
      )}
      {chart.data && (
        <View style={styles.legend}>
          <View style={[styles.dot, { backgroundColor: C.red }]} /><Txt size={S.xs} color={C.sub}>Red jodi (double / ±5)</Txt>
          <View style={[styles.dot, { backgroundColor: C.ink, marginLeft: 12 }]} /><Txt size={S.xs} color={C.sub}>Search match</Txt>
        </View>
      )}
    </View>
  );
}

function Cell({ r, type, hit }) {
  const j = r?.jodi;
  const color = hit ? '#fff' : !r ? '#C9C2BA' : isRedJodi(j) ? C.red : C.ink;
  if (type === 'jodi') {
    return <View style={[styles.td, hit && styles.hit]}><Txt w="bold" size={S.base} color={color}>{j || (r ? `${r.openAnk}*` : '**')}</Txt></View>;
  }
  const digits = (p) => (p ? p.split('').join('\n') : '*\n*\n*');
  return (
    <View style={[styles.td, styles.pcell, hit && styles.hit]}>
      {r ? <>
        <Txt size={9.5} w="semibold" color={hit ? '#fff' : C.sub} style={styles.pd}>{digits(r.openPanna)}</Txt>
        <Txt w="black" size={S.sm} color={color}>{j || `${r.openAnk}*`}</Txt>
        <Txt size={9.5} w="semibold" color={hit ? '#fff' : C.sub} style={styles.pd}>{digits(r.closePanna)}</Txt>
      </> : <Txt w="bold" color={color}>**</Txt>}
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { padding: 14, gap: 10 },
  match: { backgroundColor: C.amberSoft, borderRadius: 12, padding: 10 },
  table: { flex: 1, marginHorizontal: 14, backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: C.line, ...shadow(1) },
  thead: { backgroundColor: C.gold, minHeight: 36 },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#F0EBE5', minHeight: 44 },
  dateCol: { width: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FBF8F4', borderRightWidth: 1, borderColor: '#F0EBE5' },
  td: { flex: 1, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderColor: '#F5F1EC' },
  pcell: { flexDirection: 'row', gap: 1 },
  pd: { lineHeight: 11, textAlign: 'center' },
  hit: { backgroundColor: C.ink },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingVertical: 10 },
  dot: { width: 10, height: 10, borderRadius: 3 },
});
