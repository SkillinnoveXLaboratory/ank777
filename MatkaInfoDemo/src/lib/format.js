import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api } from './api';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const parse = (key) => { const [y, m, d] = key.split('-').map(Number); return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }; };

export const fmt12 = (t) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`; };
export const fmtDay = (key) => { const p = parse(key); return `${String(p.d).padStart(2, '0')} ${MONTHS[p.m - 1]}`; };
export const fmtLong = (key) => { const p = parse(key); return `${String(p.d).padStart(2, '0')} ${MONTHS[p.m - 1]} ${p.y}`; };
export const dayName = (key) => DAYS[parse(key).wd];
export function practiceEntryLabel(entryWindow) {
  if (entryWindow.open && entryWindow.close) return 'Entries open';
  if (entryWindow.open) return 'Open only';
  if (entryWindow.close) return 'Close only';
  if (entryWindow.reason === 'holiday') return 'Holiday';
  if (entryWindow.reason === 'full') return 'Round full';
  if (entryWindow.reason === 'void') return 'Round voided';
  if (entryWindow.reason === 'disabled') return 'Practice disabled';
  return 'Entries closed';
}

export function nextPracticeLabel(nextRound) {
  return nextRound ? `Next round opens ${fmtDay(nextRound.date)} at ${fmt12(nextRound.time)}` : '';
}

export const isRedJodi = (j) => !!j && (j[0] === j[1] || Math.abs(+j[0] - +j[1]) === 5);
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).map((s) => s[0]).join('').slice(0, 2).toUpperCase() || 'U';
export function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  if (s < 172800) return 'Yesterday';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`;
}

/** Fetches `path`, re-fetching on screen focus and when `path` changes. */
export function useApi(path, { auth = true, pollMs = 0 } = {}) {
  // Results are tagged with the path they belong to, so switching markets never shows stale data.
  const [state, setState] = useState({ path: null, data: null, error: '' });
  const [busy, setBusy] = useState({ loading: false, refreshing: false });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async (mode = 'load') => {
    if (!path) return;
    if (mode !== 'silent') setBusy({ loading: mode === 'load', refreshing: mode === 'pull' });
    try {
      const d = await api(path, { auth });
      if (alive.current) setState({ path, data: d, error: '' });
    } catch (e) {
      if (alive.current) setState((s) => ({ ...s, path, error: e.message }));
    } finally {
      if (alive.current && mode !== 'silent') setBusy({ loading: false, refreshing: false });
    }
  }, [path, auth]);

  const focused = useRef(false);
  useEffect(() => { load('load'); }, [load]);
  // Refresh silently when returning to a screen (skip the first focus — the effect above already loaded).
  useFocusEffect(useCallback(() => { if (focused.current) load('silent'); focused.current = true; }, [load]));
  useEffect(() => { if (!pollMs) return undefined; const t = setInterval(() => load('silent'), pollMs); return () => clearInterval(t); }, [load, pollMs]);

  const current = state.path === path;
  return {
    data: current ? state.data : null,
    error: current ? state.error : '',
    loading: !!path && (busy.loading || !current),
    refreshing: busy.refreshing,
    reload: () => load('load'),
    pull: () => load('pull'),
    setData: (data) => setState((s) => ({ ...s, data })),
  };
}
