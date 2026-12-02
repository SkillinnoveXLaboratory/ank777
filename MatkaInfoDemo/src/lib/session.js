import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setApiToken, setOnExpired } from './api';
import { getItem, removeItem, setItem } from './storage';

const KEY = 'ank_session_token';
const Ctx = createContext(null);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [token, setToken] = useState('');
  const [user, setUser] = useState(null);
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState('');
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef();
  const restoring = useRef(false);

  const notify = useCallback((text, tone = 'ok') => {
    setToast({ text, tone, id: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const signOut = useCallback(async () => {
    setApiToken(''); setToken(''); setUser(null); setUnread(0);
    await removeItem(KEY);
  }, []);

  const signIn = useCallback(async (t, u) => {
    setApiToken(t); setToken(t); setUser(u);
    await setItem(KEY, t);
  }, []);

  const refreshConfig = useCallback(async () => {
    try { setConfig(await api('/config', { auth: false })); setConfigError(''); } catch (e) { setConfigError(e.message); }
  }, []);

  const refreshUser = useCallback(async () => {
    try { const d = await api('/me'); setUser(d.user); } catch { /* 401 handled by onExpired */ }
  }, []);

  const refreshUnread = useCallback(async () => {
    try { const d = await api('/me/notifications'); setUnread(d.unread); return d; } catch { return null; }
  }, []);

  const retryStartup = useCallback(async () => {
    if (restoring.current) return;
    restoring.current = true;
    setReady(false);
    setRestoreError('');
    const configRequest = refreshConfig();
    try {
      const saved = await getItem(KEY);
      if (!saved) return;
      const { user: restoredUser } = await api('/me', { token: saved, notifyOnUnauthorized: false });
      if (!restoredUser?.id) throw new Error('Could not restore your session. Please try again.');
      setApiToken(saved);
      setUser(restoredUser);
      setToken(saved);
    } catch (error) {
      if (error.status === 401) {
        await signOut();
        notify('Session expired. Please log in again.', 'err');
      } else {
        setRestoreError(error.message || 'Could not restore your session. Please try again.');
      }
    } finally {
      await configRequest;
      restoring.current = false;
      setReady(true);
    }
  }, [notify, refreshConfig, signOut]);

  useEffect(() => {
    setOnExpired(() => { signOut(); notify('Session expired. Please log in again.', 'err'); });
    const startup = setTimeout(retryStartup, 0);
    return () => {
      clearTimeout(startup);
      setOnExpired(() => {});
    };
  }, [notify, retryStartup, signOut]);

  const value = useMemo(() => ({
    ready, restoreError, retryStartup, token, user, setUser, config, configError, unread, setUnread, toast,
    signIn, signOut, refreshConfig, refreshUser, refreshUnread, notify,
  }), [ready, restoreError, retryStartup, token, user, config, configError, unread, toast, signIn, signOut, refreshConfig, refreshUser, refreshUnread, notify]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
