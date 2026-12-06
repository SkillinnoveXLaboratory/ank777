import { useCallback, useEffect, useRef, useState } from 'react';
import { requireOptionalNativeModule } from 'expo';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { getItem, removeItem, setItem } from '../lib/storage';
import { C, S } from '../lib/theme';
import { upiActivityReturn, upiStatusMessage } from '../lib/upi-result';
import PointAmountFields from './PointAmountFields';
import { Btn, Card, ErrorText, Txt } from './ui';

const newRequestId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
const upiApps = [
  ['Google Pay', 'com.google.android.apps.nbu.paisa.user'],
  ['PhonePe', 'com.phonepe.app'],
  ['Paytm', 'net.one97.paytm'],
  ['Other UPI app', null],
];

const rupees = (paise) => (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const pickerStyles = StyleSheet.create({
  backdrop: { flex: 1, padding: 24, backgroundColor: '#15110c66', justifyContent: 'center' },
  dialog: { backgroundColor: '#fff', borderRadius: 14, padding: 18, gap: 8, width: '100%', maxWidth: 440, alignSelf: 'center' },
});

export default function UpiTopUps({ userId, data, onChanged }) {
  const { token } = useSession();
  const key = `upi-return-${userId}`;
  const [amount, setAmount] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const sending = useRef(false);
  const draft = useRef(null);
  useEffect(() => {
    let mounted = true;
    getItem(key).then((saved) => {
      if (!mounted) return;
      try { setPending(saved ? JSON.parse(saved) : null); } catch { setPending(null); }
      setReady(true);
    });
    return () => { mounted = false; };
  }, [key]);

  const points = Number(amount);
  const valid = /^\d+$/.test(amount) && Number.isSafeInteger(points) && points > 0 && points <= data.maxPoints;
  const available = data.available && Platform.OS === 'android';
  const recordReturn = useCallback(async (record) => {
    setPending(record);
    await setItem(key, JSON.stringify(record));
    try {
      await api(`/play/wallet/upi/${record.id}/return`, { method: 'PUT', token, body: record.returned });
    } catch (failure) {
      if (failure.status === 400 || failure.status === 404) {
        await removeItem(key);
        setPending(null);
      }
      throw failure;
    }
    await removeItem(key);
    setPending(null);
    await onChanged();
  }, [key, onChanged, token]);

  const sendSavedReturn = useCallback(async (record) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      await recordReturn(record);
    } catch (failure) {
      setError(failure.message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }, [recordReturn]);

  useEffect(() => {
    if (!pending || !ready || busy) return undefined;
    const timer = setTimeout(() => sendSavedReturn(pending), 10_000);
    return () => clearTimeout(timer);
  }, [busy, pending, ready, sendSavedReturn]);

  const submit = async (label, packageName) => {
    if (sending.current || pending || !ready || !available || !valid) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const { startActivityAsync } = await import('expo-intent-launcher');
      if (draft.current?.points !== points) draft.current = { points, requestId: newRequestId() };
      const order = await api('/play/wallet/upi', { method: 'POST', token, body: draft.current });
      let result;
      try {
        if (packageName) {
          const launcher = requireOptionalNativeModule('AnkUpi');
          if (!launcher) {
            setError('Use a new Ank777 Android build to choose this app, or select Other UPI app.');
            return;
          }
          result = await launcher.startPayment(order.upiUrl, packageName);
        } else {
          result = await startActivityAsync('android.intent.action.VIEW', { data: order.upiUrl });
        }
      } catch {
        setError(`Could not open ${label}. Try another installed UPI app.`);
        return;
      }
      draft.current = null;
      setAmount('');
      setPickerOpen(false);
      await recordReturn({ id: order.id, returned: upiActivityReturn(result) });
    } catch (failure) {
      setError(failure.message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 10 }}>
      <Txt w="bold">UPI top-up</Txt>
      {data.pendingPoints > 0 && (
        <View style={{ padding: 10, borderRadius: 12, backgroundColor: C.amberSoft }}>
          <Txt w="semibold" size={S.sm}>{data.pendingPoints.toLocaleString()} points pending</Txt>
          <Txt size={S.xs} color={C.sub}>Available to use after the deposit is approved.</Txt>
        </View>
      )}
      {pending ? <Txt size={S.sm}>Send the recorded payment-app response to Admin.</Txt> : (
        <>
          {available && <PointAmountFields amount={amount} onChange={setAmount} disabled={!ready || busy} maxPoints={data.maxPoints} />}
          {data.enabled && <Txt size={S.sm} color={C.sub}>
            {available ? 'Points are credited after an admin verifies the deposit.'
              : 'UPI checkout is available on Android when the receiving account is configured.'}
          </Txt>}
        </>
      )}
      <ErrorText>{error || (amount && !valid ? `Enter a whole number up to ${data.maxPoints.toLocaleString()}.` : '')}</ErrorText>
      {(pending || available) && <Btn title={pending ? 'Retry sending activity' : valid ? `Pay ₹${rupees(points * 100)} by UPI` : 'Pay by UPI'}
        onPress={pending ? () => sendSavedReturn(pending) : () => { setError(''); setPickerOpen(true); }} loading={busy} disabled={!ready || (!pending && !valid)} />}
      <Modal visible={pickerOpen} transparent animationType="fade"
        onRequestClose={() => { if (!busy) setPickerOpen(false); }}>
        <View style={pickerStyles.backdrop}>
          <View style={pickerStyles.dialog} accessibilityViewIsModal>
            <Txt w="bold" size={S.md}>Choose a UPI app</Txt>
            <Txt size={S.sm} color={C.sub}>Amount ₹{rupees(points * 100)}</Txt>
            <ErrorText>{error}</ErrorText>
            {upiApps.map(([label, packageName]) => (
              <Btn key={label} title={label} kind="outline" disabled={busy} onPress={() => submit(label, packageName)} />
            ))}
            <Btn title="Cancel" kind="soft" disabled={busy} onPress={() => { setError(''); setPickerOpen(false); }} />
          </View>
        </View>
      </Modal>
      {data.orders.map((order) => (
        <View key={order.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 9 }}>
          <Txt w="semibold" size={S.sm}>₹{rupees(order.expectedPaise)} · {order.points.toLocaleString()} points</Txt>
          <Txt size={S.sm} color={C.sub}>
            {order.approvedAt ? 'Approved and credited' : order.noDepositAt ? 'No deposit found'
              : order.reportedStatus ? upiStatusMessage(order.reportedStatus) : 'Awaiting payment-app response'}
          </Txt>
          <Txt size={S.xs} color={C.sub}>Order {order.id}</Txt>
        </View>
      ))}
    </Card>
  );
}
