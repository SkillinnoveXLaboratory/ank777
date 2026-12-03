import { useState } from 'react';
import { api } from '../api';
import { Badge, Card, Empty, Field, Loading, Modal, useAction, useLoad } from '../ui';

const amountLabel = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const timestamp = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const returns = {
  SUCCESS: 'Reported success', FAILURE: 'Reported failure', SUBMITTED: 'Reported pending', RESULT_CANCELED: 'Closed without confirmation',
};
const reviewLabels = { pending: 'Pending verification', approved: 'Approved', no_deposit: 'No deposit found' };

export default function UpiReview() {
  const [filter, setFilter] = useState({ status: 'pending', before: '' });
  return (
    <Card title="UPI top-ups" actions={<label className="field">
      <span>Show</span>
      <select value={filter.status} onChange={(event) => setFilter({ status: event.target.value, before: '' })}>
        {Object.entries(reviewLabels).map(([state, label]) => <option key={state} value={state}>{label}</option>)}
      </select>
    </label>}>
      <ReviewPage key={`${filter.status}:${filter.before}`} {...filter}
        onPage={(before) => setFilter({ ...filter, before })} />
    </Card>
  );
}

function ReviewPage({ status, before, onPage }) {
  const { data, loading, error, reload } = useLoad(() => api(`/admin/bank/top-ups?status=${status}&before=${before}`));
  const [selected, setSelected] = useState(null);
  const [run, busy] = useAction();
  const changeReview = async (order, state) => {
    if (busy || loading) return;
    const updated = await run(() => api(`/admin/bank/top-ups/${order.id}/review`, {
      method: 'PUT', body: { state },
    }), state === 'no_deposit' ? 'Marked no deposit found' : 'Top-up reopened');
    if (updated) await reload();
  };
  return (
    <>
      <Loading loading={loading && !data} error={error} retry={reload} />
      {data && (
        <>
          <div className="actions">
            <Badge tone={data.available ? 'green' : 'amber'}>{data.available ? 'Checkout available' : 'Checkout inactive'}</Badge>
            <button className="btn ghost sm" disabled={loading || busy} onClick={reload}>Refresh</button>
          </div>
          {data.orders.length === 0 ? <Empty>No top-ups with this review status.</Empty> : (
            <div style={{ overflowX: 'auto' }}>
              <table className="table">
                <thead><tr><th>User and order</th><th>Amount due</th><th>Android activity</th><th>Review</th></tr></thead>
                <tbody>{data.orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <b>{order.user?.name || 'User'}</b>
                      {order.user?.phone && (
                        <div><a className="top-up-phone" href={`tel:${order.user.phone}`} aria-label={`Call ${order.user.name || order.user.phone}`}>{order.user.phone}</a></div>
                      )}
                      <small className="mono">{order.id}</small>
                      <div className="muted">{timestamp.format(new Date(order.createdAt))}</div>
                    </td>
                    <td>{amountLabel.format(order.expectedPaise / 100)} · {order.points.toLocaleString()} pts<div className="muted">{order.upiId}</div></td>
                    <td>
                      {returns[order.reportedStatus] || 'Awaiting a return'}
                      {order.returnedAt && <div className="muted">{timestamp.format(new Date(order.returnedAt))}</div>}
                      {order.reportedReference && <div className="muted">Payment app reference {order.reportedReference}</div>}
                    </td>
                    <td>{order.approvedAt ? (
                      <>
                        <Badge tone="green">Credited</Badge>
                        <div>{timestamp.format(new Date(order.approvedAt))}</div>
                        <div>{order.bankReference}</div>
                      </>
                    ) : order.noDepositAt ? (
                      <>
                        <Badge tone="red">No deposit found</Badge>
                        <div className="muted">{timestamp.format(new Date(order.noDepositAt))}</div>
                        <button className="btn ghost sm" disabled={busy || loading} onClick={() => changeReview(order, 'pending')}>Reopen review</button>
                      </>
                    ) : (
                      <div className="actions">
                        <button className="btn ghost sm" disabled={busy || loading} onClick={() => setSelected(order)}>Verify deposit</button>
                        <button className="btn ghost sm" disabled={busy || loading} onClick={() => changeReview(order, 'no_deposit')}>No deposit found</button>
                      </div>
                    )}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <div className="actions">
            {before && <button className="btn ghost sm" onClick={() => onPage('')}>First page</button>}
            {data.next && <button className="btn ghost sm" onClick={() => onPage(data.next)}>Older top-ups</button>}
          </div>
        </>
      )}
      {selected && <Approve order={selected} onClose={() => setSelected(null)} onApproved={() => { setSelected(null); reload(); }} />}
    </>
  );
}

function Approve({ order, onClose, onApproved }) {
  const [amount, setAmount] = useState('');
  const [bankReference, setBankReference] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [run, busy] = useAction();
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
  const receivedPaise = parts ? Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0')) : 0;
  const matches = receivedPaise === order.expectedPaise;
  const submit = async (event) => {
    event.preventDefault();
    if (busy || !matches || !confirmed || !bankReference.trim()) return;
    const saved = await run(() => api(`/admin/bank/top-ups/${order.id}/approve`, {
      method: 'POST', body: { receivedPaise, bankReference },
    }), 'Deposit verified and points credited');
    if (saved) onApproved();
  };
  return (
    <Modal title="Verify UPI deposit" onClose={() => { if (!busy) onClose(); }}>
      <form className="form" onSubmit={submit}>
        <p>Match order <span className="mono">{order.id}</span> to a deposit of {amountLabel.format(order.expectedPaise / 100)} in the receiving bank account.</p>
        <Field label="Amount received (INR)">
          <input inputMode="decimal" required maxLength={16} value={amount} disabled={busy} onChange={(event) => setAmount(event.target.value)} />
        </Field>
        <Field label="Reference on the bank statement">
          <input required minLength={6} maxLength={80} value={bankReference} disabled={busy} onChange={(event) => setBankReference(event.target.value)} />
        </Field>
        <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => setConfirmed(event.target.checked)} /> I matched this bank deposit to this order.</label>
        <button className="btn primary" disabled={busy || !confirmed || !matches || !bankReference.trim()}>Approve and credit {order.points.toLocaleString()} points</button>
      </form>
    </Modal>
  );
}
