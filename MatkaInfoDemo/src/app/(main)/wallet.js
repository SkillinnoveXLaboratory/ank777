import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Btn, Card, ErrorText, Header, Segmented, StateView, Txt } from '../../components/ui';
import { api } from '../../lib/api';
import { useApi } from '../../lib/format';
import { C, S } from '../../lib/theme';

const labels = {
  ank: 'Single Ank', jodi: 'Jodi', single: 'Single Panna', double: 'Double Panna', triple: 'Triple Panna',
  half_open: 'Half Sangam · Open Ank', half_close: 'Half Sangam · Close Ank', full: 'Full Sangam',
};
const kinds = { adjustment: 'Admin adjustment', entry: 'Entry cost', win: 'Win credit', reversal: 'Win reversal', refund: 'Entry refund' };

export default function Wallet() {
  const [tab, setTab] = useState('ledger');
  const wallet = useApi('/play/wallet', { pollMs: 30_000 });
  const entries = useApi('/play/entries', { pollMs: 30_000 });
  const [older, setOlder] = useState(null);
  const [pageError, setPageError] = useState('');
  const [paging, setPaging] = useState(false);
  const selected = tab === 'ledger' ? wallet : entries;
  const cursor = older ? older.next : selected.data?.next;
  const rows = [...new Map([...(selected.data?.rows || []), ...(older?.rows || [])].map((row) => [row._id, row])).values()];
  const refresh = () => { setOlder(null); setPageError(''); return Promise.all([wallet.pull(), entries.pull()]); };
  const more = async () => {
    setPaging(true);
    setPageError('');
    try {
      const path = tab === 'ledger' ? 'wallet' : 'entries';
      const page = await api(`/play/${path}?before=${cursor}`);
      setOlder({ next: page.next, rows: [...(older?.rows || []), ...page.rows] });
    } catch (error) { setPageError(error.message); }
    finally { setPaging(false); }
  };
  return (
    <View style={{ flex: 1 }}>
      <Header title="Practice Wallet" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={wallet.refreshing || entries.refreshing} onRefresh={refresh} tintColor={C.orange} />}>
        <Card>
          <Txt color={C.muted}>Demo point balance</Txt>
          <Txt w="black" size={S.xl}>{wallet.data ? wallet.data.balance.toLocaleString() : '—'}</Txt>
          <Txt size={S.sm} color={C.muted}>Points have no cash value. An administrator can grant points.</Txt>
        </Card>
        <Btn kind="outline" title="Browse markets" onPress={() => router.navigate('/home')} />
        <Segmented options={[[ 'ledger', 'Transactions' ], [ 'entries', 'Game history' ]]} value={tab} onChange={(value) => { if (!paging && value !== tab) { setTab(value); setOlder(null); setPageError(''); } }} />
        <StateView loading={selected.loading && !selected.data} error={selected.error} onRetry={refresh} empty={selected.data && !rows.length ? 'No activity yet.' : undefined} />
        {rows.map((row) => (
          <Card key={row._id}>
            <Txt w="bold">{tab === 'ledger' ? kinds[row.kind] : row.marketName}</Txt>
            <Txt size={S.sm}>{tab === 'ledger'
              ? `${row.delta > 0 ? '+' : ''}${row.delta} pts · Balance ${row.balance} · ${row.reason}`
              : `${labels[row.game]} · ${row.half === 'both' ? 'Open + Close' : row.half} · ${row.value} · ${row.date}`}</Txt>
            <Txt size={S.sm} color={C.muted}>{tab === 'ledger' ? new Date(row.createdAt).toLocaleString() : `${row.status} · Cost ${row.cost} pts${row.status === 'won' ? ` · Credit ${row.credited} pts` : ''}${row.status === 'void' ? ' · Refunded' : ''}`}</Txt>
          </Card>
        ))}
        <ErrorText>{pageError}</ErrorText>
        {!!cursor && <Btn kind="outline" title="Load older activity" onPress={more} loading={paging} />}
      </ScrollView>
    </View>
  );
}
