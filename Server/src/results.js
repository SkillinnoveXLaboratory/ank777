// Pure helpers for dates (in the app timezone), panna validation, result visibility,
// market status, charts and statistics. No database access here so it is easy to test.
import { config } from './config.js';

// ---- time ------------------------------------------------------------------
export function dateKey(d = new Date(), tz = config.timezone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d);
}
export function minutesNow(d = new Date(), tz = config.timezone) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return Number(p.hour) * 60 + Number(p.minute);
}
export const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export const weekday = (key) => new Date(`${key}T00:00:00Z`).getUTCDay();
export const overnight = (market) => toMin(market.closeTime) < toMin(market.openTime);
export const runningDay = (market, date) => !market.days?.length || market.days.includes(weekday(date));

export function playRoundDate(market, now) {
  const today = dateKey(now);
  const previous = addDays(today, -1);
  return overnight(market) && minutesNow(now) < toMin(market.closeTime) && runningDay(market, previous)
    ? previous : today;
}

// ---- panna -----------------------------------------------------------------
// A panna is 3 digits in ascending order where 0 counts as 10 (e.g. 128, 190, 550, 000).
export function isValidPanna(p) {
  if (!/^\d{3}$/.test(p || '')) return false;
  const v = [...p].map((c) => (c === '0' ? 10 : Number(c)));
  return v[0] <= v[1] && v[1] <= v[2];
}
export const ankOf = (p) => [...p].reduce((s, c) => s + Number(c), 0) % 10;
export const isValidJodi = (j) => /^\d{2}$/.test(j || '');

// ---- results ---------------------------------------------------------------
const visibleAt = (when, now) => !when || new Date(when) <= now;

/** What the public may see of a result document right now (scheduled halves stay hidden). */
export function visibleResult(r, now = new Date()) {
  if (!r) return null;
  const openOk = !!r.openPanna && visibleAt(r.openAt, now);
  const closeOk = openOk && !!r.closePanna && visibleAt(r.closeAt, now);
  const openPanna = openOk ? r.openPanna : null;
  const closePanna = closeOk ? r.closePanna : null;
  const openAnk = openOk ? ankOf(r.openPanna) : null;
  const closeAnk = closeOk ? ankOf(r.closePanna) : null;
  if (!openOk) return null;
  return {
    date: r.marketDate,
    openPanna, openAnk, closePanna, closeAnk,
    jodi: closeOk ? `${openAnk}${closeAnk}` : null,
    text: `${openPanna}-${openAnk}${closeOk ? closeAnk : '*'}-${closeOk ? closePanna : '***'}`,
    complete: closeOk,
  };
}
export const EMPTY_TEXT = '***-**-***';

export function marketStatus(m, nowMin, wd) {
  if (Array.isArray(m.days) && m.days.length && !m.days.includes(wd)) return 'holiday';
  if (nowMin < toMin(m.openTime)) return 'upcoming';
  if (nowMin < toMin(m.closeTime)) return 'running';
  return 'closed';
}
export const STATUS_LABEL = { upcoming: 'Upcoming', running: 'Running', closed: 'Closed', holiday: 'Holiday' };

export function publicMarket(m, todayResult, now = new Date()) {
  const date = marketDisplayDate(m, now);
  const nowMin = minutesNow(now);
  let status = marketStatus(m, nowMin, weekday(date));
  if (date < dateKey(now)) status = nowMin < toMin(m.closeTime) ? 'running' : 'closed';
  else if (status === 'closed' && overnight(m)) status = 'running';
  const result = visibleResult(todayResult, now);
  return {
    id: String(m._id), name: m.name, openTime: m.openTime, closeTime: m.closeTime, days: m.days,
    status, statusLabel: STATUS_LABEL[status], date, practice: !!m.practice,
    playDate: m.practice ? playRoundDate(m, now) : null,
    closesNextDay: overnight(m), result, text: result?.text || EMPTY_TEXT,
  };
}

export function marketDisplayDate(m, now) {
  const today = dateKey(now);
  const previous = addDays(today, -1);
  if (overnight(m) && minutesNow(now) < toMin(m.openTime) && runningDay(m, previous)) return previous;
  return today;
}

// ---- charts ----------------------------------------------------------------
/** Weekly Monday→Sunday rows ending with the current week. */
export function chartWeeks(results, weeks, now = new Date()) {
  const today = dateKey(now);
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  const first = addDays(monday, -7 * (weeks - 1));
  const byDate = new Map(results.map((r) => [r.marketDate, r]));
  const rows = [];
  for (let w = 0; w < weeks; w++) {
    const start = addDays(first, 7 * w);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, i);
      const v = date <= today ? visibleResult(byDate.get(date), now) : null;
      days.push({ date, result: v && { openPanna: v.openPanna, closePanna: v.closePanna, jodi: v.jodi, openAnk: v.openAnk } });
    }
    rows.push({ start, end: addDays(start, 6), days });
  }
  return { from: first, to: addDays(first, 7 * weeks - 1), rows };
}

// ---- statistics ------------------------------------------------------------
export function computeStats(results, now = new Date()) {
  const full = results.map((r) => visibleResult(r, now)).filter((r) => r?.complete).sort((a, b) => (a.date < b.date ? 1 : -1));
  const open = Array(10).fill(0), close = Array(10).fill(0), jodis = {}, pannas = {};
  for (const r of full) {
    open[r.openAnk]++; close[r.closeAnk]++;
    jodis[r.jodi] = (jodis[r.jodi] || 0) + 1;
    pannas[r.openPanna] = (pannas[r.openPanna] || 0) + 1;
    pannas[r.closePanna] = (pannas[r.closePanna] || 0) + 1;
  }
  const total = open.map((v, i) => v + close[i]);
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([value, count]) => ({ value, count }));
  const lastSeen = Array.from({ length: 10 }, (_, d) => { const i = full.findIndex((r) => r.openAnk === d || r.closeAnk === d); return i < 0 ? null : i; });
  const max = Math.max(...total), min = Math.min(...total);
  return {
    days: full.length,
    open, close, total,
    hot: full.length ? total.indexOf(max) : null,
    cold: full.length ? total.indexOf(min) : null,
    topJodi: top(jodis), topPanna: top(pannas), lastSeen,
  };
}
