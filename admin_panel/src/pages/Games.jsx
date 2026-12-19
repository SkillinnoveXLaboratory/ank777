import { useState } from 'react';
import { api } from '../api';
import { Card, Empty, Field, Loading, Modal, Page, useAction, useLoad } from '../ui';

const gamesPath = '/admin/practice/games';

export default function Games() {
  const games = useLoad(() => api(gamesPath));
  const [game, setGame] = useState('ank');
  return (
    <Page title="Games" subtitle="Manage the number presets players see for each practice game. Valid custom entries are still available.">
      <Loading loading={games.loading} error={games.error} retry={games.reload} />
      {games.data && (
        <>
          <Card className="game-chooser">
            <Field label="Game">
              <select value={game} onChange={(event) => setGame(event.target.value)}>
                {Object.entries(games.data).map(([id, rule]) => <option value={id} key={id}>{rule.label}</option>)}
              </select>
            </Field>
          </Card>
          <GameRate key={`rate:${game}`} game={game} rule={games.data[game]} onSaved={games.reload} />
          {!games.data[game].choices && <GameNumbers key={game} game={game} rule={games.data[game]} />}
        </>
      )}
    </Page>
  );
}

function GameRate({ game, rule, onSaved }) {
  const [award, setAward] = useState('');
  const [run, busy] = useAction();
  const value = award || String(rule.award);
  const submit = async (event) => {
    event.preventDefault();
    const result = await run(() => api(`${gamesPath}/${game}/rate`, {
      method: 'PUT', body: { award: Number(value) },
    }), 'Game rate saved');
    if (result) { await onSaved(); setAward(''); }
  };
  return (
    <Card title="Game rate">
      <form onSubmit={submit} className="game-preset-search">
        <Field label="Win points per 10 entered" hint="New entries use this rate. Previously placed entries keep their original rate.">
          <input type="number" min="1" max="100000" step="1" required value={value}
            onChange={(event) => setAward(event.target.value)} />
        </Field>
        <button className="btn primary" disabled={busy || Number(value) === rule.award}>Save rate</button>
      </form>
    </Card>
  );
}

function GameNumbers({ game, rule }) {
  const [input, setInput] = useState('');
  const [filter, setFilter] = useState({ prefix: '', page: 1 });
  const search = (event) => {
    event.preventDefault();
    setFilter({ prefix: input, page: 1 });
  };
  return (
    <Card title={`${rule.label} presets`}>
      <form onSubmit={search} className="game-preset-search">
        <Field label="Number starts with">
          <input inputMode="numeric" value={input} maxLength={rule.digits}
            onChange={(event) => setInput(event.target.value.replace(/\D/g, ''))} placeholder="Enter digits to filter" />
        </Field>
        <button className="btn ghost">Search</button>
        {filter.prefix && <button type="button" className="btn ghost" onClick={() => { setInput(''); setFilter({ prefix: '', page: 1 }); }}>Clear</button>}
      </form>
      <PresetPage key={`${filter.prefix}:${filter.page}`} path={`${gamesPath}/${game}/numbers`}
        rule={rule} filter={filter} onPage={(page) => setFilter({ ...filter, page })} />
    </Card>
  );
}

function PresetPage({ path, rule, filter, onPage }) {
  const { data, loading, error, reload } = useLoad(() => api(`${path}?prefix=${filter.prefix}&page=${filter.page}`));
  const [editor, setEditor] = useState(null);
  const [run, busy] = useAction();

  const remove = async (number) => {
    if (!window.confirm(`Remove ${number} from the ${rule.label} selector?`)) return;
    const result = await run(() => api(`${path}/${number}`, { method: 'DELETE' }), 'Number removed');
    if (result) await reload();
  };

  return (
    <>
      <div className="game-preset-toolbar">
        <span className="muted" aria-live="polite">{data && `${data.total.toLocaleString()} selectable numbers`}</span>
        <button className="btn primary" disabled={busy || loading} onClick={() => setEditor({ previous: '' })}>Add number</button>
      </div>
      <Loading loading={loading && !data} error={error} retry={reload} />
      {data && (
        <>
          {data.numbers.length === 0 ? <Empty>No selectable numbers match.</Empty> : (
            <table className="table">
              <thead><tr><th>Number</th><th>Actions</th></tr></thead>
              <tbody>{data.numbers.map((number) => (
                <tr key={number}>
                  <td className="mono">{number}</td>
                  <td><div className="actions">
                    <button className="btn ghost sm" aria-label={`Edit ${number}`} disabled={busy || loading}
                      onClick={() => setEditor({ previous: number })}>Edit</button>
                    <button className="btn ghost sm" aria-label={`Delete ${number}`} disabled={busy || loading}
                      onClick={() => remove(number)}>Delete</button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          )}
          {data.pages > 1 && <div className="game-preset-toolbar">
            <button className="btn ghost" disabled={data.page <= 1 || busy || loading} onClick={() => onPage(data.page - 1)}>Previous</button>
            <span className="muted">Page {data.page} of {data.pages}</span>
            <button className="btn ghost" disabled={data.page >= data.pages || busy || loading} onClick={() => onPage(data.page + 1)}>Next</button>
          </div>}
        </>
      )}
      {editor && <NumberEditor path={path} previous={editor.previous} rule={rule}
        onClose={() => setEditor(null)} onSaved={() => { setEditor(null); reload(); }} />}
    </>
  );
}

function NumberEditor({ path, previous, rule, onClose, onSaved }) {
  const [value, setValue] = useState(previous);
  const [run, busy] = useAction();
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const result = await run(() => api(path, {
      method: 'PUT', body: { value, ...(previous && { previous }) },
    }), previous ? 'Number updated' : 'Number added to selector');
    if (result) onSaved();
  };
  const length = rule.motor ? `${rule.minDigits} to ${rule.digits} distinct digits` : `${rule.digits} digits`;
  return (
    <Modal title={previous ? `Edit ${previous}` : `Add ${rule.label} number`} onClose={() => { if (!busy) onClose(); }}>
      <form className="form" onSubmit={submit}>
        <Field label="Number" hint={length}>
          <input autoFocus required inputMode="numeric" pattern="[0-9]+" minLength={rule.minDigits ?? rule.digits}
            maxLength={rule.digits} value={value} disabled={busy}
            onChange={(event) => setValue(event.target.value.replace(/\D/g, ''))} />
        </Field>
        {previous && <p className="muted">The previous number is removed. The replacement appears once in the selector.</p>}
        <button className="btn primary" disabled={busy || !value}>{busy ? 'Saving…' : previous ? 'Save changes' : 'Add number'}</button>
      </form>
    </Modal>
  );
}
