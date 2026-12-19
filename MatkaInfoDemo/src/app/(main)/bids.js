import { useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Btn, Chips, ErrorText, Header, Pill, StateView, Txt } from '../../components/ui';
import { api } from '../../lib/api';
import { fmtLong, useApi } from '../../lib/format';
import { C, S } from '../../lib/theme';

const filters = [['all', 'All'], ['pending', 'Pending'], ['won', 'Passed'], ['lost', 'Failed'], ['void', 'Refunded']];
const sessions = { open: 'Open', close: 'Close', both: 'Open + Close' };
const games = {
  ank: 'Single Ank', jodi: 'Jodi', single: 'Single Panna', double: 'Double Panna', triple: 'Triple Panna',
  sp_motor: 'SP Motor', dp_motor: 'DP Motor', half_open: 'Half Sangam (Open Ank)',
  half_close: 'Half Sangam (Close Ank)', full: 'Full Sangam', odd_even: 'Odd Even',
};
const tones = {
  pending: [C.brown, C.amberSoft], won: [C.green, C.greenSoft],
  lost: [C.red, C.redSoft], void: [C.sub, C.bg],
};

export default function Bids() {
  const { marketId, status } = useLocalSearchParams();
  const tab = filters.some(([key]) => key === status) ? status : 'all';
  return (
    <View style={{ flex: 1 }}>
      <Header plain title="My Bids" right={marketId ? <Btn title="All markets" small kind="outline" onPress={() => router.replace('/bids')} /> : undefined} />
      <Chips options={filters} value={tab} onChange={(value) => router.setParams({ status: value })} style={styles.filters} />
      <BidList key={`${marketId ?? ''}:${tab}`} marketId={marketId} tab={tab} />
    </View>
  );
}

function BidList({ marketId, tab }) {
  const params = new URLSearchParams();
  if (marketId) params.set('marketId', marketId);
  if (tab !== 'all') params.set('status', tab);
  const query = params.toString();
  const path = `/play/entries${query ? `?${query}` : ''}`;
  const { data, loading, error, reload, refreshing, pull } = useApi(path, { pollMs: 15_000 });
  const [older, setOlder] = useState(null);
  const [pageError, setPageError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(false);
  const rows = [...new Map([...(older?.rows || []), ...(data?.rows || [])].map((row) => [row._id, row])).values()]
    .sort((a, b) => b._id.localeCompare(a._id));
  const cursor = older ? older.next : data?.next;
  const loadMore = async () => {
    if (!cursor || request.current) return;
    request.current = true;
    setBusy(true);
    setPageError('');
    try {
      const page = await api(`${path}${query ? '&' : '?'}before=${cursor}`);
      setOlder({ next: page.next, rows: [...(older?.rows || []), ...page.rows] });
    } catch (failure) { setPageError(failure.message); }
    finally { request.current = false; setBusy(false); }
  };
  const refresh = () => { if (!request.current) { setOlder(null); setPageError(''); pull(); } };
  return (
    <FlatList data={rows} keyExtractor={(row) => row._id} contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[C.orange]} />}
      ListEmptyComponent={<StateView loading={loading && !data} error={error} onRetry={reload} empty="No entries in this tab." />}
      ListFooterComponent={<><ErrorText>{pageError}</ErrorText>{cursor && <Btn title="Load older bids" kind="outline" loading={busy} onPress={loadMore} />}</>}
      renderItem={({ item }) => {
        const [fg, bg] = tones[item.status] ?? tones.pending;
        const label = filters.find(([key]) => key === item.status)?.[1] ?? 'Pending';
        const bulk = !!item.coverage?.length && !['sp_motor', 'dp_motor'].includes(item.game);
        const gameName = games[item.game] ?? item.game;
        return <View style={styles.bid}>
          <View style={styles.top}><Txt w="bold" style={{ flex: 1 }}>{item.marketName}</Txt><Pill label={label} fg={fg} bg={bg} /></View>
          <Txt size={S.sm}>{bulk ? `${gameName} Bulk` : gameName} · {sessions[item.half]} · {bulk ? `${item.coverage.length} picks` : item.value}</Txt>
          {bulk && <Txt size={S.sm}>{item.coverage.join(' · ')}</Txt>}
          <Txt size={S.xs} color={C.sub}>{fmtLong(item.date)} · {item.cost.toLocaleString()} pts entered</Txt>
          {item.status === 'won' && <Txt w="semibold" size={S.sm} color={C.green}>
            {bulk ? `${item.winningPick} passed · ` : ''}Won {item.credited.toLocaleString()} demo pts
          </Txt>}
        </View>;
      }}
    />
  );
}

const styles = StyleSheet.create({
  filters: { marginHorizontal: 14, marginTop: 12 },
  list: { padding: 14, gap: 8 },
  bid: { gap: 4, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', padding: 12 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
