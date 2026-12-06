import { useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Btn, Card, ErrorText, Header, Segmented, StateView, Txt } from '../../components/ui';
import PointAmountFields from '../../components/PointAmountFields';
import UpiResultPreview from '../../components/UpiResultPreview';
import UpiTopUps from '../../components/UpiTopUps';
import { api } from '../../lib/api';
import { useApi } from '../../lib/format';
import { useSession } from '../../lib/session';
import { getItem, removeItem, setItem } from '../../lib/storage';
import { C, S } from '../../lib/theme';

const labels = {
  ank: 'Single Ank', jodi: 'Jodi', single: 'Single Panna', double: 'Double Panna', triple: 'Triple Panna',
  sp_motor: 'SP Motor', dp_motor: 'DP Motor',
  half_open: 'Half Sangam · Open Ank', half_close: 'Half Sangam · Close Ank', full: 'Full Sangam',
};
const kinds = { top_up: 'Points added', upi_credit: 'UPI top-up approved', adjustment: 'Admin adjustment', entry: 'Entry cost', win: 'Win credit', reversal: 'Win reversal', refund: 'Entry refund' };

function AddPoints({ userId, onAdded }) {
  const { token } = useSession();
  const storageKey = `wallet-top-up-${userId}`;
  const [amount, setAmount] = useState('');
  const [pending, setPending] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const submitting = useRef(false);

  useEffect(() => {
    let mounted = true;
    getItem(storageKey).then((saved) => {
      if (!mounted) return;
      try { setPending(saved ? JSON.parse(saved) : null); } catch { setPending(null); }
      setReady(true);
    });
    return () => { mounted = false; };
  }, [storageKey]);

  const points = Number(amount);
  const validAmount = /^\d+$/.test(amount) && Number.isSafeInteger(points) && points >= 1 && points <= 1_000_000_000;
  const selectAmount = (next) => { setAmount(next); setError(''); setMessage(''); };

  const submit = async () => {
    if (submitting.current || !ready || (!pending && !validAmount)) return;
    const body = pending || {
      points,
      requestId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`,
    };
    submitting.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    setPending(body);
    try {
      await setItem(storageKey, JSON.stringify(body));
      const added = await api('/play/wallet/top-up', { method: 'POST', body, token });
      await removeItem(storageKey);
      setPending(null);
      setAmount('');
      setMessage(`Added ${added.points.toLocaleString()} demo points.`);
      await onAdded();
    } catch (failure) {
      if (failure.status >= 400 && failure.status < 500 && failure.status !== 401 && failure.status !== 429) {
        await removeItem(storageKey);
        setPending(null);
      }
      setError(failure.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 10 }}>
      <Txt w="bold">Add demo points</Txt>
      {pending ? (
        <Txt size={S.sm}>Pending addition of {pending.points.toLocaleString()} points.</Txt>
      ) : (
        <PointAmountFields amount={amount} onChange={selectAmount} disabled={!ready || busy} maxPoints={1_000_000_000} />
      )}
      <ErrorText>{error || (amount && !validAmount ? 'Enter a whole number from 1 to 1,000,000,000.' : '')}</ErrorText>
      {!!message && <Txt w="semibold" size={S.sm} accessibilityLiveRegion="polite">{message}</Txt>}
      <Btn title={pending ? 'Check or retry addition' : 'Add points'} onPress={submit} loading={busy} disabled={!ready || (!pending && !validAmount)} />
    </Card>
  );
}

export default function Wallet() {
  const { user } = useSession();
  const [tab, setTab] = useState('ledger');
  const wallet = useApi('/play/wallet', { pollMs: 30_000 });
  const entries = useApi('/play/entries', { pollMs: 30_000 });
  const upi = useApi('/play/wallet/upi', { pollMs: 30_000 });
  const [older, setOlder] = useState(null);
  const [pageError, setPageError] = useState('');
  const [paging, setPaging] = useState(false);
  const selected = tab === 'ledger' ? wallet : entries;
  const cursor = older ? older.next : selected.data?.next;
  const rows = [...new Map([...(selected.data?.rows || []), ...(older?.rows || [])].map((row) => [row._id, row])).values()];
  const refresh = () => { setOlder(null); setPageError(''); return Promise.all([wallet.pull(), entries.pull(), upi.pull()]); };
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
      <Header plain title="Practice Wallet" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={wallet.refreshing || entries.refreshing || upi.refreshing} onRefresh={refresh} tintColor={C.orange} />}>
        <Card>
          <Txt color={C.muted}>{upi.data?.enabled ? 'Point balance' : 'Demo point balance'}</Txt>
          <Txt w="black" size={S.xl}>{wallet.data ? wallet.data.balance.toLocaleString() : '—'}</Txt>
          <Txt size={S.sm} color={C.muted}>{upi.data?.enabled ? 'UPI top-ups appear in your balance after review.' : 'Free demo points have no cash value and cannot be withdrawn.'}</Txt>
        </Card>
        {user?.id && (upi.data?.enabled === false || (!upi.data && !!upi.error))
          && <AddPoints key={user.id} userId={user.id} onAdded={wallet.reload} />}
        {user?.id && !!(upi.data?.enabled || upi.data?.orders?.length)
          && <UpiTopUps key={user.id} userId={user.id} data={upi.data} onChanged={() => Promise.all([upi.reload(), wallet.reload()])} />}
        {__DEV__ && <UpiResultPreview />}
        <Btn kind="outline" title="Browse markets" onPress={() => router.navigate('/home')} />
        <Segmented options={[[ 'ledger', 'Transactions' ], [ 'entries', 'Game history' ]]} value={tab} onChange={(value) => { if (!paging && value !== tab) { setTab(value); setOlder(null); setPageError(''); } }} />
        <StateView loading={selected.loading && !selected.data} error={selected.error} onRetry={refresh} empty={selected.data && !rows.length ? 'No activity yet.' : undefined} />
        {rows.map((row) => (
          <Card key={row._id}>
            <Txt w="bold">{tab === 'ledger' ? kinds[row.kind] : row.marketName}</Txt>
            <Txt size={S.sm}>{tab === 'ledger'
              ? `${row.delta > 0 ? '+' : ''}${row.delta} pts · Balance ${row.balance} · ${row.reason}`
              : `${labels[row.game]} · ${row.half === 'both' ? 'Open + Close' : row.half} · ${row.value} · ${row.date}`}</Txt>
            {tab === 'entries' && !!row.coverage?.length && <Txt size={S.sm}>
              {row.coverage.length} Pannas{row.status === 'won' && row.winningPick ? ` · Winning Panna ${row.winningPick}` : ''}
            </Txt>}
            <Txt size={S.sm} color={C.muted}>{tab === 'ledger' ? new Date(row.createdAt).toLocaleString() : `${row.status} · Cost ${row.cost} pts${row.status === 'won' ? ` · Credit ${row.credited} pts` : ''}${row.status === 'void' ? ' · Refunded' : ''}`}</Txt>
          </Card>
        ))}
        <ErrorText>{pageError}</ErrorText>
        {!!cursor && <Btn kind="outline" title="Load older activity" onPress={more} loading={paging} />}
      </ScrollView>
    </View>
  );
}
