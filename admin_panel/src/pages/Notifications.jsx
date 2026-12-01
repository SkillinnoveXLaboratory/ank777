import { useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { api, fmtDateTime } from '../api';
import { Badge, Card, Empty, Field, Loading, Page, useAction, useLoad } from '../ui';

const TYPES = { announce: ['Announcement', 'green'], market: ['Market update', 'blue'], result: ['Result', 'amber'] };

export default function Notifications() {
  const { data, error, loading, reload } = useLoad(() => api('/admin/notifications'));
  const [f, setF] = useState({ title: '', body: '', type: 'announce' });
  const [run, busy] = useAction();
  const send = async (e) => {
    e.preventDefault();
    if (!window.confirm('Send this notification to all users now?')) return;
    const ok = await run(() => api('/admin/notifications', { method: 'POST', body: f }), 'Notification sent');
    if (ok) { setF({ title: '', body: '', type: f.type }); reload(); }
  };
  const remove = (n) => window.confirm('Remove from the in-app list? (Push messages already delivered stay on phones.)') && run(() => api(`/admin/notifications/${n._id}`, { method: 'DELETE' }).then(reload), 'Removed');
  return (
    <Page title="Notifications" subtitle="Result notifications are sent automatically. Use this for announcements and market news.">
      <div className="grid-2">
        <Card title="Send a notification">
          <form className="form" onSubmit={send}>
            <Field label="Type"><div className="seg">{Object.entries(TYPES).filter(([k]) => k !== 'result').map(([k, [l]]) => <button type="button" key={k} className={f.type === k ? 'on' : ''} onClick={() => setF({ ...f, type: k })}>{l}</button>)}</div></Field>
            <Field label="Title"><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} required minLength={3} placeholder="e.g. Market holiday on Sunday" /></Field>
            <Field label="Message" hint={`${f.body.length}/500`}><textarea rows={4} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} maxLength={500} required minLength={3} /></Field>
            <div className="phone-preview"><b>{f.title || 'Title'}</b><span>{f.body || 'Your message appears here.'}</span></div>
            <button className="btn primary" disabled={busy}><Send size={16} /> Send to all users</button>
          </form>
        </Card>
        <Card title="Sent">
          <Loading error={error} loading={loading && !data} retry={reload} />
          {data && !data.length && <Empty>Nothing sent yet.</Empty>}
          <div className="history-list tall">
            {data?.map((n) => (
              <div className="list-row" key={n._id}>
                <div><b>{n.title}</b><small>{n.body}</small><small className="muted">{fmtDateTime(n.createdAt)} · {n.createdBy}{n.pushed ? ` · pushed to ${n.pushed}` : ''}</small></div>
                <Badge tone={TYPES[n.type][1]}>{TYPES[n.type][0]}</Badge>
                <button className="icon-btn danger sm" onClick={() => remove(n)} title="Remove"><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </Page>
  );
}
