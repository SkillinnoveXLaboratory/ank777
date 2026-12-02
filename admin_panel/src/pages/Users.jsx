import { useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { api, fmtDate, fmtDateTime } from '../api';
import { Badge, Card, Empty, Field, Loading, Modal, Page, Toggle, useAction, useLoad } from '../ui';

export default function Users() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api(`/admin/users?q=${encodeURIComponent(query)}&status=${status}&page=${page}`), [query, status, page]);
  const [open, setOpen] = useState(null);
  const [run] = useAction();
  const toggle = (u) => window.confirm(u.active ? `Disable ${u.name}? They will be logged out.` : `Enable ${u.name}?`) && run(() => api(`/admin/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } }).then(reload), u.active ? 'User disabled' : 'User enabled');

  return (
    <Page title="Users" subtitle={data ? `${data.total} account${data.total === 1 ? '' : 's'}` : ''}
      actions={<form className="search" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(q); }}>
        <Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or mobile" />
        <select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}><option value="">All</option><option value="active">Active</option><option value="disabled">Disabled</option></select>
      </form>}>
      <Card>
        <Loading error={error} loading={loading && !data} retry={reload} />
        {data && !data.items.length && <Empty>No users found.</Empty>}
        {data?.items.length > 0 && <>
          <table className="table">
            <thead><tr><th>User</th><th>Mobile</th><th>Joined</th><th>Last seen</th><th>Push</th><th>Status</th><th>Access</th></tr></thead>
            <tbody>
              {data.items.map((u) => (
                <tr key={u.id} className={u.active ? '' : 'dim'}>
                  <td><button className="link strong" onClick={() => setOpen(u.id)}>{u.name}</button>{u.email && <small className="block muted">{u.email}</small>}</td>
                  <td>+91 {u.phone}</td>
                  <td>{fmtDate(u.createdAt)}</td>
                  <td>{fmtDateTime(u.lastSeenAt)}</td>
                  <td>{u.devices ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</td>
                  <td>{u.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Disabled</Badge>}</td>
                  <td><Toggle checked={u.active} onChange={() => toggle(u)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pager">
            <button className="btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {data.page} of {data.pages}</span>
            <button className="btn ghost sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </>}
      </Card>
      {open && <UserDetail id={open} onClose={() => setOpen(null)} />}
    </Page>
  );
}

function UserDetail({ id, onClose }) {
  const { data, error, loading } = useLoad(() => api(`/admin/users/${id}`), [id]);
  const u = data?.user;
  return (
    <Modal title={u ? u.name : 'User'} onClose={onClose}>
      <Loading error={error} loading={loading} />
      {u && <>
        <dl className="details">
          <dt>Mobile</dt><dd>+91 {u.phone}</dd>
          <dt>Email</dt><dd>{u.email || '—'}</dd>
          <dt>Joined</dt><dd>{fmtDateTime(u.createdAt)}</dd>
          <dt>Last seen</dt><dd>{fmtDateTime(u.lastSeenAt)}</dd>
          <dt>Notifications</dt><dd>{['results', 'market', 'announce'].map((k) => <Badge key={k} tone={u.prefs?.[k] !== false ? 'green' : 'gray'}>{k}</Badge>)}</dd>
          <dt>Devices</dt><dd>{u.devices}</dd>
        </dl>
        <PointsControl id={id} />
        <h3 className="sub">Support requests</h3>
        {data.tickets.length ? data.tickets.map((t) => <div key={t._id} className="list-row"><div><b>{t.subject}</b><small>{t.message}</small>{t.reply && <small className="reply">↳ {t.reply}</small>}</div><Badge tone={t.status === 'open' ? 'red' : 'green'}>{t.status}</Badge></div>) : <p className="muted">None.</p>}
      </>}
    </Modal>
  );
}

function PointsControl({ id }) {
  const path = `/admin/practice/wallet/${id}`;
  const { data, loading, error, reload } = useLoad(() => api(path), [id]);
  const [run, busy] = useAction();
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const pending = useRef(null);
  const submit = async (event) => {
    event.preventDefault();
    if (busy || !Number.isInteger(Number(delta)) || !Number(delta) || !reason.trim()) return;
    const body = { delta: Number(delta), reason: reason.trim() };
    if (!pending.current || pending.current.delta !== body.delta || pending.current.reason !== body.reason) {
      pending.current = { ...body, requestId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}` };
    }
    const updated = await run(() => api(path, { method: 'POST', body: pending.current }), 'Points adjusted');
    if (updated) { pending.current = null; setDelta(''); setReason(''); reload(); }
  };
  return (
    <>
      <h3 className="sub">Practice wallet</h3>
      <Loading error={error} loading={loading && !data} retry={reload} />
      {data && <>
        <p><b>Balance {data.balance.toLocaleString()} pts</b></p>
        <form className="form" onSubmit={submit}>
          <div className="row-2">
            <Field label="Point adjustment" hint="Positive adds points. Negative removes points.">
              <input type="number" step="1" min="-100000" max="100000" required value={delta} disabled={busy} onChange={(e) => setDelta(e.target.value)} />
            </Field>
            <Field label="Reason"><input required maxLength={200} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} /></Field>
          </div>
          <button className="btn primary" disabled={busy || !Number(delta) || !reason.trim()}>{Number(delta) < 0 ? 'Remove points' : 'Add points'}</button>
        </form>
        <h4>Recent point activity</h4>
        {data.rows.slice(0, 15).map((row) => <div className="list-row" key={row._id}><div><b>{row.kind} · {row.delta > 0 ? '+' : ''}{row.delta} pts</b><small>{row.reason} · {fmtDateTime(row.createdAt)}</small></div><span>{row.balance} pts</span></div>)}
        {!data.rows.length && <p className="muted">No transactions yet.</p>}
      </>}
    </>
  );
}
