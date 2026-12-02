import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Btn, Card, Chips, ErrorText, Field, Header, Segmented, StateView, Txt } from '../../../components/ui';
import { api } from '../../../lib/api';
import { fmt12, fmtDay, fmtLong, useApi } from '../../../lib/format';
import { useSession } from '../../../lib/session';
import { getItem, removeItem, setItem } from '../../../lib/storage';
import { C, S } from '../../../lib/theme';

const gameHelp = {
  ank: 'Choose one digit (0–9).',
  jodi: 'Choose two digits in Open–Close order. Leading zeroes count.',
  single: 'Enter three different digits in order, with zero last. Example 128 or 190.',
  double: 'Enter three ordered digits with exactly one repeated pair. Example 550.',
  triple: 'Enter three identical digits. Example 777 or 000.',
  half_open: 'Enter Open Ank followed by Close Panna. Example 6550 means 6 + 550.',
  half_close: 'Enter Open Panna followed by Close Ank. Example 1230 means 123 + 0.',
  full: 'Enter Open Panna followed by Close Panna. Example 123550 means 123 + 550.',
};

export default function Practice() {
  const { id } = useLocalSearchParams();
  const { user } = useSession();
  const key = `play-${user?.id}-${id}`;
  const offer = useApi(`/play/markets/${id}`, { pollMs: 15_000 });
  const wallet = useApi('/play/wallet', { pollMs: 30_000 });
  const [game, setGame] = useState('ank');
  const [half, setHalf] = useState('open');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(null);
  const [restoredKey, setRestoredKey] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  useEffect(() => {
    let current = true;
    getItem(key).then((saved) => {
      if (!current) return;
      try { setPending(saved ? JSON.parse(saved) : null); } catch { setPending(null); }
      setRestoredKey(key);
    });
    return () => { current = false; };
  }, [key]);

  const data = offer.data;
  const rule = data?.games[game];
  const session = game === 'jodi' || rule?.paired ? 'both' : half;
  const submit = async () => {
    if (sending.current) return;
    const body = pending || {
      marketId: id, date: data.date, game, half: session, value,
      requestId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`,
    };
    sending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    setPending(body);
    await setItem(key, JSON.stringify(body));
    try {
      const entry = await api('/play/entries', { method: 'POST', body });
      await removeItem(key);
      setPending(null);
      setValue('');
      setMessage(`Entry recorded for ${body.value}. Cost ${entry.cost} pts.`);
      await Promise.all([wallet.reload(), offer.reload()]);
    } catch (failure) {
      if (failure.status >= 400 && failure.status < 500 && failure.status !== 429 && failure.status !== 401) {
        await removeItem(key);
        setPending(null);
      }
      setError(failure.message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title={data?.name || 'Practice'} right={<Btn title="Wallet" kind="outline" small onPress={() => router.push('/wallet')} />} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>
        <ErrorText>{error}</ErrorText>
        {!!message && <Txt w="semibold">{message}</Txt>}
        {pending && restoredKey === key && <Card><Txt>Check your entry for {pending.value} on {pending.date}. Retrying will use the same entry ID.</Txt><Btn title="Check or retry entry" loading={busy} onPress={submit} /></Card>}
        <StateView loading={offer.loading && !data} error={offer.error || wallet.error} onRetry={() => { offer.reload(); wallet.reload(); }} />
        {data && !pending && (
          <Card style={{ gap: 12 }}>
            <Txt w="bold">Round {fmtLong(data.date)}</Txt>
            <Txt size={S.sm} color={C.muted}>Open cutoff {fmt12(data.openTime)} · Close cutoff {fmt12(data.closeTime)}{data.closeDate && data.closeDate !== data.date ? ` on ${fmtDay(data.closeDate)}` : ''}</Txt>
            <Txt w="semibold">Balance {wallet.data?.balance ?? '—'} pts</Txt>
            <Chips options={Object.entries(data.games).map(([key, mode]) => [key, mode.label])} value={game} onChange={(next) => { setGame(next); setValue(''); setError(''); }} />
            {session !== 'both' && <Segmented options={[[ 'open', 'Open' ], [ 'close', 'Close' ]]} value={half} onChange={setHalf} />}
            <Txt size={S.sm}>{gameHelp[game]}</Txt>
            <Field value={value} onChangeText={(text) => setValue(text.replace(/\D/g, '').slice(0, rule.digits))} keyboardType="number-pad" placeholder="Your selection" maxLength={rule.digits} accessibilityLabel="Your selection" />
            <Txt size={S.sm}>Cost {data.cost} pts · Match credit {rule.award} pts{wallet.data ? ` · After entry ${wallet.data.balance - data.cost} pts` : ''}</Txt>
            <Btn title={data[session] ? `Confirm entry · ${data.cost} pts` : 'Session closed'} loading={busy} disabled={restoredKey !== key || !data[session] || !wallet.data || wallet.data.balance < data.cost || value.length !== rule.digits} onPress={submit} />
            {wallet.data && wallet.data.balance < data.cost && <Txt size={S.sm}>Insufficient demo points.</Txt>}
          </Card>
        )}
      </ScrollView>
    </View>
  );
}
