import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Btn, Card, ErrorText, Header, Segmented, StateView, Txt } from '../../../components/ui';
import { PracticeGameGrid, PracticeNumberPicker } from '../../../components/PracticePicker';
import { api } from '../../../lib/api';
import { fmt12, fmtDay, fmtLong, nextPracticeLabel, practiceEntryLabel, useApi } from '../../../lib/format';
import { useSession } from '../../../lib/session';
import { getItem, removeItem, setItem } from '../../../lib/storage';
import { C, S } from '../../../lib/theme';

const gameHelp = {
  ank: 'Choose one digit (0–9).',
  jodi: 'Choose two digits in Open–Close order. Leading zeroes count.',
  single: 'Enter three different digits in order, with zero last. Example 128 or 190.',
  double: 'Enter three ordered digits with exactly one repeated pair. Example 550.',
  triple: 'Enter three identical digits. Example 777 or 000.',
  sp_motor: 'Choose at least three different digits to generate Single Pannas.',
  dp_motor: 'Choose at least two different digits to generate Double Pannas.',
  half_open: 'Enter Open Ank followed by Close Panna. Example 6550 means 6 + 550.',
  half_close: 'Enter Open Panna followed by Close Ank. Example 1230 means 123 + 0.',
  full: 'Enter Open Panna followed by Close Panna. Example 123550 means 123 + 550.',
};

function validNumber(game, rule, value, pannas) {
  if (!rule || !/^\d+$/.test(value)) return false;
  if (rule.motor) return value.length >= rule.minDigits && value.length <= rule.digits && new Set(value).size === value.length;
  if (value.length !== rule.digits) return false;
  if (!pannas) return true;
  if (rule.distinct) return pannas[game].includes(value);
  const isPanna = (number) => Object.values(pannas).some((type) => type.includes(number));
  if (game === 'half_open') return isPanna(value.slice(1));
  if (game === 'half_close') return isPanna(value.slice(0, 3));
  if (game === 'full') return isPanna(value.slice(0, 3)) && isPanna(value.slice(3));
  return true;
}

export default function Practice() {
  const { id } = useLocalSearchParams();
  const { user, token } = useSession();
  const key = `play-${user?.id}-${id}`;
  const offer = useApi(`/play/markets/${id}`, { pollMs: 15_000 });
  const wallet = useApi('/play/wallet', { pollMs: 30_000 });
  const [game, setGame] = useState('ank');
  const [selection, setSelection] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(null);
  const [restoredKey, setRestoredKey] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const scroll = useRef(null);
  const pickerTop = useRef(null);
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
  const currentSelection = selection?.date === data?.date ? selection : null;
  const half = currentSelection?.half;
  const value = currentSelection?.value ?? '';
  const entriesOpen = !!(data?.open || data?.close);
  const rule = data?.games[game];
  const session = game === 'jodi' || rule?.paired ? 'both' : (half || (data?.close && !data?.open ? 'close' : 'open'));
  const valid = validNumber(game, rule, value, data?.pannas);
  const coverage = rule?.motor && valid ? data.pannas[rule.motor].filter((number) => [...number].every((digit) => value.includes(digit))) : [];
  const entryCost = rule?.motor ? data.cost * coverage.length : data?.cost;
  const canSubmit = restoredKey === key && data?.[session] && valid && entryCost > 0
    && !!wallet.data && wallet.data.balance >= entryCost;
  const changeValue = (next) => { setSelection({ date: data.date, half, value: next }); setError(''); setMessage(''); };
  const changeGame = (next) => { if (next !== game) { setGame(next); changeValue(''); } };
  const openPicker = (next) => {
    changeGame(next);
    if (pickerTop.current !== null) scroll.current?.scrollTo({ y: Math.max(0, pickerTop.current - 12), animated: true });
  };
  const submit = async () => {
    if (sending.current || restoredKey !== key || (!pending && !canSubmit)) return;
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
      const entry = await api('/play/entries', { method: 'POST', body, token });
      await removeItem(key);
      setPending(null);
      setSelection(null);
      setMessage(`Entry recorded for ${body.value}. Cost ${entry.cost} pts.`);
      await Promise.all([wallet.reload(), offer.reload()]);
    } catch (failure) {
      if (failure.status >= 400 && failure.status < 500 && failure.status !== 429 && failure.status !== 401) {
        await removeItem(key);
        setPending(null);
      }
      setError(failure.message);
      if (failure.status === 409) await offer.reload();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={data?.name || 'Practice'} right={<Btn title="Wallet" kind="outline" small onPress={() => router.push('/wallet')} />} />
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>
        <ErrorText>{error}</ErrorText>
        {!!message && <Txt w="semibold">{message}</Txt>}
        {pending && restoredKey === key && <Card><Txt>Check your entry for {pending.value} on {pending.date}. Retrying will use the same entry ID.</Txt><Btn title="Check or retry entry" loading={busy} onPress={submit} /></Card>}
        <StateView loading={offer.loading && !data} error={offer.error || wallet.error} onRetry={() => { offer.reload(); wallet.reload(); }} />
        {data && rule && !pending && (
          <Card style={{ gap: 6 }}>
            <Txt w="bold">Round {fmtLong(data.date)}</Txt>
            <Txt w="semibold" color={entriesOpen ? C.green : C.sub}>{practiceEntryLabel(data)}</Txt>
            <Txt size={S.sm} color={C.sub}>Open cutoff {fmt12(data.openTime)} · Close cutoff {fmt12(data.closeTime)}{data.closeDate && data.closeDate !== data.date ? ` on ${fmtDay(data.closeDate)}` : ''}</Txt>
            {!!data.nextRound && <Txt w="semibold" size={S.sm}>{nextPracticeLabel(data.nextRound)}</Txt>}
            <Txt w="semibold">Balance {wallet.data?.balance?.toLocaleString() ?? '—'} demo pts</Txt>
          </Card>
        )}
        {data && rule && entriesOpen && !pending && (
          <>
            <Txt w="bold" size={S.md}>Choose a game</Txt>
            <PracticeGameGrid games={data.games} selected={game} onChange={openPicker} />
            <View onLayout={(event) => { pickerTop.current = event.nativeEvent.layout.y; }}>
              <Card style={{ gap: 12 }}>
                <Txt w="bold" size={S.md}>{rule.label}</Txt>
                {session !== 'both' && <Segmented options={[[ 'open', 'Open' ], [ 'close', 'Close' ]]} value={session}
                  onChange={(next) => { setSelection({ date: data.date, half: next, value }); setError(''); }} />}
                {(game === 'half_open' || game === 'half_close') && (
                  <Segmented options={[[ 'half_open', 'Open Ank' ], [ 'half_close', 'Close Ank' ]]} value={game} onChange={changeGame} />
                )}
                <Txt size={S.sm}>{gameHelp[game]}</Txt>
                <PracticeNumberPicker key={`${data.date}:${game}`} game={game} rule={rule} value={value} onChange={changeValue} />
                {!!value && <Txt size={S.sm} w="semibold">Selection {value}</Txt>}
                {!!value && !valid && value.length >= (rule.minDigits ?? rule.digits) && (
                  <ErrorText>Enter a valid number for {rule.label}.</ErrorText>
                )}
                {rule.motor && !!coverage.length && <MotorPreview key={value} coverage={coverage} unitCost={data.cost} />}
                <Txt size={S.sm}>Match credit {rule.award.toLocaleString()} demo pts
                  {wallet.data && entryCost > 0 ? ` · After entry ${(wallet.data.balance - entryCost).toLocaleString()} pts` : ''}
                </Txt>
                <Btn title={!data[session] ? `${session === 'close' ? 'Close' : 'Open'} cutoff passed` : entryCost > 0 ? `Confirm entry · ${entryCost.toLocaleString()} pts` : 'Confirm entry'}
                  loading={busy} disabled={!canSubmit} onPress={submit} />
                {wallet.data && entryCost > wallet.data.balance && <Txt size={S.sm}>Insufficient demo points.</Txt>}
                <Txt size={S.xs} color={C.sub}>Administrators can review selections before choosing the practice result.</Txt>
              </Card>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function MotorPreview({ coverage, unitCost }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={{ gap: 6, padding: 12, borderRadius: 12, backgroundColor: C.amberSoft }}>
      <Txt w="semibold" size={S.sm}>{coverage.length} Pannas × {unitCost} demo pts</Txt>
      <Txt size={S.sm}>{(expanded ? coverage : coverage.slice(0, 12)).join(' · ')}</Txt>
      {coverage.length > 12 && <Btn title={expanded ? 'Show fewer' : 'Show all Pannas'} small kind="outline" onPress={() => setExpanded(!expanded)} />}
    </View>
  );
}
