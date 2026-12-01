import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import { Card, Field, Loading, Page, Toggle, useAction, useLoad } from '../ui';

export default function Settings() {
  const { data, error, loading, reload } = useLoad(() => api('/admin/settings'));
  const [f, setF] = useState(null);
  const [run, busy] = useAction();
  useEffect(() => {
    if (data) setF({ ...data, starline: { ...data.starline, timesText: data.starline.times.join(', ') }, jackpot: { ...data.jackpot, timesText: data.jackpot.times.join(', ') } });
  }, [data]);
  if (!f) return <Page title="App Settings"><Loading error={error} loading={loading} retry={reload} /></Page>;

  const set = (k, v) => setF({ ...f, [k]: v });
  const setIn = (k, sub, v) => setF({ ...f, [k]: { ...f[k], [sub]: v } });
  const listSet = (k, i, sub, v) => set(k, f[k].map((x, j) => (j === i ? { ...x, [sub]: v } : x)));
  const times = (txt) => txt.split(/[,\s]+/).map((t) => t.trim()).filter(Boolean).map((t) => (/^\d:\d\d$/.test(t) ? `0${t}` : t));

  const save = async (e) => {
    e.preventDefault();
    const body = {
      appName: f.appName, tagline: f.tagline, announcement: f.announcement, about: f.about, disclaimer: f.disclaimer, contacts: f.contacts,
      faqs: f.faqs, banners: f.banners,
      starline: { name: f.starline.name, enabled: f.starline.enabled, times: times(f.starline.timesText) },
      jackpot: { name: f.jackpot.name, enabled: f.jackpot.enabled, times: times(f.jackpot.timesText) },
    };
    const ok = await run(() => api('/admin/settings', { method: 'PUT', body }), 'Settings saved — the app shows them on next refresh');
    if (ok) reload();
  };

  return (
    <Page title="App Settings" subtitle="Everything below is shown in the mobile app" actions={<button className="btn primary" form="settings" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>}>
      <form id="settings" onSubmit={save} className="grid-2">
        <div className="stack">
          <Card title="Branding & home screen">
            <div className="form">
              <div className="row-2">
                <Field label="App name"><input value={f.appName || ''} onChange={(e) => set('appName', e.target.value)} maxLength={40} required /></Field>
                <Field label="Tagline"><input value={f.tagline || ''} onChange={(e) => set('tagline', e.target.value)} maxLength={80} /></Field>
              </div>
              <Field label="Scrolling announcement" hint="Shown in red on the home screen. Leave empty to hide."><textarea rows={2} value={f.announcement} onChange={(e) => set('announcement', e.target.value)} maxLength={400} /></Field>
            </div>
          </Card>
          <Card title="Support contacts" >
            <div className="form">
              <div className="row-2">
                <Field label="WhatsApp number"><input value={f.contacts.whatsapp} onChange={(e) => setIn('contacts', 'whatsapp', e.target.value.replace(/[^\d+]/g, ''))} placeholder="10-digit number" /></Field>
                <Field label="Call number"><input value={f.contacts.phone} onChange={(e) => setIn('contacts', 'phone', e.target.value.replace(/[^\d+]/g, ''))} /></Field>
              </div>
              <div className="row-2">
                <Field label="Email"><input type="email" value={f.contacts.email} onChange={(e) => setIn('contacts', 'email', e.target.value)} /></Field>
                <Field label="Support hours"><input value={f.contacts.hours} onChange={(e) => setIn('contacts', 'hours', e.target.value)} placeholder="9 am – 11 pm" /></Field>
              </div>
            </div>
          </Card>
          {['starline', 'jackpot'].map((k) => (
            <Card key={k} title={k === 'starline' ? 'Starline' : 'Jackpot'} actions={<Toggle checked={f[k].enabled} onChange={(v) => setIn(k, 'enabled', v)} label={f[k].enabled ? 'Shown in app' : 'Hidden'} />}>
              <div className="form">
                <Field label="Display name"><input value={f[k].name} onChange={(e) => setIn(k, 'name', e.target.value)} maxLength={40} /></Field>
                <Field label="Result times" hint="24-hour HH:MM, separated by commas"><input value={f[k].timesText} onChange={(e) => setIn(k, 'timesText', e.target.value)} placeholder="10:00, 11:00, 12:00" /></Field>
              </div>
            </Card>
          ))}
        </div>
        <div className="stack">
          <Card title="Home banners" actions={<button type="button" className="btn ghost sm" onClick={() => set('banners', [...f.banners, { title: '', imageUrl: '', link: '', active: true }])}><Plus size={14} /> Add</button>}>
            {!f.banners.length && <p className="muted">No banners. Add an https image URL (e.g. from Cloudinary) to show a slider on the home screen.</p>}
            {f.banners.map((b, i) => (
              <div className="repeat" key={i}>
                <div className="row-2">
                  <Field label="Image URL (https)"><input value={b.imageUrl} onChange={(e) => listSet('banners', i, 'imageUrl', e.target.value)} placeholder="https://…" /></Field>
                  <Field label="Title"><input value={b.title} onChange={(e) => listSet('banners', i, 'title', e.target.value)} /></Field>
                </div>
                <div className="repeat-foot"><Toggle checked={b.active} onChange={(v) => listSet('banners', i, 'active', v)} label="Active" /><button type="button" className="icon-btn danger" onClick={() => set('banners', f.banners.filter((_, j) => j !== i))}><Trash2 size={16} /></button></div>
              </div>
            ))}
          </Card>
          <Card title="FAQ (Support screen)" actions={<button type="button" className="btn ghost sm" onClick={() => set('faqs', [...f.faqs, { q: '', a: '' }])}><Plus size={14} /> Add</button>}>
            {f.faqs.map((x, i) => (
              <div className="repeat" key={i}>
                <Field label={`Question ${i + 1}`}><input value={x.q} onChange={(e) => listSet('faqs', i, 'q', e.target.value)} /></Field>
                <Field label="Answer"><textarea rows={2} value={x.a} onChange={(e) => listSet('faqs', i, 'a', e.target.value)} /></Field>
                <div className="repeat-foot"><span /><button type="button" className="icon-btn danger" onClick={() => set('faqs', f.faqs.filter((_, j) => j !== i))}><Trash2 size={16} /></button></div>
              </div>
            ))}
          </Card>
          <Card title="About & disclaimer">
            <div className="form">
              <Field label="About text"><textarea rows={3} value={f.about} onChange={(e) => set('about', e.target.value)} /></Field>
              <Field label="Disclaimer"><textarea rows={4} value={f.disclaimer} onChange={(e) => set('disclaimer', e.target.value)} /></Field>
            </div>
          </Card>
        </div>
      </form>
    </Page>
  );
}
