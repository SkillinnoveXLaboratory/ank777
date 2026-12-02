import { useState } from 'react';
import { Clock, Trash2 } from 'lucide-react';
import { ankOf, api, fmtTime, isValidPanna, todayIST } from '../api';
import { formatScheduleIST, scheduleFromIST } from '../schedule';
import { Badge, Card, Empty, Loading, Page, useAction, useLoad } from '../ui';

export default function Slots({ go }) {
  const [kind, setKind] = useState('starline');
  const [date, setDate] = useState(todayIST());
  const { data, error, loading, reload } = useLoad(() => api(`/admin/slots?kind=${kind}&date=${date}`), [kind, date]);
  return (
    <Page title="Starline & Jackpot" subtitle="Hourly results. Change names, times or turn a game off in App Settings."
      actions={<><div className="seg">{['starline', 'jackpot'].map((k) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k === 'starline' ? 'Starline' : 'Jackpot'}</button>)}</div>
        <input type="date" value={date} max={todayIST()} onChange={(e) => e.target.value && setDate(e.target.value)} /></>}>
      <Card title={data?.name}>
        <Loading error={error} loading={loading && !data} retry={reload} />
        {data && !data.rows.length && <Empty>No time slots configured. <button className="btn ghost sm" onClick={() => go('settings')}>Add times in App Settings</button></Empty>}
        {data?.rows.length > 0 && (
          <div className="slot-grid">{data.rows.map((s) => <Slot key={s.time} slot={s} kind={kind} date={date} canSchedule={date === todayIST()} onSaved={reload} />)}</div>
        )}
      </Card>
    </Page>
  );
}

function Slot({ slot, kind, date, canSchedule, onSaved }) {
  const [value, setValue] = useState('');
  const [schedule, setSchedule] = useState('');
  const [run, busy] = useAction();
  const len = kind === 'starline' ? 3 : 2;
  const valid = kind === 'starline' ? isValidPanna(value) : /^\d{2}$/.test(value);
  const save = async () => {
    const ok = await run(async () => {
      const publishAt = schedule ? scheduleFromIST(schedule) : undefined;
      return api('/admin/slots', { method: 'PUT', body: { kind, date, time: slot.time, value, publishAt } });
    }, `${fmtTime(slot.time)} saved`);
    if (ok) { setValue(''); setSchedule(''); onSaved(); }
  };
  const remove = () => window.confirm(`Remove ${fmtTime(slot.time)} result?`) && run(() => api(`/admin/slots/${slot.id}`, { method: 'DELETE' }).then(onSaved), 'Removed');
  const shown = slot.value && (kind === 'starline' ? `${slot.value}-${ankOf(slot.value)}` : slot.value);
  return (
    <div className={`slot ${slot.value ? 'done' : ''}`}>
      <div className="slot-top"><b>{fmtTime(slot.time)}</b>{slot.value && (slot.live ? <Badge tone="green">Live</Badge> : <Badge tone="blue"><Clock size={12} /> {formatScheduleIST(slot.publishAt)}</Badge>)}</div>
      <div className="slot-val mono">{shown || (kind === 'starline' ? '***-*' : '**')}{slot.value && <button className="icon-btn danger sm" onClick={remove} title="Remove"><Trash2 size={14} /></button>}</div>
      <div className="publish">
        <input className={`panna ${value && !valid ? 'bad' : ''}`} value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, len))} placeholder={kind === 'starline' ? 'Panna' : 'Jodi'} inputMode="numeric" onKeyDown={(e) => e.key === 'Enter' && valid && save()} />
        <button className="btn primary sm" disabled={!valid || busy} onClick={save}>{slot.value ? 'Update' : 'Publish'}</button>
      </div>
      {canSchedule && <label className="field"><span>Optional publish time (IST)</span><input type="datetime-local" className="sched" value={schedule} onChange={(e) => setSchedule(e.target.value)} /></label>}
    </div>
  );
}
