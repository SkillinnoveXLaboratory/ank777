import { useState } from 'react';
import { api } from '../api';
import { Badge, Card, Field, Loading, Page, useAction, useLoad } from '../ui';
import UpiReview from './UpiReview';

export default function Bank() {
  const upi = useLoad(() => api('/admin/bank'));
  const bank = useLoad(() => api('/admin/bank/account'));
  return (
    <Page title="Bank">
      <div className="stack">
        <Loading error={upi.error} loading={upi.loading} retry={upi.reload} />
        {upi.data && <MerchantDetails initialValues={upi.data} />}
        <Loading error={bank.error} loading={bank.loading} retry={bank.reload} />
        {bank.data && <BankAccount initialValues={bank.data} />}
        <UpiReview />
      </div>
    </Page>
  );
}

function MerchantDetails({ initialValues }) {
  const [merchant, setMerchant] = useState(initialValues);
  const [run, busy] = useAction();

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    const saved = await run(() => api('/admin/bank', { method: 'PUT', body: merchant }), 'Merchant details saved');
    if (saved) setMerchant(saved);
  };

  return (
    <Card title="Merchant UPI" actions={<Badge tone="amber">Verification required</Badge>}>
      <form onSubmit={save} className="form">
        <div className="row-2">
          <Field label="Merchant display name">
            <input required maxLength={80} value={merchant.merchantName} disabled={busy}
              onChange={(event) => setMerchant({ ...merchant, merchantName: event.target.value })} />
          </Field>
          <Field label="Merchant UPI ID">
            <input required maxLength={160} value={merchant.upiId} disabled={busy} placeholder="name@provider"
              autoCapitalize="none" spellCheck={false}
              onChange={(event) => {
                const upiId = event.target.value;
                setMerchant({ ...merchant, upiId, merchantCode: upiId.trim() === merchant.upiId.trim() ? merchant.merchantCode : '' });
              }} />
          </Field>
          <Field label="Merchant category code (MCC)" hint="Enter the four-digit code issued for this UPI ID if your provider requires it.">
            <input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} disabled={busy} value={merchant.merchantCode ?? ''}
              onChange={(event) => setMerchant({ ...merchant, merchantCode: event.target.value })} />
          </Field>
        </div>
        <p className="muted">Use the receiving UPI ID. New orders record the ID configured when checkout starts.</p>
        <div className="actions"><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save merchant details'}</button></div>
      </form>
    </Card>
  );
}

function BankAccount({ initialValues }) {
  const [details, setDetails] = useState({ ...initialValues, accountNumber: '' });
  const [run, busy] = useAction();
  const set = (key) => (event) => setDetails({ ...details, [key]: event.target.value });

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    const { accountHolder, bankName, ifsc, accountNumber } = details;
    const saved = await run(() => api('/admin/bank/account', {
      method: 'PUT', body: { accountHolder, bankName, ifsc, accountNumber },
    }), 'Bank account saved');
    if (saved) setDetails({ ...saved, accountNumber: '' });
  };

  return (
    <Card title="Bank account">
      <form onSubmit={save} className="form">
        <div className="row-2">
          <Field label="Account holder">
            <input required maxLength={120} value={details.accountHolder} disabled={busy} onChange={set('accountHolder')} />
          </Field>
          <Field label="Bank name">
            <input required maxLength={120} value={details.bankName} disabled={busy} onChange={set('bankName')} />
          </Field>
          <Field label="Account number" hint={details.accountLast4 ? `Saved account ends in ${details.accountLast4}. Leave empty to keep it.` : undefined}>
            <input required={!details.accountLast4} type="password" autoComplete="new-password" inputMode="numeric"
              minLength={5} maxLength={32} value={details.accountNumber} disabled={busy} onChange={set('accountNumber')} />
          </Field>
          <Field label="IFSC">
            <input required minLength={11} maxLength={11} autoCapitalize="characters" spellCheck={false}
              value={details.ifsc} disabled={busy} onChange={set('ifsc')} />
          </Field>
        </div>
        <div className="actions"><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save bank account'}</button></div>
      </form>
    </Card>
  );
}
