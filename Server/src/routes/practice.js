import { Router } from 'express';
import { Market, Result, Settings, User } from '../models.js';
import { addDays, dateKey, overnight, visibleResult } from '../results.js';
import { cost, games, maxEntryPoints, maxGameAward, pannas, reachedCutoff, winningValue } from '../practice-rules.js';
import { deleteNumber, pageNumbers, saveNumber } from '../practice-numbers.js';
import { addPracticePoints, adjustPoints, Entry, gameCatalog, offer, placeEntry, Round, validDate, validId, voidRound, walletPage } from '../practice.js';
import { ah, httpError, logActivity, requireAdmin, requireUser } from '../services.js';
import { createUpiTopUp, maxUpiTopUpPoints, pendingUpiFilter, recordUpiReturn, UpiTopUp, upiTopUpConfig, upiTopUpView } from '../upi-top-ups.js';

export const playRoutes = Router();
playRoutes.use(requireUser);
const getNumbers = ah(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await pageNumbers(req.params.game, req.query));
});
playRoutes.get('/games/rates', ah(async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ cost, games: await gameCatalog() });
}));
playRoutes.get('/games/:game/numbers', getNumbers);
playRoutes.get('/wallet', ah(async (req, res) => res.json(await walletPage(req.user._id, req.query.before))));
playRoutes.post('/wallet/top-up', ah(async (req, res) => {
  const row = await addPracticePoints(req.user._id, req.body);
  res.json({ points: row.delta });
}));
playRoutes.get('/wallet/upi', ah(async (req, res) => {
  const userId = req.user._id;
  const [state, [report]] = await Promise.all([
    upiTopUpConfig(),
    UpiTopUp.aggregate([
      { $match: { userId } },
      { $sort: { _id: -1 } },
      { $facet: {
        orders: [{ $limit: 20 }],
        pending: [
          { $match: { reportedStatus: 'SUCCESS', ...pendingUpiFilter } },
          { $group: { _id: null, points: { $sum: '$points' } } },
        ],
      } },
    ]),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({
    ...state, maxPoints: maxUpiTopUpPoints,
    pendingPoints: report.pending[0]?.points ?? 0, orders: report.orders.map(upiTopUpView),
  });
}));
playRoutes.post('/wallet/upi', ah(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.status(201).json(await createUpiTopUp(req.user, req.body));
}));
playRoutes.put('/wallet/upi/:id/return', ah(async (req, res) => {
  res.json(await recordUpiReturn(req.user._id, req.params.id, req.body));
}));
playRoutes.get('/entries', ah(async (req, res) => {
  const { before, marketId, status } = req.query;
  if (marketId !== undefined && !validId(marketId)) throw httpError(400, 'Invalid market.');
  if (status !== undefined && !['pending', 'won', 'lost', 'void'].includes(status)) throw httpError(400, 'Invalid entry status.');
  const filter = { userId: req.user._id, ...(marketId ? { marketId } : {}), ...(status ? { status } : {}),
    ...(validId(before) ? { _id: { $lt: before } } : {}) };
  const rows = await Entry.find(filter).select('-userId -requestId').sort({ _id: -1 }).limit(51);
  res.json({ rows: rows.slice(0, 50), next: rows.length > 50 ? String(rows[49]._id) : null });
}));
playRoutes.get('/markets/:id', ah(async (req, res) => {
  if (!validId(req.params.id)) throw httpError(404, 'Market not found.');
  const market = await Market.findOne({ _id: req.params.id, active: true });
  if (!market) throw httpError(404, 'Market not found.');
  const [{ round, ...options }, catalog] = await Promise.all([offer(market), gameCatalog()]);
  const timing = round || market;
  res.json({ ...options, games: catalog, maxEntryPoints, pannas, name: market.name, openTime: timing.openTime, closeTime: timing.closeTime,
    closeDate: overnight(timing) ? addDays(options.date, 1) : options.date });
}));
playRoutes.post('/entries', ah(async (req, res) => {
  const entry = await placeEntry(req.user._id, req.body);
  res.status(201).json({ id: entry._id, status: entry.status, cost: entry.cost });
}));

export const practiceAdmin = Router();
practiceAdmin.use(requireAdmin);
practiceAdmin.get('/games', ah(async (_req, res) => res.json(await gameCatalog())));
practiceAdmin.put('/games/:game/rate', ah(async (req, res) => {
  const { game } = req.params;
  const { award } = req.body;
  if (!Object.hasOwn(games, game) || !Number.isSafeInteger(award) || award < 1 || award > maxGameAward) {
    throw httpError(400, `Enter a whole-point award from 1 to ${maxGameAward}.`);
  }
  await Settings.updateOne({ key: 'app' }, { $set: { [`gameRates.${game}`]: award } }, { upsert: true });
  await logActivity(req.admin.email, 'Updated game rate', games[game].label, `${cost} → ${award} demo points`);
  res.json({ award });
}));
practiceAdmin.get('/games/:game/numbers', getNumbers);
practiceAdmin.put('/games/:game/numbers', ah(async (req, res) => {
  const { game } = req.params;
  const { value, previous } = await saveNumber(game, req.body);
  await logActivity(req.admin.email, previous ? 'Edited game number' : 'Added game number', games[game].label,
    previous ? `${previous} → ${value}` : value);
  res.json({ value });
}));
practiceAdmin.delete('/games/:game/numbers/:value', ah(async (req, res) => {
  const { game } = req.params;
  const value = await deleteNumber(game, req.params.value);
  await logActivity(req.admin.email, 'Removed game number', games[game].label, value);
  res.json({ value });
}));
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
  res.set('Cache-Control', 'no-store');
  const round = await Round.findOne(query);
  if (!round) return res.json({ state: 'empty', rows: [], entries: [] });

  const now = new Date();
  const closed = reachedCutoff(round, query.date, 'close', now);
  // Keep counts, totals and entry details consistent within the same read.
  const [report] = await Entry.aggregate([
    { $match: { roundId: round._id } },
    { $facet: {
      totals: [
        { $group: {
          _id: null,
          users: { $addToSet: '$userId' },
          count: { $sum: 1 },
          points: { $sum: '$cost' },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          voided: { $sum: { $cond: [{ $eq: ['$status', 'void'] }, 1, 0] } },
        } },
        { $project: { _id: 0, players: { $size: '$users' }, count: 1, points: 1, pending: 1, voided: 1 } },
      ],
      rows: [
        { $set: { picks: { $ifNull: ['$coverage', ['$value']] } } },
        { $set: { pointsPerPick: { $divide: ['$cost', { $size: '$picks' }] } } },
        { $unwind: '$picks' },
        { $group: {
          _id: { game: '$game', half: '$half', value: '$picks' },
          users: { $addToSet: '$userId' },
          count: { $sum: 1 },
          points: { $sum: '$pointsPerPick' },
          credited: { $sum: {
            $cond: [{ $and: [
              { $eq: ['$status', 'won'] },
              { $eq: ['$picks', { $ifNull: ['$winningPick', '$value'] }] },
            ] }, '$credited', 0],
          } },
        } },
        { $project: { players: { $size: '$users' }, count: 1, points: 1, credited: 1 } },
        { $sort: { players: -1, count: -1, points: -1, '_id.game': 1, '_id.half': 1, '_id.value': 1 } },
      ],
      entries: [
        { $sort: { createdAt: -1, _id: -1 } },
        { $lookup: {
          from: User.collection.name, localField: 'userId', foreignField: '_id',
          pipeline: [{ $project: { name: 1, phone: 1 } }], as: 'player',
        } },
        { $project: { game: 1, half: 1, value: 1, coverage: 1, winningPick: 1, cost: 1,
          status: 1, createdAt: 1, userId: 1, player: { $first: '$player' } } },
      ],
    } },
  ]);

  const totals = report.totals[0];
  if (!totals) return res.json({ state: 'empty', rows: [], entries: [] });
  const result = visibleResult(await Result.findOne({ marketId: round.marketId, marketDate: round.date }), now);
  let state = 'open';
  if (totals.voided) {
    state = 'void';
  } else if (closed) {
    if (!result?.complete) state = 'closed_waiting_result';
    else state = totals.pending ? 'settling' : 'settled';
  }
  const winners = {};
  if (state !== 'void') {
    for (const { _id: { game, half } } of report.rows) {
      const key = `${game}:${half}`;
      if (Object.hasOwn(winners, key)) continue;
      winners[key] = winningValue({ game, half }, result);
    }
  }
  res.json({ state, totals, rows: report.rows, entries: report.entries, winners });
}));
practiceAdmin.post('/void', ah(async (req, res) => {
  const { marketId, date } = roundQuery(req.body);
  await voidRound(marketId, date, req.body.reason, req.admin.email);
  res.json({ ok: true });
}));
