import { useEffect, useState } from 'react';
import { api, todayIST } from '../api';
import { formatScheduleIST } from '../schedule';
import { Badge, Card, Empty, Field, Loading, Page, useAction, useLoad } from '../ui';

const names = {
  ank: 'Single Ank', jodi: 'Jodi', single: 'Single Panna', double: 'Double Panna', triple: 'Triple Panna',
  sp_motor: 'SP Motor', dp_motor: 'DP Motor', odd_even: 'Odd Even',
  half_open: 'Half Sangam · Open Ank', half_close: 'Half Sangam · Close Ank', full: 'Full Sangam',
};
const halves = { open: 'Open', close: 'Close', both: 'Open + Close' };
const roundStates = {
  open: 'Before close cutoff',
  closed_waiting_result: 'Closed · waiting for result',
  settling: 'Settling',
  settled: 'Settled',
  void: 'Voided · points refunded',
};

export default function PracticeReport() {
  const markets = useLoad(() => api('/admin/markets'));
  const [marketId, setMarketId] = useState('');
  const [date, setDate] = useState(todayIST());
  return (
    <Page title="Live Guessing" subtitle="See selections, unique players, and demo points as players enter a round.">
      <Card>
        <Loading loading={markets.loading} error={markets.error} retry={markets.reload} />
        <div className="row-2">
          <Field label="Market">
            <select value={marketId} onChange={(event) => setMarketId(event.target.value)}>
              <option value="">Choose a market</option>
              {markets.data?.map((market) => <option key={market._id} value={market._id}>{market.name}</option>)}
            </select>
          </Field>
          <Field label="Round date">
            <input type="date" value={date} max={todayIST()} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} />
          </Field>
        </div>
      </Card>
      {marketId && <RoundReport key={`${marketId}:${date}`} marketId={marketId} date={date} />}
    </Page>
  );
}

function RoundReport({ marketId, date }) {
  const { data, error, loading, reload } = useLoad(
    () => api(`/admin/practice/report?marketId=${marketId}&date=${date}`), [marketId, date],
  );
  const [reason, setReason] = useState('');
  const [game, setGame] = useState('');
  const [half, setHalf] = useState('');
  const [run, busy] = useAction();
  const state = data?.state;
  const allRows = data?.rows ?? [];
  const activeGames = [...new Set(allRows.map((row) => row._id.game))];
  const selectedGame = activeGames.includes(game) ? game : activeGames[0];
  const activeHalves = [...new Set(allRows.filter((row) => row._id.game === selectedGame).map((row) => row._id.half))];
  const selectedHalf = activeHalves.includes(half) ? half : activeHalves[0];
  const rows = allRows.filter((row) => row._id.game === selectedGame && row._id.half === selectedHalf);
  const entries = (data?.entries ?? []).filter((entry) => entry.game === selectedGame && entry.half === selectedHalf);
  const winningNumber = data?.winners?.[`${selectedGame}:${selectedHalf}`];

  useEffect(() => {
    if (loading || busy || state === 'void' || state === 'settled') return;
    const timer = setTimeout(reload, 15_000);
    return () => clearTimeout(timer);
  }, [loading, busy, reload, state]);

  const voidSelected = async (event) => {
    event.preventDefault();
    if (busy || !reason.trim() || !window.confirm(`Void round ${date} and reverse all related win credits?`)) return;
    const result = await run(() => api('/admin/practice/void', { method: 'POST', body: { marketId, date, reason } }), 'Round voided and entries refunded');
    if (result) { setReason(''); reload(); }
  };

  return (
    <>
      <Card title="Selections by number" actions={<button className="btn ghost" onClick={reload} disabled={loading || busy}>Refresh report</button>}>
        <Loading loading={loading && !data} error={error} retry={reload} />
        {state === 'empty' && <Empty>No entries for this market and date.</Empty>}
        {state === 'unavailable' && <Empty>The server is still using the settled-only report.</Empty>}
        {data?.rows.length > 0 && (
          <>
            <p>
              <Badge tone={state === 'settled' ? 'green' : state === 'void' ? 'red' : 'amber'}>{roundStates[state] || state}</Badge>
              {data.totals && <> <b>{data.totals.players}</b> unique players · <b>{data.totals.count}</b> entries · <b>{data.totals.points.toLocaleString()}</b> points entered · <b>{data.totals.pending}</b> pending</>}
            </p>
            <div className="row-2">
              <Field label="Active game"><select value={selectedGame} onChange={(event) => { setGame(event.target.value); setHalf(''); }}>
                {activeGames.map((key) => <option key={key} value={key}>{names[key] || key}</option>)}
              </select></Field>
              <Field label="Session"><select value={selectedHalf} onChange={(event) => setHalf(event.target.value)}>
                {activeHalves.map((key) => <option key={key} value={key}>{halves[key]}</option>)}
              </select></Field>
            </div>
            <p className="muted">{entries.length} entries · {entries.reduce((sum, entry) => sum + entry.cost, 0).toLocaleString()} points in this game and session</p>
            <div className="report-note">
              <span>{winningNumber ? `Published winning number ${winningNumber}` : 'Entries settle against the published market result.'}</span>
              <a className="btn ghost sm" href={`#/results?marketId=${marketId}&date=${date}`}>Publish result</a>
            </div>
            <div className="report-scroll">
            <table className="table">
              <thead><tr><th>Rank</th><th>Number</th><th>Players</th><th>Entries</th><th>Points entered</th><th>Win credits</th><th>Result</th></tr></thead>
              <tbody>{rows.map(({ _id: key, players, count, points, credited }, rank) => (
                <tr key={`${key.game}-${key.half}-${key.value}`}>
                  <td>{rank + 1}</td><td className="mono">{key.value}</td>
                  <td>{players ?? '—'}</td><td>{count}</td><td>{points.toLocaleString()}</td><td>{credited.toLocaleString()}</td>
                  <td>{state === 'void' ? <Badge>Refunded</Badge> : winningNumber
                    ? <Badge tone={winningNumber === key.value ? 'green' : 'red'}>{winningNumber === key.value ? 'Passed' : 'Failed'}</Badge>
                    : <Badge tone="amber">Pending</Badge>}</td>
                </tr>
              ))}</tbody>
            </table>
            </div>
          </>
        )}
      </Card>
      {!!entries.length && (
        <Card>
          <details>
            <summary>View {entries.length} player entries</summary>
            <div className="report-scroll">
            <table className="table">
              <thead><tr><th>Player</th><th>Number</th><th>Points</th><th>Status</th><th>Entered at</th></tr></thead>
              <tbody>{entries.map((entry) => {
                const covered = !!entry.coverage?.length;
                const bulk = covered && !['sp_motor', 'dp_motor'].includes(entry.game);
                return (
                <tr key={entry._id}>
                  <td><b>{entry.player?.name || 'Player'}</b><br /><span className="muted">{entry.player?.phone || entry.userId}</span></td>
                  <td>
                    {bulk ? <span>{names[entry.game] || entry.game} Bulk</span> : <span className="mono">{entry.value}</span>}
                    {covered && <details>
                      <summary>{entry.coverage.length} {bulk ? 'picks' : 'Pannas'}</summary>
                      <div>{entry.coverage.join(', ')}</div>
                      {entry.status === 'won' && <div>Winning pick {entry.winningPick}</div>}
                    </details>}
                  </td>
                  <td>{entry.cost}</td><td><Badge>{entry.status}</Badge></td><td>{formatScheduleIST(entry.createdAt)}</td>
                </tr>
                );
              })}</tbody>
            </table>
            </div>
          </details>
        </Card>
      )}
      {data?.rows.length > 0 && state !== 'void' && <Card title="Void and refund a round">
        <form className="form" onSubmit={voidSelected}>
          <Field label="Reason" hint="Voiding refunds all entry costs, reverses any win credits and closes the round permanently.">
            <input value={reason} required maxLength={200} disabled={busy} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <button className="btn" disabled={busy || !reason.trim()}>Void round</button>
        </form>
      </Card>}
    </>
  );
}
