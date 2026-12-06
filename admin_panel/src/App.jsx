import { useEffect, useState } from 'react';
import { Activity, Bell, CalendarClock, Gamepad2, Landmark, LayoutDashboard, LifeBuoy, LogOut, Menu, Settings, Star, Store, Trophy, Users } from 'lucide-react';
import { api, session, setUnauthorizedHandler } from './api';
import { useAction } from './ui';
import Dashboard from './pages/Dashboard';
import Markets from './pages/Markets';
import Results from './pages/Results';
import Slots from './pages/Slots';
import Notifications from './pages/Notifications';
import UsersPage from './pages/Users';
import Tickets from './pages/Tickets';
import SettingsPage from './pages/Settings';
import ActivityPage from './pages/Activity';
import PracticeReport from './pages/PracticeReport';
import Games from './pages/Games';
import Bank from './pages/Bank';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, el: Dashboard },
  { id: 'results', label: 'Results', icon: Trophy, el: Results },
  { id: 'practice', label: 'Live Guessing', icon: Trophy, el: PracticeReport },
  { id: 'games', label: 'Games', icon: Gamepad2, el: Games },
  { id: 'markets', label: 'Markets', icon: Store, el: Markets },
  { id: 'starline', label: 'Starline & Jackpot', icon: Star, el: Slots },
  { id: 'notifications', label: 'Notifications', icon: Bell, el: Notifications },
  { id: 'users', label: 'Users', icon: Users, el: UsersPage },
  { id: 'bank', label: 'Bank', icon: Landmark, el: Bank },
  { id: 'tickets', label: 'Support', icon: LifeBuoy, el: Tickets },
  { id: 'settings', label: 'App Settings', icon: Settings, el: SettingsPage },
  { id: 'activity', label: 'Activity Log', icon: Activity, el: ActivityPage },
];

const routeFromHash = (hash) => { const id = hash.replace('#/', '').split('?')[0]; return NAV.some((n) => n.id === id) ? id : 'dashboard'; };

export default function App() {
  const [authed, setAuthed] = useState(!!session.token);
  const [hash, setHash] = useState(() => window.location.hash);
  const route = routeFromHash(hash);
  const [menu, setMenu] = useState(false);
  useEffect(() => { setUnauthorizedHandler(() => setAuthed(false)); }, []);
  useEffect(() => { const h = () => { setHash(window.location.hash); setMenu(false); }; window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);

  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  const Current = NAV.find((n) => n.id === route).el;
  const go = (id) => { window.location.hash = `#/${id}`; };
  return (
    <div className="shell">
      <aside className={`side ${menu ? 'open' : ''}`}>
        <div className="side-brand"><span className="logo-dot">A</span><div><b>Admin Console</b><small>Results & information</small></div></div>
        <nav>
          {NAV.map(({ id, label, icon: Icon }) => (
            <a key={id} href={`#/${id}`} className={route === id ? 'on' : ''} aria-current={route === id ? 'page' : undefined}><Icon size={18} /><span>{label}</span></a>
          ))}
        </nav>
        <button className="side-out" onClick={() => { session.set(''); setAuthed(false); }}><LogOut size={18} /> Sign out</button>
      </aside>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <main className="main">
        <header className="topbar">
          <button className="icon-btn burger" onClick={() => setMenu(true)} aria-label="Menu"><Menu size={20} /></button>
          <span className="crumb"><CalendarClock size={16} /> {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <span className="who">Administrator</span>
        </header>
        <Current key={hash} go={go} />
      </main>
    </div>
  );
}

function Login({ onDone }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [run, busy] = useAction();
  const submit = async (e) => {
    e.preventDefault(); setError('');
    const r = await run(() => api('/auth/admin/login', { method: 'POST', body: { email, password } }).catch((err) => { setError(err.message); throw err; }));
    if (r?.token) { session.set(r.token); onDone(); }
  };
  return (
    <main className="login">
      <form className="login-card" onSubmit={submit}>
        <span className="logo-dot big">A</span>
        <h1>Admin sign in</h1>
        <p>Manage markets, results, notifications and users.</p>
        <label className="field"><span>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></label>
        <label className="field"><span>Password</span><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <div className="form-error">{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
