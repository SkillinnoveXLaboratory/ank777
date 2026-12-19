import mongoose from 'mongoose';
import { config } from './config.js';
import { Market, Notification, Result, Settings, User } from './models.js';
import { dateKey, visibleResult } from './results.js';
import { cost, games, maxEntryPoints, currentRound, motorCoverage, practiceWindow, reachedCutoff, runningDay, sortMotorDigits, validPick, winningValue } from './practice-rules.js';
import { httpError } from './services.js';

const { Schema, model } = mongoose;
const ref = Schema.Types.ObjectId;
const walletLimit = 1_000_000_000;
const ledgerLimit = Number.MAX_SAFE_INTEGER;
const roundSchema = new Schema({
  marketId: ref, date: String, openTime: String, closeTime: String, days: [Number],
  count: { type: Number, default: 0 }, voided: { type: Boolean, default: false },
  reason: String, actor: String,
}, { timestamps: true });
roundSchema.index({ marketId: 1, date: 1 }, { unique: true });
const entrySchema = new Schema({
  roundId: { type: ref, index: true }, userId: ref, marketId: ref, marketName: String,
  date: String, game: String, half: String, value: String, requestId: String,
  coverage: { type: [String], default: undefined }, winningPick: String,
  cost: Number, unitPoints: Number, award: Number, credited: { type: Number, default: 0 },
  status: { type: String, default: 'pending', index: true },
}, { timestamps: true });
entrySchema.index({ userId: 1, requestId: 1 }, { unique: true });
entrySchema.index({ userId: 1, _id: -1 });
const ledgerSchema = new Schema({
  userId: ref, delta: Number, balance: Number, kind: String, reason: String, actor: String,
  entryId: ref, requestId: String, paymentOrderId: ref,
}, { timestamps: true });
ledgerSchema.index({ userId: 1, _id: -1 });
ledgerSchema.index({ userId: 1, requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } });
const walletSchema = new Schema({ _id: ref, balance: { type: Number, default: 0 } });

export const Round = model('PracticeRound', roundSchema);
export const Entry = model('PracticeEntry', entrySchema);
export const Ledger = model('PracticeLedger', ledgerSchema);
export const Wallet = model('PracticeWallet', walletSchema);

export const validId = (id) => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
export const validRequest = (id) => typeof id === 'string' && /^[a-zA-Z0-9-]{16,80}$/.test(id);
export const validDate = (date) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
  && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;

export function withMarket(id, fn) {
  return mongoose.connection.transaction(async (session) => {
    const market = await Market.findByIdAndUpdate(id, { $inc: { practiceRevision: 1 } }, { new: true, session });
    if (!market) throw httpError(404, 'Market not found.');
    return fn(market, session);
  });
}

export async function changePoints(userId, delta, fields, session, minimum = -Infinity) {
  const user = await User.updateOne(
    { _id: userId, ...(['entry', 'top_up'].includes(fields.kind) ? { active: true } : {}) },
    { $inc: { practiceRevision: 1 } }, { session, timestamps: false },
  );
  if (!user.matchedCount) throw httpError(409, 'Account unavailable.');
  // The wallet key is the user ID. The upsert and ledger share one transaction.
  await Wallet.updateOne({ _id: userId }, { $setOnInsert: { balance: 0 } }, { upsert: true, session });
  // Earned points and refunds can take a balance above the top-up limit.
  const maxBalance = delta > 0 && !['win', 'refund'].includes(fields.kind) ? walletLimit : ledgerLimit;
  const wallet = await Wallet.findOneAndUpdate({
    _id: userId,
    balance: {
      $gte: Math.max(minimum, -ledgerLimit - Math.min(delta, 0)),
      $lte: maxBalance - Math.max(delta, 0),
    },
  }, { $inc: { balance: delta } }, { new: true, session });
  if (!wallet) throw httpError(409, 'Insufficient points or wallet limit exceeded.');
  const [row] = await Ledger.create([{ userId, delta, balance: wallet.balance, ...fields }], { session });
  return row;
}

export async function walletPage(userId, cursor) {
  const filter = { userId, ...(validId(cursor) ? { _id: { $lt: cursor } } : {}) };
  const [wallet, rows] = await Promise.all([
    Wallet.findById(userId), Ledger.find(filter).select('-actor -requestId').sort({ _id: -1 }).limit(51),
  ]);
  return { balance: wallet?.balance ?? 0, rows: rows.slice(0, 50), next: rows.length > 50 ? String(rows[49]._id) : null };
}

export async function addPracticePoints(userId, { points, requestId } = {}) {
  if (config.upiManualTopUps) throw httpError(409, 'Add points from the UPI checkout.');
  if (!Number.isSafeInteger(points) || points < 1 || points > walletLimit || !validRequest(requestId)) {
    throw httpError(400, 'Enter a whole number from 1 to 1,000,000,000 points and a valid request ID.');
  }
  return mongoose.connection.transaction(async (session) => {
    const existing = await Ledger.findOne({ userId, requestId }).session(session);
    if (existing) {
      if (existing.kind !== 'top_up' || existing.delta !== points) throw httpError(409, 'This points request ID was already used.');
      return existing;
    }
    return changePoints(userId, points, { kind: 'top_up', reason: 'Added from Practice Wallet', requestId }, session);
  });
}

export async function adjustPoints(userId, body, actor) {
  const { delta, requestId } = body;
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (!validId(userId) || !validRequest(requestId) || !Number.isSafeInteger(delta) || !delta
    || Math.abs(delta) > 100_000 || !reason || reason.length > 200) throw httpError(400, 'Enter a whole-point adjustment and a reason (up to 200 characters).');
  return mongoose.connection.transaction(async (session) => {
    const user = await User.updateOne({ _id: userId }, { $inc: { practiceRevision: 1 } }, { session, timestamps: false });
    if (!user.matchedCount) throw httpError(404, 'User not found.');
    const existing = await Ledger.findOne({ userId, requestId }).session(session);
    if (existing) {
      if (existing.kind !== 'adjustment' || existing.delta !== delta || existing.reason !== reason) throw httpError(409, 'Adjustment ID already used.');
      return existing;
    }
    return changePoints(userId, delta, { kind: 'adjustment', actor, reason, requestId }, session, delta < 0 ? -delta : -Infinity);
  });
}

export async function gameCatalog(session = null) {
  const settings = await Settings.findOne({ key: 'app' }).select('+gameRates').session(session);
  return Object.fromEntries(Object.entries(games).map(([game, rule]) => [
    game, { ...rule, award: settings?.gameRates?.get(game) ?? rule.award },
  ]));
}

export async function offer(market, now = new Date(), session = null) {
  const date = currentRound(market, now);
  const round = await Round.findOne({ marketId: market._id, date }).session(session);
  const result = await Result.findOne({ marketId: market._id, marketDate: date }).session(session);
  return { round, date, ...practiceWindow(market, date, round, result, now), cost };
}

export async function placeEntry(userId, body) {
  const { marketId, requestId, date, game, half, points = cost, rate, values } = body;
  if (!Number.isSafeInteger(points) || points < cost || points > maxEntryPoints) {
    throw httpError(400, `Enter a whole number between ${cost} and ${maxEntryPoints} points.`);
  }
  if (!validId(marketId) || !validRequest(requestId) || !validDate(date)) {
    throw httpError(400, 'Invalid market, session or selection.');
  }
  const rule = typeof game === 'string' && Object.hasOwn(games, game) ? games[game] : undefined;
  let bulkPicks;
  if (values !== undefined) {
    if (!rule?.bulkLimit || body.value !== undefined || !Array.isArray(values)
      || values.length < 2 || values.length > rule.bulkLimit || new Set(values).size !== values.length
      || !values.every((number) => validPick(game, half, number))) {
      throw httpError(400, 'Select at least two different numbers valid for this bulk game and session.');
    }
    bulkPicks = [...values].sort();
  } else if (!validPick(game, half, body.value)) {
    throw httpError(400, 'Invalid market, session or selection.');
  }
  const value = rule.motor ? sortMotorDigits(body.value) : bulkPicks?.join(', ') ?? body.value;
  const coverage = rule.motor ? motorCoverage(game, value) : bulkPicks;
  const totalCost = points * (coverage?.length ?? 1);
  return withMarket(marketId, async (market, session) => {
    const existing = await Entry.findOne({ userId, requestId }).session(session);
    if (existing) {
      if (String(existing.marketId) !== marketId || existing.game !== game || existing.half !== half
        || existing.value !== value || existing.date !== date || (existing.unitPoints ?? cost) !== points) throw httpError(409, 'Entry ID already used.');
      return existing;
    }
    const current = await offer(market, new Date(), session);
    if (date === current.date && current.reason === 'full') throw httpError(409, 'This round has reached its entry limit.');
    if (date !== current.date || !current[half]) throw httpError(409, 'This session is closed. Refresh for the current round.');
    const awardRate = (await gameCatalog(session))[game].award;
    if (rate !== undefined && rate !== awardRate) throw httpError(409, 'The game rate changed. Refresh and review the new rate.');
    const award = Math.floor(points * awardRate / cost);
    const round = current.round || new Round({
      marketId, date, openTime: market.openTime, closeTime: market.closeTime, days: market.days,
    });
    round.count += 1;
    await round.save({ session });
    const [entry] = await Entry.create([{
      roundId: round._id, userId, marketId, marketName: market.name, date, game, half, value,
      requestId, coverage, cost: totalCost, unitPoints: points, award,
    }], { session });
    await changePoints(userId, -totalCost, { kind: 'entry', entryId: entry._id, reason: market.name }, session, totalCost);
    return entry;
  });
}

export async function checkPublication(market, date, half, at, previous, session) {
  const round = await Round.findOne({ marketId: market._id, date }).session(session);
  if (previous && round && !round.voided) throw httpError(409, 'Void and refund the practice round before changing a played result.');
  if (round?.voided) return;
  if ((round || market.practice) && !reachedCutoff(round || market, date, half, at)) {
    throw httpError(409, 'This result cannot go live before the entry cutoff.');
  }
  if ((round || market.practice) && !runningDay(round || market, date)) {
    throw httpError(409, 'This market does not run on the selected date.');
  }
}

export async function settleRound(roundId, now = new Date()) {
  const snapshot = await Round.findById(roundId);
  if (!snapshot || snapshot.voided) return;
  await withMarket(String(snapshot.marketId), async (_market, session) => {
    const round = await Round.findById(roundId).session(session);
    if (round.voided) return;
    const result = visibleResult(await Result.findOne({ marketId: round.marketId, marketDate: round.date }).session(session), now);
    if (!result) return;
    const pending = await Entry.find({ roundId, status: 'pending', ...(!result.complete ? { half: 'open' } : {}) }).session(session);
    for (const entry of pending) {
      const published = winningValue(entry, result);
      const won = entry.coverage ? entry.coverage.includes(published) : published === entry.value;
      entry.status = won ? 'won' : 'lost';
      if (won) {
        if (entry.coverage) entry.winningPick = published;
        const rule = games[entry.game];
        const gameLabel = rule.bulkLimit && entry.coverage ? `${rule.label} Bulk` : rule.label;
        entry.credited = entry.award;
        await changePoints(entry.userId, entry.award, { kind: 'win', entryId: entry._id, reason: entry.marketName }, session);
        await Notification.create([{
          userId: entry.userId, entryId: entry._id, marketId: entry.marketId, type: 'practice',
          title: 'Congratulations! Your entry passed',
          body: `${entry.marketName} · ${gameLabel} · ${published}. You won ${entry.award.toLocaleString('en-IN')} demo points.`,
          createdBy: 'system',
        }], { session });
      }
      await entry.save({ session });
    }
  });
}

export async function settleDue(now = new Date()) {
  const pending = Entry.aggregate([
    { $match: { status: 'pending', date: { $lte: dateKey(now) } } },
    { $group: { _id: '$roundId' } },
    { $lookup: { from: Round.collection.name, localField: '_id', foreignField: '_id', as: 'round' } },
    { $unwind: '$round' },
    { $lookup: { from: Result.collection.name, let: { marketId: '$round.marketId', date: '$round.date' }, pipeline: [
      { $match: { $expr: { $and: [{ $eq: ['$marketId', '$$marketId'] }, { $eq: ['$marketDate', '$$date'] }] }, openPanna: { $type: 'string' }, openAt: { $not: { $gt: now } } } },
    ], as: 'result' } },
    { $match: { 'result.0': { $exists: true }, 'round.voided': false } },
  ]).cursor();
  for await (const { _id } of pending) {
    try { await settleRound(_id, now); } catch (error) { console.error('Practice settlement failed', String(_id), error.message); }
  }
}

export async function voidRound(marketId, date, reason, actor) {
  if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 200) throw httpError(400, 'A reason of 1 to 200 characters is required.');
  reason = reason.trim();
  return withMarket(marketId, async (_market, session) => {
    const round = await Round.findOne({ marketId, date }).session(session);
    if (!round) throw httpError(404, 'Practice round not found.');
    if (round.voided) return;
    for (const entry of await Entry.find({ roundId: round._id }).session(session)) {
      if (entry.credited) await changePoints(entry.userId, -entry.credited, { kind: 'reversal', reason, actor, entryId: entry._id }, session);
      await changePoints(entry.userId, entry.cost, { kind: 'refund', reason, actor, entryId: entry._id }, session);
      await Notification.deleteOne({ userId: entry.userId, entryId: entry._id, type: 'practice' }).session(session);
      entry.status = 'void';
      await entry.save({ session });
    }
    Object.assign(round, { voided: true, reason, actor });
    await round.save({ session });
  });
}
