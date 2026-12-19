import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Card, ErrorText, Field, Header, Segmented, StateView, Txt } from '../../../components/ui';
import { BulkNumberPicker, PracticeGameGrid, PracticeNumberPicker } from '../../../components/PracticePicker';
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
  odd_even: 'Choose whether the session’s Ank will be odd or even. Zero counts as even.',
  half_open: 'Enter Open Ank followed by Close Panna. Example 6550 means 6 + 550.',
  half_close: 'Enter Open Panna followed by Close Ank. Example 1230 means 123 + 0.',
  full: 'Enter Open Panna followed by Close Panna. Example 123550 means 123 + 550.',
};

function validNumber(game, rule, value, pannas) {
  if (!rule) return false;
  if (rule.choices) return rule.choices.includes(value);
  if (!/^\d+$/.test(value)) return false;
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
  const { id, game, mode } = useLocalSearchParams();
  const { user, token } = useSession();
  const insets = useSafeAreaInsets();
  const key = `play-${user?.id}-${id}`;
  const offer = useApi(`/play/markets/${id}`, { pollMs: 15_000 });
  const wallet = useApi('/play/wallet', { pollMs: 30_000 });
  const [pointsText, setPointsText] = useState('10');
  const [selection, setSelection] = useState(null);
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
  const currentSelection = selection?.date === data?.date ? selection : null;
  const half = currentSelection?.half;
  const value = currentSelection?.value ?? '';
  const values = currentSelection?.values ?? [];
  const entriesOpen = !!(data?.open || data?.close);
  const catalogue = data?.games;
  // The server release that introduced Jodi Bulk did not include its limit in the catalogue.
  const games = catalogue?.jodi && catalogue.jodi.bulkLimit === undefined
    ? { ...catalogue, jodi: { ...catalogue.jodi, bulkLimit: 100 } }
    : catalogue;
  const rule = games?.[game];
  const bulkRequested = mode === 'bulk';
  const bulk = bulkRequested && !!rule?.bulkLimit;
  const title = bulk ? `${rule.label} Bulk` : rule?.label || data?.name || 'Games';
  const session = game === 'jodi' || rule?.paired ? 'both' : (half || (data?.close && !data?.open ? 'close' : 'open'));
  const isValidPick = (number) => validNumber(game, rule, number, data?.pannas);
  const valid = bulk ? values.length >= 2 && values.length <= rule.bulkLimit && values.every(isValidPick) : isValidPick(value);
  const coverage = rule?.motor && valid ? data.pannas[rule.motor].filter((number) => [...number].every((digit) => value.includes(digit))) : [];
  const minPoints = data?.cost ?? 10;
  const maxPoints = data?.maxEntryPoints ?? 10_000;
  const points = Number(pointsText);
  const validPoints = /^\d+$/.test(pointsText) && Number.isSafeInteger(points) && points >= minPoints && points <= maxPoints;
  const pickCount = bulk ? values.length : rule?.motor ? coverage.length : 1;
  const entryCost = validPoints ? points * pickCount : 0;
  const award = rule && validPoints ? Math.floor(points * rule.award / minPoints) : 0;
  const canSubmit = restoredKey === key && data?.[session] && valid && entryCost > 0
    && !!wallet.data && wallet.data.balance >= entryCost;
  const changeValue = (next) => { setSelection({ date: data.date, half, value: next }); setError(''); setMessage(''); };
  const changeValues = (next) => { setSelection({ date: data.date, half, values: next }); setError(''); setMessage(''); };
  const changeGame = (next) => { if (next !== game) { changeValue(''); router.setParams({ game: next }); } };
  const openGame = (next, nextMode) => router.push({ pathname: '/play/[id]', params: { id, game: next, ...(nextMode ? { mode: nextMode } : {}) } });
  const submit = async () => {
    if (sending.current || restoredKey !== key || (!pending && !canSubmit)) return;
    const body = pending || {
      marketId: id, date: data.date, game, half: session, ...(bulk ? { values } : { value }), points, rate: rule.award,
      requestId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`,
    };
    sending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    setPending(body);
    try {
      await setItem(key, JSON.stringify(body));
      const entry = await api('/play/entries', { method: 'POST', body, token });
      await removeItem(key);
      setPending(null);
      setSelection(null);
      setMessage(`Entry recorded for ${body.values ? `${body.values.length} picks` : body.value}. Cost ${entry.cost.toLocaleString()} pts.`);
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

  const pointsLabel = bulk ? 'Points per pick' : 'Points per number';
  const pointsField = (
    <>
      <Txt w="semibold" size={S.sm}>{pointsLabel}</Txt>
      <Field value={pointsText} onChangeText={(next) => setPointsText(next.replace(/\D/g, '').slice(0, 5))}
        keyboardType="number-pad" accessibilityLabel={pointsLabel} placeholder={`Minimum ${minPoints}`} />
      {!!pointsText && !validPoints && <ErrorText>Enter {minPoints} to {maxPoints.toLocaleString()} whole points.</ErrorText>}
    </>
  );
  const moneyShort = wallet.data && entryCost > wallet.data.balance;
  const cutoffLabel = `${session === 'close' ? 'Close' : 'Open'} cutoff passed`;
  const sessionPicker = session !== 'both' && (
    <Segmented options={[[ 'open', 'Open' ], [ 'close', 'Close' ]]} value={session}
      onChange={(next) => { setSelection({ ...currentSelection, date: data.date, half: next }); setError(''); }} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header plain={!!rule && !bulk} title={title} subtitle={rule ? data.name : undefined} right={<Btn title="Wallet" kind="outline" small onPress={() => router.push('/wallet')} />} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, gap: 12 }}>
        <ErrorText>{error}</ErrorText>
        {!!message && <Txt w="semibold">{message}</Txt>}
        {pending && restoredKey === key && <Card><Txt>Check your entry for {pending.values ? `${pending.values.length} picks` : pending.value} on {pending.date}. Retrying will use the same entry ID.</Txt><Btn title="Check or retry entry" loading={busy} onPress={submit} /></Card>}
        <StateView loading={offer.loading && !data} error={offer.error || wallet.error} onRetry={() => { offer.reload(); wallet.reload(); }} />
        {data && !pending && !bulk && (
          <Card style={{ gap: 6 }}>
            <Txt w="semibold" color={entriesOpen ? C.green : C.sub}>{practiceEntryLabel(data)} · {fmtLong(data.date)}</Txt>
            <Txt size={S.sm} color={C.sub}>Open cutoff {fmt12(data.openTime)} · Close cutoff {fmt12(data.closeTime)}{data.closeDate && data.closeDate !== data.date ? ` on ${fmtDay(data.closeDate)}` : ''}</Txt>
            {!!data.nextRound && <Txt w="semibold" size={S.sm}>{nextPracticeLabel(data.nextRound)}</Txt>}
            <Txt w="semibold">Balance {wallet.data?.balance?.toLocaleString() ?? '—'} demo pts</Txt>
          </Card>
        )}
        {data && !rule && !pending && (
          <>
            <PracticeGameGrid games={games} onChange={openGame} />
            <Btn title="My bids for this market" kind="outline" onPress={() => router.push({ pathname: '/bids', params: { marketId: id } })} />
          </>
        )}
        {data && bulk && !pending && (
          <Card style={styles.bulkBoard}>
            <View style={styles.controls}>
              {session === 'both' ? <Txt size={S.sm}>Full result · Enter before Open</Txt> : sessionPicker}
              {pointsField}
              <Txt size={S.xs} color={C.sub}>{fmtLong(data.date)} · Balance {wallet.data?.balance?.toLocaleString() ?? '—'} demo pts</Txt>
              {!data[session] && <Txt size={S.xs} color={C.red}>{data.reason === 'cutoff' || !data.reason ? cutoffLabel : practiceEntryLabel(data)}</Txt>}
              {!!data.nextRound && <Txt size={S.xs}>{nextPracticeLabel(data.nextRound)}</Txt>}
            </View>
            <Txt size={S.sm}>Select at least two numbers.</Txt>
            <BulkNumberPicker key={`${data.date}:${game}`} game={game} rule={rule} values={values}
              onChange={changeValues} isValid={isValidPick} />
            {valid && validPoints && <Txt size={S.xs} color={C.sub}>Matching pick earns {award.toLocaleString()} demo pts.</Txt>}
            <Txt size={S.xs} color={C.sub}>Admins can see selections. Published results determine each entry’s outcome.</Txt>
          </Card>
        )}
        {data && rule && bulkRequested && !bulk && !pending && (
          <Card><Txt>The server needs an update to accept this bulk game.</Txt></Card>
        )}
        {data && rule && !bulkRequested && !pending && (
          <Card style={{ gap: 12 }}>
            {sessionPicker}
            {(game === 'half_open' || game === 'half_close') && (
              <Segmented options={[[ 'half_open', 'Open Ank' ], [ 'half_close', 'Close Ank' ]]} value={game} onChange={changeGame} />
            )}
            <Txt size={S.sm}>{gameHelp[game]}</Txt>
            <PracticeNumberPicker key={`${data.date}:${game}`} game={game} rule={rule} value={value} onChange={changeValue} />
            {pointsField}
            {!!value && !valid && value.length >= (rule.minDigits ?? rule.digits) && (
              <ErrorText>Enter a valid number for {rule.label}.</ErrorText>
            )}
            {rule.motor && validPoints && !!coverage.length && <MotorPreview key={value} coverage={coverage} unitCost={points} />}
            <Txt size={S.sm}>Potential win {award.toLocaleString()} demo pts
              {wallet.data && entryCost > 0 ? ` · After entry ${(wallet.data.balance - entryCost).toLocaleString()} pts` : ''}
            </Txt>
            <Btn title={!data[session] ? cutoffLabel : entryCost > 0 ? `Confirm entry · ${entryCost.toLocaleString()} pts` : 'Confirm entry'}
              loading={busy} disabled={!canSubmit} onPress={submit} />
            {moneyShort && <Txt size={S.sm}>Insufficient demo points.</Txt>}
            <Txt size={S.xs} color={C.sub}>Admins can see selections. Published results determine each entry’s outcome.</Txt>
          </Card>
        )}
      </ScrollView>
      {data && bulk && !pending && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {moneyShort && <ErrorText>Insufficient demo points.</ErrorText>}
          <View style={styles.footerRow}>
            <View style={styles.footerStat}><Txt size={S.xs} color={C.sub}>Picks</Txt><Txt w="semibold">{pickCount}</Txt></View>
            <View style={styles.footerStat}><Txt size={S.xs} color={C.sub}>Total pts</Txt><Txt w="semibold">{entryCost.toLocaleString()}</Txt></View>
            <Btn title="Submit" loading={busy} disabled={!canSubmit} onPress={submit} />
          </View>
        </View>
      )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  bulkBoard: { gap: 12 },
  controls: { gap: 8, paddingBottom: 10, borderBottomWidth: 1, borderColor: C.line },
  footer: { gap: 6, paddingHorizontal: 16, paddingTop: 9, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  footerStat: { flex: 1 },
});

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
