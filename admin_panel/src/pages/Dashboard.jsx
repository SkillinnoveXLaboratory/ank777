import { Bell, CheckCircle2, Clock3, LifeBuoy, Store, Users } from 'lucide-react';
import { api, fmtDateTime, fmtTime } from '../api';
import { Badge, Card, Loading, Page, useLoad } from '../ui';

const TONE = { upcoming: 'blue', running: 'green', closed: 'red', holiday: 'gray' };

export default function Dashboard({ go }) {
  const { data: d, error, loading, reload } = useLoad(() => api('/admin/dashboard'));
  return (
    <Page title="Dashboard" subtitle="Today at a glance" actions={<button className="btn ghost" onClick={reload}>Refresh</button>}>
      <Loading error={error} loading={loading && !d} retry={reload} />
      {d && <>
        <div className="stats">
          <Stat icon={Users} label="Registered users" value={d.users} sub={`${d.activeUsers} active · ${d.newUsers} new today`} tone="amber" />
          <Stat icon={Store} label="Active markets" value={d.markets} sub="Shown in the app" tone="blue" />
          <Stat icon={CheckCircle2} label="Declared today" value={d.declared} sub={`of ${d.markets} markets`} tone="green" />
          <Stat icon={Clock3} label="Results pending" value={d.pending} sub="Market time passed, not published" tone={d.pending ? 'red' : 'gray'} onClick={() => go('results')} />
          <Stat icon={LifeBuoy} label="Open support requests" value={d.openTickets} sub="Waiting for a reply" tone={d.openTickets ? 'red' : 'gray'} onClick={() => go('tickets')} />
          <Stat icon={Bell} label="Notifications today" value={d.sentToday} sub="Sent to users" tone="violet" />
        </div>
        <div className="grid-2">
          <Card title="Today's markets" actions={<button className="btn primary sm" onClick={() => go('results')}>Publish results</button>}>
            <table className="table">
              <thead><tr><th>Market</th><th>Time</th><th>Status</th><th>Result</th></tr></thead>
              <tbody>
                {d.board.map((m) => (
                  <tr key={m.id} className={m.pending ? 'warn-row' : ''}>
                    <td className="strong">{m.name}</td>
                    <td className="muted">{fmtTime(m.openTime)} – {fmtTime(m.closeTime)}</td>
                    <td><Badge tone={TONE[m.status]}>{m.status}</Badge>{m.pending && <Badge tone="red">needs result</Badge>}</td>
                    <td className="mono">{m.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <div className="stack">
            <Card title="Newest users" actions={<button className="btn ghost sm" onClick={() => go('users')}>All users</button>}>
              {d.recentUsers.length ? d.recentUsers.map((u) => (
                <div className="list-row" key={u.id}><span className="avatar">{u.name[0]}</span><div><b>{u.name}</b><small>+91 {u.phone}</small></div><small>{fmtDateTime(u.createdAt)}</small></div>
              )) : <p className="muted">No users yet.</p>}
            </Card>
            <Card title="Recent activity" actions={<button className="btn ghost sm" onClick={() => go('activity')}>Full log</button>}>
              {d.activity.length ? d.activity.map((a) => (
                <div className="list-row" key={a._id}><div><b>{a.action}</b><small>{a.target}{a.details ? ` · ${a.details}` : ''}</small></div><small>{fmtDateTime(a.createdAt)}</small></div>
              )) : <p className="muted">No activity yet.</p>}
            </Card>
          </div>
        </div>
      </>}
    </Page>
  );
}

function Stat({ icon: Icon, label, value, sub, tone, onClick }) {
  return (
    <button type="button" className={`stat ${tone} ${onClick ? 'click' : ''}`} onClick={onClick} disabled={!onClick}>
      <span className="stat-ic"><Icon size={20} /></span>
      <div><small>{label}</small><b>{value}</b><em>{sub}</em></div>
    </button>
  );
}
