import { useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, History, Trash2, Upload } from 'lucide-react';
import { ankOf, api, fmtDate, fmtDateTime, fmtTime, isValidPanna, todayIST } from '../api';
import { formatScheduleIST, scheduleFromIST } from '../schedule';
import { Badge, Card, Empty, Field, Loading, Modal, Page, useAction, useLoad } from '../ui';

const shift = (date, n) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export default function Results() {
  const query = new URLSearchParams(window.location.hash.split('?')[1]);
  const linkedDate = query.get('date');
  const marketFilter = query.get('marketId');
  const [date, setDate] = useState(() => linkedDate && /^\d{4}-\d{2}-\d{2}$/.test(linkedDate) && linkedDate <= todayIST() ? linkedDate : todayIST());
  const { data, error, loading, reload } = useLoad(() => api(`/admin/results?date=${date}`), [date]);
  const [historyFor, setHistoryFor] = useState(null);
  const isToday = data && date === data.today;
  const rows = (data?.rows ?? []).filter((row) => !marketFilter || row.market.id === marketFilter);

  return (
    <Page title="Results" subtitle="Publish open and close results. The app updates instantly and users get a notification."
      actions={<div className="date-nav">
        <button className="icon-btn" onClick={() => setDate(shift(date, -1))} aria-label="Previous day"><ChevronLeft size={18} /></button>
        <input type="date" value={date} max={todayIST()} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button className="icon-btn" onClick={() => setDate(shift(date, 1))} disabled={date >= todayIST()} aria-label="Next day"><ChevronRight size={18} /></button>
      </div>}>
      {data && !isToday && <div className="note">Editing <b>{fmtDate(date)}</b>. Use the market’s start date for rounds that close after midnight.</div>}
      {marketFilter && <a className="btn ghost" href="#/results">Show all markets</a>}
      <Card>
        <Loading error={error} loading={loading && !data} retry={reload} />
        {data && !rows.length && <Empty>No markets match this view.</Empty>}
        {rows.length > 0 && (
          <table className="table results-table">
            <thead><tr><th>Market</th><th>Open result</th><th>Close result</th><th>Shown in app</th><th /></tr></thead>
            <tbody>{rows.map((row) => <ResultRow key={`${row.market.id}-${date}`} row={row} date={date} canSchedule={row.canSchedule ?? isToday} onSaved={reload} onHistory={() => setHistoryFor(row.market)} />)}</tbody>
          </table>
        )}
      </Card>
      {historyFor && <HistoryModal market={historyFor} onClose={() => setHistoryFor(null)} onChanged={reload} />}
    </Page>
  );
}

function HalfCell({ half, row, date, canSchedule, onSaved, disabled }) {
  const r = row.result;
  const current = r?.[`${half}Panna`];
  const live = r?.[`${half}Live`];
  const at = r?.[`${half}At`];
  const [value, setValue] = useState('');
  const [schedule, setSchedule] = useState('');
  const [showSched, setShowSched] = useState(false);
  const [run, busy] = useAction();
  const valid = isValidPanna(value);
  const publish = async () => {
    if (!valid || busy || (showSched && !schedule)) return;
    if (current && !window.confirm(`Change ${row.market.name} ${half} from ${current} to ${value}? Users will get a correction notice.`)) return;
    const ok = await run(async () => {
      const publishAt = showSched ? scheduleFromIST(schedule) : undefined;
      return api('/admin/results', { method: 'PUT', body: { marketId: row.market.id, date, half, panna: value, publishAt } });
    }, showSched ? `${half} result scheduled` : `${row.market.name} ${half} published`);
    if (ok) { setValue(''); setSchedule(''); setShowSched(false); onSaved(); }
  };
  const remove = () => window.confirm(`Remove ${row.market.name} ${half} result (${current})?`) && run(() => api(`/admin/results/${r.id}/${half}`, { method: 'DELETE' }).then(onSaved), 'Result removed');

  return (
    <td>
      {current && (
        <div className="current">
          <span className="mono big">{current}-{ankOf(current)}</span>
          {live ? <Badge tone="green">Live</Badge> : <Badge tone="blue"><Clock size={12} /> {formatScheduleIST(at)}</Badge>}
          <button className="icon-btn danger sm" title="Remove" onClick={remove} disabled={half === 'open' && !!r?.closePanna}><Trash2 size={14} /></button>
        </div>
      )}
      {!disabled && (
        <div className="publish">
          <input className={`panna ${value && !valid ? 'bad' : ''}`} value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder={current ? 'Edit' : 'Panna'} inputMode="numeric" onKeyDown={(e) => e.key === 'Enter' && valid && publish()} />
          <span className="ank">{valid ? ankOf(value) : '–'}</span>
          <button className="btn primary sm" disabled={!valid || busy || (showSched && !schedule)} onClick={publish}>{showSched ? 'Schedule' : current ? 'Update' : 'Publish'}</button>
          {canSchedule && <button type="button" className={`icon-btn sm ${showSched ? 'on' : ''}`} title="Schedule for later" onClick={() => { setShowSched(!showSched); setSchedule(''); }}><Clock size={14} /></button>}
        </div>
      )}
      {!disabled && showSched && <label className="field"><span>Publish at (IST)</span><input type="datetime-local" className="sched" value={schedule} onChange={(e) => setSchedule(e.target.value)} /></label>}
      {value && !valid && <small className="err">3 digits ascending, 0 counts as 10 (e.g. 128, 190)</small>}
    </td>
  );
}

function ResultRow({ row, date, canSchedule, onSaved, onHistory }) {
  const r = row.result;
  return (
    <tr className={row.market.active ? '' : 'dim'}>
      <td><b>{row.market.name}</b><small className="block muted">{fmtTime(row.market.openTime)} – {fmtTime(row.market.closeTime)}{!row.market.active && ' · hidden'}</small></td>
      <HalfCell half="open" row={row} date={date} canSchedule={canSchedule} onSaved={onSaved} />
      <HalfCell half="close" row={row} date={date} canSchedule={canSchedule} onSaved={onSaved} disabled={!r?.openPanna} />
      <td className="mono big">{r?.text || '***-**-***'}</td>
      <td><button className="icon-btn" title="History & import" onClick={onHistory}><History size={16} /></button></td>
    </tr>
  );
}

function HistoryModal({ market, onClose, onChanged }) {
  const { data, error, loading, reload } = useLoad(() => api(`/admin/results/history?marketId=${market.id}&limit=120`), [market.id]);
  const [rows, setRows] = useState('');
  const [report, setReport] = useState(null);
  const [run, busy] = useAction();
  const importRows = async () => {
    const r = await run(() => api('/admin/results/import', { method: 'POST', body: { marketId: market.id, rows } }));
    if (r) { setReport(r); if (r.added) { setRows(''); reload(); onChanged(); } }
  };
  return (
    <Modal title={`${market.name} — history`} onClose={onClose} wide>
      <div className="grid-2 tight">
        <div>
          <h3 className="sub">Last results</h3>
          <Loading error={error} loading={loading && !data} retry={reload} />
          <div className="history-list">
            {data?.rows.map((x) => (
              <div key={x.id} className="list-row">
                <b>{fmtDate(x.date)}</b>
                <span className="mono">{x.openPanna || '***'}-{x.openAnk ?? '*'}{x.closeAnk ?? '*'}-{x.closePanna || '***'}</span>
                <small className="muted">{x.history?.at(-1)?.action || ''}</small>
              </div>
            ))}
            {data && !data.rows.length && <Empty>No results yet.</Empty>}
          </div>
        </div>
        <div>
          <h3 className="sub">Import past results</h3>
          <Field label="One result per line" hint="Format: YYYY-MM-DD,123-45-678 — past dates only, existing days are skipped.">
            <textarea rows={10} value={rows} onChange={(e) => setRows(e.target.value)} placeholder={'2026-11-01,128-10-569\n2026-11-02,237-29-135'} />
          </Field>
          <button className="btn primary" disabled={!rows.trim() || busy} onClick={importRows}><Upload size={16} /> Import</button>
          {report && <div className="note">Added {report.added}, skipped {report.skipped}.{report.errors.length > 0 && <ul>{report.errors.map((e) => <li key={e}>{e}</li>)}</ul>}</div>}
        </div>
      </div>
    </Modal>
  );
}
