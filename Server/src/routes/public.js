import { Router } from 'express';
import mongoose from 'mongoose';
import { Market, Result, SlotResult } from '../models.js';
import { addDays, ankOf, chartWeeks, computeStats, dateKey, marketDisplayDate, minutesNow, publicMarket, toMin, visibleResult } from '../results.js';
import { ah, getSettings, httpError } from '../services.js';

const r = Router();
const clamp = (v, lo, hi, d) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

async function findMarket(id) {
  if (!mongoose.isValidObjectId(id)) throw httpError(404, 'Market not found.');
  const m = await Market.findOne({ _id: id, active: true });
  if (!m) throw httpError(404, 'Market not found.');
  return m;
}

// App configuration: everything editable from the admin Settings page.
r.get('/config', ah(async (_req, res) => {
  const s = await getSettings();
  const now = new Date();
  res.json({
    appName: s.appName, tagline: s.tagline, announcement: s.announcement, contacts: s.contacts,
    faqs: s.faqs, banners: s.banners.filter((b) => b.active && b.imageUrl),
    starline: { enabled: s.starline.enabled, name: s.starline.name }, jackpot: { enabled: s.jackpot.enabled, name: s.jackpot.name },
    about: s.about, disclaimer: s.disclaimer,
    serverDate: dateKey(now), serverMinutes: minutesNow(now),
  });
}));

// Home screen market list with today's status and visible results.
r.get('/markets', ah(async (_req, res) => {
  const now = new Date();
  const markets = await Market.find({ active: true }).sort({ sortOrder: 1, openTime: 1, name: 1 });
  const today = dateKey(now);
  const results = await Result.find({ marketDate: { $in: [today, addDays(today, -1)] }, marketId: { $in: markets.map((m) => m._id) } });
  const byMarket = new Map(results.map((x) => [`${x.marketId}:${x.marketDate}`, x]));
  res.json(markets.map((m) => publicMarket(m, byMarket.get(`${m._id}:${marketDisplayDate(m, now)}`), now)));
}));

r.get('/markets/:id', ah(async (req, res) => {
  const now = new Date();
  const m = await findMarket(req.params.id);
  const today = marketDisplayDate(m, now);
  const [todayResult, past] = await Promise.all([
    Result.findOne({ marketId: m._id, marketDate: today }),
    Result.find({ marketId: m._id, marketDate: { $lt: today } }).sort({ marketDate: -1 }).limit(15),
  ]);
  res.json({ ...publicMarket(m, todayResult, now), history: past.map((x) => visibleResult(x, now)).filter((x) => x?.complete).slice(0, 10) });
}));

r.get('/markets/:id/chart', ah(async (req, res) => {
  const now = new Date();
  const m = await findMarket(req.params.id);
  const weeks = clamp(req.query.weeks, 4, 104, 12);
  const today = dateKey(now);
  const from = addDays(today, -7 * weeks - 7);
  const results = await Result.find({ marketId: m._id, marketDate: { $gte: from, $lte: today } });
  res.json({ market: { id: String(m._id), name: m.name }, weeks, ...chartWeeks(results, weeks, now) });
}));

r.get('/markets/:id/stats', ah(async (req, res) => {
  const now = new Date();
  const m = await findMarket(req.params.id);
  const days = clamp(req.query.days, 7, 365, 30);
  const results = await Result.find({ marketId: m._id, marketDate: { $gte: addDays(dateKey(now), -days + 1) } });
  res.json({ market: { id: String(m._id), name: m.name }, range: days, ...computeStats(results, now) });
}));

// Starline / Jackpot hourly results for a date (default today).
r.get('/slots/:kind', ah(async (req, res) => {
  const { kind } = req.params;
  if (!['starline', 'jackpot'].includes(kind)) throw httpError(404, 'Not found.');
  const s = await getSettings();
  const game = s[kind];
  if (!game.enabled) throw httpError(404, `${game.name} is not available.`);
  const now = new Date();
  const today = dateKey(now);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') && req.query.date <= today ? req.query.date : today;
  const rows = await SlotResult.find({ kind, date });
  const byTime = new Map(rows.map((x) => [x.time, x]));
  const nowMin = minutesNow(now);
  const times = [...new Set([...game.times, ...rows.map((x) => x.time)])].sort();
  res.json({
    name: game.name, date,
    slots: times.map((time) => {
      const row = byTime.get(time);
      const visible = row && (!row.publishAt || row.publishAt <= now);
      const value = visible ? (kind === 'starline' ? `${row.value}-${ankOf(row.value)}` : row.value) : null;
      const state = visible ? 'declared' : date < today || nowMin >= toMin(time) ? 'awaiting' : 'upcoming';
      return { time, value, state };
    }),
  });
}));

export default r;
