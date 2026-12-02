import { Router } from 'express';
import { Market, Result } from '../models.js';
import { addDays, dateKey, overnight, visibleResult } from '../results.js';
import { reachedCutoff } from '../practice-rules.js';
import { adjustPoints, Entry, offer, placeEntry, Round, validDate, validId, voidRound, walletPage } from '../practice.js';
import { ah, httpError, requireAdmin, requireUser } from '../services.js';

export const playRoutes = Router();
playRoutes.use(requireUser);
playRoutes.get('/wallet', ah(async (req, res) => res.json(await walletPage(req.user._id, req.query.before))));
playRoutes.get('/entries', ah(async (req, res) => {
  const filter = { userId: req.user._id, ...(validId(req.query.before) ? { _id: { $lt: req.query.before } } : {}) };
  const rows = await Entry.find(filter).select('-userId -requestId').sort({ _id: -1 }).limit(51);
  res.json({ rows: rows.slice(0, 50), next: rows.length > 50 ? String(rows[49]._id) : null });
}));
playRoutes.get('/markets/:id', ah(async (req, res) => {
  if (!validId(req.params.id)) throw httpError(404, 'Market not found.');
  const market = await Market.findOne({ _id: req.params.id, active: true });
  if (!market) throw httpError(404, 'Market not found.');
  const { round, ...options } = await offer(market);
  const timing = round || market;
  res.json({ ...options, name: market.name, openTime: timing.openTime, closeTime: timing.closeTime,
    closeDate: overnight(timing) ? addDays(options.date, 1) : options.date });
}));
playRoutes.post('/entries', ah(async (req, res) => {
  const entry = await placeEntry(req.user._id, req.body);
  res.status(201).json({ id: entry._id, status: entry.status, cost: entry.cost });
}));

export const practiceAdmin = Router();
practiceAdmin.use(requireAdmin);
practiceAdmin.get('/wallet/:id', ah(async (req, res) => {
  if (!validId(req.params.id)) throw httpError(404, 'User not found.');
  res.json(await walletPage(req.params.id, req.query.before));
}));
practiceAdmin.post('/wallet/:id', ah(async (req, res) => {
  const row = await adjustPoints(req.params.id, req.body, req.admin.email);
  res.json({ balance: row.balance });
}));

function roundQuery(req) {
  const { marketId, date } = req;
  if (!validId(marketId) || !validDate(date) || date > dateKey()) throw httpError(400, 'Select a market and a valid round date.');
  return { marketId, date };
}

practiceAdmin.get('/report', ah(async (req, res) => {
  const query = roundQuery(req.query);
  const round = await Round.findOne(query);
  const now = new Date();
  const result = round && visibleResult(await Result.findOne({ marketId: query.marketId, marketDate: query.date }), now);
  if (!round || !reachedCutoff(round, query.date, 'close', now) || (!round.voided && !result?.complete)) {
    return res.json({ state: 'unavailable', rows: [] });
  }
  // A single aggregation snapshot keeps pending and void checks consistent with totals.
  const [report] = await Entry.aggregate([
    { $match: { roundId: round._id } },
    { $facet: {
      pending: [{ $match: { status: 'pending' } }, { $limit: 1 }],
      voided: [{ $match: { status: 'void' } }, { $limit: 1 }],
      rows: [
        { $group: { _id: { game: '$game', half: '$half', value: '$value' }, count: { $sum: 1 }, points: { $sum: '$cost' }, credited: { $sum: { $cond: [{ $eq: ['$status', 'won'] }, '$credited', 0] } } } },
        { $sort: { count: -1, '_id.game': 1, '_id.half': 1, '_id.value': 1 } },
      ],
    } },
  ]);
  if (report.pending.length) return res.json({ state: 'unavailable', rows: [] });
  res.json({ state: report.voided.length ? 'void' : 'settled', rows: report.rows });
}));
practiceAdmin.post('/void', ah(async (req, res) => {
  const { marketId, date } = roundQuery(req.body);
  await voidRound(marketId, date, req.body.reason, req.admin.email);
  res.json({ ok: true });
}));
