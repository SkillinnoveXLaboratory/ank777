import { useState } from 'react';
import { api, todayIST } from '../api';
import { Card, Empty, Field, Loading, Page, useAction, useLoad } from '../ui';

const names = {
  ank: 'Single Ank', jodi: 'Jodi', single: 'Single Panna', double: 'Double Panna', triple: 'Triple Panna',
  half_open: 'Half Sangam · Open Ank', half_close: 'Half Sangam · Close Ank', full: 'Full Sangam',
};

export default function PracticeReport() {
  const markets = useLoad(() => api('/admin/markets'));
  const [marketId, setMarketId] = useState('');
  const [date, setDate] = useState(todayIST());
  const [reason, setReason] = useState('');
  const [run, busy] = useAction();
  const selection = `${marketId}:${date}`;
  const report = useLoad(() => marketId
    ? api(`/admin/practice/report?marketId=${marketId}&date=${date}`).then((data) => ({ ...data, selection }))
    : Promise.resolve(null), [marketId, date, selection]);
  const data = report.data?.selection === selection ? report.data : null;
  const voidSelected = async (event) => {
    event.preventDefault();
    if (!window.confirm(`Void round ${date} and reverse all related win credits?`)) return;
    const result = await run(() => api('/admin/practice/void', { method: 'POST', body: { marketId, date, reason } }), 'Round voided and entries refunded');
    if (result) { setReason(''); report.reload(); }
  };
  return (
    <Page title="Practice Report" subtitle="Selection counts and point totals are available after the round closes and settles.">
      <Card>
        <Loading loading={markets.loading} error={markets.error} retry={markets.reload} />
        <div className="row-2">
          <Field label="Market">
            <select value={marketId} onChange={(event) => { setMarketId(event.target.value); setReason(''); }} disabled={busy}>
              <option value="">Choose a market</option>
              {markets.data?.map((market) => <option key={market._id} value={market._id}>{market.name}</option>)}
            </select>
          </Field>
          <Field label="Round date">
            <input type="date" value={date} max={todayIST()} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} disabled={busy} />
          </Field>
        </div>
        {marketId && <button className="btn ghost" onClick={report.reload}>Refresh report</button>}
        <Loading loading={report.loading} error={report.error} retry={report.reload} />
        {data?.state === 'unavailable' && <Empty>No settled report is available for this round.</Empty>}
        {data?.rows.length > 0 && (
          <>
            {data.state === 'void' && <p className="muted">Voided round. Entry costs were refunded.</p>}
            <table className="table">
              <thead><tr><th>Game</th><th>Session</th><th>Number</th><th>Entries</th><th>Entry points</th><th>Win credits</th></tr></thead>
              <tbody>{data.rows.map(({ _id: key, count, points, credited }) => (
                <tr key={`${key.game}-${key.half}-${key.value}`}>
                  <td>{names[key.game]}</td><td>{key.half}</td><td>{key.value}</td><td>{count}</td><td>{points}</td><td>{credited}</td>
                </tr>
              ))}</tbody>
            </table>
          </>
        )}
      </Card>
      {marketId && data?.state !== 'void' && <Card title="Void and refund a round">
        <form className="form" onSubmit={voidSelected}>
          <Field label="Reason" hint="Voiding refunds all entry costs, reverses any win credits and closes the round permanently.">
            <input value={reason} required maxLength={200} disabled={busy} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <button className="btn" disabled={busy || !reason.trim()}>Void round</button>
        </form>
      </Card>}
    </Page>
  );
}
