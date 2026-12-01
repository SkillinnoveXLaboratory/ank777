import { useState } from 'react';
import { Search } from 'lucide-react';
import { api, fmtDate, fmtDateTime } from '../api';
import { Badge, Card, Empty, Loading, Modal, Page, Toggle, useAction, useLoad } from '../ui';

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
        <h3 className="sub">Support requests</h3>
        {data.tickets.length ? data.tickets.map((t) => <div key={t._id} className="list-row"><div><b>{t.subject}</b><small>{t.message}</small>{t.reply && <small className="reply">↳ {t.reply}</small>}</div><Badge tone={t.status === 'open' ? 'red' : 'green'}>{t.status}</Badge></div>) : <p className="muted">None.</p>}
      </>}
    </Modal>
  );
}
