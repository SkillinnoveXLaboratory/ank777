import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api, DAYS, fmtTime } from '../api';
import { Badge, Card, Empty, Field, Loading, Modal, Page, Toggle, useAction, useLoad } from '../ui';

const blank = { name: '', openTime: '10:00', closeTime: '11:00', days: [0, 1, 2, 3, 4, 5, 6], sortOrder: 0, active: true };

export default function Markets() {
  const { data, error, loading, reload } = useLoad(() => api('/admin/markets'));
  const [edit, setEdit] = useState(null);
  const [run] = useAction();
  const toggle = (m) => run(() => api(`/admin/markets/${m._id}`, { method: 'PATCH', body: { active: !m.active } }).then(reload), m.active ? `${m.name} hidden from app` : `${m.name} is live`);
  const remove = (m) => window.confirm(`Delete ${m.name}? Markets with results can only be deactivated.`) && run(() => api(`/admin/markets/${m._id}`, { method: 'DELETE' }).then(reload), 'Market deleted');

  return (
    <Page title="Markets" subtitle="Markets, timings and running days shown in the app" actions={<button className="btn primary" onClick={() => setEdit({ ...blank, sortOrder: (data?.length || 0) })}><Plus size={16} /> Add market</button>}>
      <Card>
        <Loading error={error} loading={loading && !data} retry={reload} />
        {data && !data.length && <Empty>No markets yet. Add your first market.</Empty>}
        {data?.length > 0 && (
          <table className="table">
            <thead><tr><th>#</th><th>Market</th><th>Open</th><th>Close</th><th>Runs on</th><th>Visible</th><th /></tr></thead>
            <tbody>
              {data.map((m) => (
                <tr key={m._id} className={m.active ? '' : 'dim'}>
                  <td className="muted">{m.sortOrder}</td>
                  <td className="strong">{m.name}</td>
                  <td className="nowrap">{fmtTime(m.openTime)}</td>
                  <td className="nowrap">{fmtTime(m.closeTime)}</td>
                  <td>{m.days.length === 7 ? <Badge tone="green">Every day</Badge> : m.days.map((d) => DAYS[d]).join(', ')}</td>
                  <td><Toggle checked={m.active} onChange={() => toggle(m)} /></td>
                  <td><div className="row-actions">
                    <button className="icon-btn" title="Edit" onClick={() => setEdit(m)}><Pencil size={16} /></button>
                    <button className="icon-btn danger" title="Delete" onClick={() => remove(m)}><Trash2 size={16} /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {edit && <MarketForm market={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </Page>
  );
}

function MarketForm({ market, onClose, onSaved }) {
  const [f, setF] = useState({ ...market });
  const [run, busy] = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const toggleDay = (d) => setF({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d].sort() });
  const save = async (e) => {
    e.preventDefault();
    const body = { name: f.name, openTime: f.openTime, closeTime: f.closeTime, days: f.days, sortOrder: Number(f.sortOrder), active: f.active, practice: !!f.practice };
    const ok = await run(() => (market._id ? api(`/admin/markets/${market._id}`, { method: 'PATCH', body }) : api('/admin/markets', { method: 'POST', body })), market._id ? 'Market updated' : 'Market added');
    if (ok) onSaved();
  };
  return (
    <Modal title={market._id ? `Edit ${market.name}` : 'Add market'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <Field label="Market name"><input value={f.name} onChange={set('name')} placeholder="e.g. KALYAN" required minLength={3} maxLength={40} /></Field>
        <div className="row-2">
          <Field label="Open time"><input type="time" value={f.openTime} onChange={set('openTime')} required /></Field>
          <Field label="Close time" hint="A time earlier than Open closes the next day."><input type="time" value={f.closeTime} onChange={set('closeTime')} required /></Field>
        </div>
        <Field label="Runs on" hint="On other days the app shows the market as a holiday.">
          <div className="day-pick">{DAYS.map((d, i) => <button type="button" key={d} className={f.days.includes(i) ? 'on' : ''} onClick={() => toggleDay(i)}>{d}</button>)}</div>
        </Field>
        <Field label="Practice games"><Toggle checked={!!f.practice} onChange={set('practice')} label={f.practice ? 'Enabled' : 'Disabled'} /></Field>
        <div className="row-2">
          <Field label="Display order" hint="Lower numbers appear first."><input type="number" value={f.sortOrder} onChange={set('sortOrder')} /></Field>
          <Field label="Visible in app"><Toggle checked={f.active} onChange={set('active')} label={f.active ? 'Visible' : 'Hidden'} /></Field>
        </div>
        <div className="modal-foot"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save market'}</button></div>
      </form>
    </Modal>
  );
}
