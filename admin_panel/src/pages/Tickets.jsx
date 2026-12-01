import { useState } from 'react';
import { api, fmtDateTime } from '../api';
import { Badge, Card, Empty, Loading, Page, useAction, useLoad } from '../ui';

const TONE = { open: 'red', answered: 'green', closed: 'gray' };

export default function Tickets() {
  const [status, setStatus] = useState('open');
  const { data, error, loading, reload } = useLoad(() => api(`/admin/tickets?status=${status}`), [status]);
  return (
    <Page title="Support requests" subtitle="Messages sent from the app's Support screen"
      actions={<div className="seg">{[['open', 'Open'], ['answered', 'Answered'], ['closed', 'Closed'], ['', 'All']].map(([k, l]) => <button key={l} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>)}</div>}>
      <Loading error={error} loading={loading && !data} retry={reload} />
      {data && !data.length && <Card><Empty>No {status || ''} requests.</Empty></Card>}
      <div className="tickets">{data?.map((t) => <TicketCard key={t._id} t={t} onSaved={reload} />)}</div>
    </Page>
  );
}

function TicketCard({ t, onSaved }) {
  const [reply, setReply] = useState(t.reply || '');
  const [run, busy] = useAction();
  const save = (body, msg) => run(() => api(`/admin/tickets/${t._id}`, { method: 'PATCH', body }).then(onSaved), msg);
  return (
    <Card className="ticket">
      <div className="ticket-head">
        <div><b>{t.subject}</b><small>{t.userId?.name || 'Deleted user'} · +91 {t.userId?.phone} · {fmtDateTime(t.createdAt)}</small></div>
        <Badge tone={TONE[t.status]}>{t.status}</Badge>
      </div>
      <p className="ticket-msg">{t.message}</p>
      <textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply — the user sees it in the app under Support → My requests" />
      <div className="row-actions">
        {t.status !== 'closed' && <button className="btn ghost sm" onClick={() => save({ status: 'closed' }, 'Closed')}>Close</button>}
        {t.status === 'closed' && <button className="btn ghost sm" onClick={() => save({ status: 'open' }, 'Reopened')}>Reopen</button>}
        <button className="btn primary sm" disabled={busy || reply.trim().length < 2 || reply === t.reply} onClick={() => save({ reply }, 'Reply sent')}>Send reply</button>
      </div>
    </Card>
  );
}
