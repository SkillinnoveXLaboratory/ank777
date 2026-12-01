import { api, fmtDateTime } from '../api';
import { Card, Empty, Loading, Page, useLoad } from '../ui';

export default function Activity() {
  const { data, error, loading, reload } = useLoad(() => api('/admin/activity?limit=300'));
  return (
    <Page title="Activity log" subtitle="Every admin change is recorded here" actions={<button className="btn ghost" onClick={reload}>Refresh</button>}>
      <Card>
        <Loading error={error} loading={loading && !data} retry={reload} />
        {data && !data.length && <Empty>No activity yet.</Empty>}
        {data?.length > 0 && (
          <table className="table">
            <thead><tr><th>When</th><th>Action</th><th>Target</th><th>Details</th><th>By</th></tr></thead>
            <tbody>{data.map((a) => <tr key={a._id}><td className="nowrap">{fmtDateTime(a.createdAt)}</td><td className="strong">{a.action}</td><td>{a.target}</td><td className="muted wrap">{a.details}</td><td className="muted">{a.admin}</td></tr>)}</tbody>
          </table>
        )}
      </Card>
    </Page>
  );
}
