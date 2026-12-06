import { Router } from 'express';
import mongoose from 'mongoose';
import { Activity, DATE, Market, Notification, Result, Settings, SlotResult, Ticket, TIME, User } from '../models.js';
import { addDays, ankOf, dateKey, isValidJodi, isValidPanna, marketDisplayDate, minutesNow, publicMarket, visibleResult } from '../results.js';
import { ah, cleanUser, getSettings, httpError, logActivity, notify, notifyDueResults, requireAdmin } from '../services.js';
import { checkPublication, Round, settleRound, validDate, withMarket } from '../practice.js';
import { currentRound, reachedCutoff } from '../practice-rules.js';
import { approveUpiTopUp, pendingUpiFilter, reviewUpiDeposit, UpiTopUp, upiTopUpConfig, upiTopUpView } from '../upi-top-ups.js';

const r = Router();
r.use(requireAdmin);
const who = (req) => req.admin.email;
const oid = (id, what = 'Record') => { if (!mongoose.isValidObjectId(id)) throw httpError(404, `${what} not found.`); return id; };
const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);

function parsePublishAt(v) {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw httpError(400, 'Invalid schedule time.');
  if (d.getTime() > Date.now() + 2 * 86_400_000) throw httpError(400, 'Results can be scheduled at most 48 hours ahead.');
  if (d <= new Date()) throw httpError(400, 'Choose a future publish time or publish immediately.');
  return d;
}

// ---- dashboard -------------------------------------------------------------
r.get('/dashboard', ah(async (_req, res) => {
  const now = new Date();
  const today = dateKey(now);
  const startOfDay = new Date(Date.now() - minutesNow(now) * 60_000);
  const [users, activeUsers, newUsers, markets, todays, openTickets, sentToday, recentUsers, activity] = await Promise.all([
    User.countDocuments(), User.countDocuments({ active: true }), User.countDocuments({ createdAt: { $gte: startOfDay } }),
    Market.find({ active: true }).sort({ sortOrder: 1, openTime: 1 }), Result.find({ marketDate: { $in: [today, addDays(today, -1)] } }),
    Ticket.countDocuments({ status: 'open' }), Notification.countDocuments({ createdAt: { $gte: startOfDay } }),
    User.find().sort({ createdAt: -1 }).limit(5), Activity.find().sort({ createdAt: -1 }).limit(8),
  ]);
  const byMarket = new Map(todays.map((x) => [`${x.marketId}:${x.marketDate}`, x]));
  const board = markets.map((m) => {
    const date = marketDisplayDate(m, now);
    const result = byMarket.get(`${m._id}:${date}`);
    const row = publicMarket(m, result, now);
    const needsOpen = row.status !== 'holiday' && reachedCutoff(m, date, 'open', now) && !result?.openPanna;
    const needsClose = row.status === 'closed' && !result?.closePanna;
    return { ...row, pending: needsOpen || needsClose };
  });
  res.json({
    users, activeUsers, newUsers, markets: markets.length, openTickets, sentToday,
    declared: board.filter((b) => b.text.indexOf('*') === -1).length, pending: board.filter((b) => b.pending).length,
    board, recentUsers: recentUsers.map(cleanUser), activity,
  });
}));

// ---- markets ---------------------------------------------------------------
function marketBody(b, partial = false) {
  const out = {};
  if (!partial || b.name !== undefined) { out.name = str(b.name, 40).toUpperCase(); if (out.name.length < 3) throw httpError(400, 'Market name must be at least 3 characters.'); }
  for (const k of ['openTime', 'closeTime']) if (!partial || b[k] !== undefined) { if (!TIME.test(b[k] || '')) throw httpError(400, 'Times must be HH:MM (24-hour).'); out[k] = b[k]; }
  if (b.days !== undefined) { const days = [...new Set((b.days || []).map(Number))].filter((d) => d >= 0 && d <= 6); if (!days.length) throw httpError(400, 'Choose at least one running day.'); out.days = days.sort(); }
  if (b.active !== undefined) out.active = !!b.active;
  if (typeof b.practice === 'boolean') out.practice = b.practice;
  if (b.sortOrder !== undefined) out.sortOrder = Number(b.sortOrder) || 0;
  return out;
}

r.get('/markets', ah(async (_req, res) => res.json(await Market.find().sort({ sortOrder: 1, openTime: 1, name: 1 }))));
r.post('/markets', ah(async (req, res) => {
  const body = marketBody(req.body);
  if (body.openTime === body.closeTime) throw httpError(400, 'Open and close times must differ.');
  const m = await Market.create(body);
  logActivity(who(req), 'Created market', m.name, `${m.openTime}–${m.closeTime}`);
  res.status(201).json(m);
}));
r.patch('/markets/:id', ah(async (req, res) => {
  const changes = marketBody(req.body, true);
  const m = await withMarket(oid(req.params.id, 'Market'), async (market, session) => {
    const date = currentRound(market, new Date());
    const round = await Round.findOne({ marketId: market._id, date }).session(session);
    const schedulingChange = ['openTime', 'closeTime', 'days'].some((key) =>
      changes[key] !== undefined && JSON.stringify(changes[key]) !== JSON.stringify(market[key]));
    if (schedulingChange && round && !round.voided && !reachedCutoff(round, date, 'close', new Date())) {
      throw httpError(409, 'The current round already has entries. Wait for its close cutoff before changing its schedule.');
    }
    Object.assign(market, changes);
    if (market.openTime === market.closeTime) throw httpError(400, 'Open and close times must differ.');
    return market.save({ session });
  });
  logActivity(who(req), 'Updated market', m.name, JSON.stringify(req.body).slice(0, 200));
  res.json(m);
}));
r.delete('/markets/:id', ah(async (req, res) => {
  const m = await withMarket(oid(req.params.id, 'Market'), async (market, session) => {
    if (await Result.exists({ marketId: market._id }).session(session)
      || await Round.exists({ marketId: market._id }).session(session)) throw httpError(409, 'This market has history. Deactivate it instead of deleting.');
    await market.deleteOne({ session });
    return market;
  });
  logActivity(who(req), 'Deleted market', m.name);
  res.json({ ok: true });
}));

// ---- results ---------------------------------------------------------------
const rawResult = (x, now) => x && ({
  id: String(x._id), date: x.marketDate,
  openPanna: x.openPanna || null, openAnk: x.openPanna ? ankOf(x.openPanna) : null, openAt: x.openAt || null, openLive: !!x.openPanna && (!x.openAt || x.openAt <= now),
  closePanna: x.closePanna || null, closeAnk: x.closePanna ? ankOf(x.closePanna) : null, closeAt: x.closeAt || null, closeLive: !!x.closePanna && (!x.closeAt || x.closeAt <= now),
  text: visibleResult(x, now)?.text || null, updatedAt: x.updatedAt, history: x.history,
});

r.get('/results', ah(async (req, res) => {
  const now = new Date();
  const date = DATE.test(req.query.date || '') ? req.query.date : dateKey(now);
  const markets = await Market.find().sort({ active: -1, sortOrder: 1, openTime: 1 });
  const results = await Result.find({ marketDate: date });
  const byMarket = new Map(results.map((x) => [String(x.marketId), x]));
  const today = dateKey(now);
  res.json({ date, today, rows: markets.map((m) => ({
    market: { id: String(m._id), name: m.name, openTime: m.openTime, closeTime: m.closeTime, active: m.active },
    canSchedule: date === today || date === marketDisplayDate(m, now),
    result: rawResult(byMarket.get(String(m._id)), now),
  })) });
}));

r.get('/results/history', ah(async (req, res) => {
  const now = new Date();
  const m = await Market.findById(oid(req.query.marketId, 'Market'));
  if (!m) throw httpError(404, 'Market not found.');
  const limit = Math.min(Number(req.query.limit) || 60, 400);
  const rows = await Result.find({ marketId: m._id }).sort({ marketDate: -1 }).limit(limit);
  res.json({ market: { id: String(m._id), name: m.name }, rows: rows.map((x) => rawResult(x, now)) });
}));

r.put('/results', ah(async (req, res) => {
  const now = new Date();
  const today = dateKey(now);
  const { marketId, half } = req.body;
  const date = req.body.date || today;
  const panna = String(req.body.panna || '');
  if (!validDate(date) || date > today) throw httpError(400, 'Choose today or a past date.');
  if (!['open', 'close'].includes(half)) throw httpError(400, 'Choose open or close.');
  if (!isValidPanna(panna)) throw httpError(400, 'Invalid panna. Use 3 digits in ascending order where 0 counts as 10 (e.g. 128, 190, 550).');
  const market = await Market.findById(oid(marketId, 'Market'));
  if (!market) throw httpError(404, 'Market not found.');
  const publishAt = parsePublishAt(req.body.publishAt);
  const activeOvernight = date < today && date === marketDisplayDate(market, now);
  if (publishAt && date !== today && !activeOvernight) throw httpError(400, 'Only current market rounds can be scheduled.');

  const backfill = date < today && !activeOvernight;
  const { doc, prev } = await withMarket(String(market._id), async (locked, session) => {
    let row = await Result.findOne({ marketId: locked._id, marketDate: date }).session(session);
    if (half === 'close' && !row?.openPanna) throw httpError(400, 'Publish the open result first.');
    if (!row) row = new Result({ marketId: locked._id, marketDate: date });
    const previous = row[half + 'Panna'];
    if (previous === panna && Number(row[half + 'At'] || 0) === Number(publishAt || 0)) return { doc: row, prev: previous };
    await checkPublication(locked, date, half, publishAt || now, previous, session);
    row[half + 'Panna'] = panna;
    row[half + 'At'] = half === 'close' && row.openAt > (publishAt || now) ? row.openAt : publishAt;
    if (backfill) row[half + 'Notified'] = true;
    else if (previous !== panna) row[half + 'Notified'] = false;
    row.publishedBy = who(req);
    row.history.push({ at: now, by: who(req), action: previous ? 'edit' : 'publish', half, value: panna });
    await row.save({ session });
    return { doc: row, prev: previous };
  });
  const round = await Round.findOne({ marketId: market._id, date });
  if (round) await settleRound(round._id).catch((e) => console.error('Practice settlement deferred', e.message));

  const label = `${market.name} ${date} ${half}`;
  logActivity(who(req), prev ? 'Edited result' : publishAt ? 'Scheduled result' : 'Published result', label, `${prev ? `${prev} → ` : ''}${panna}${publishAt ? ` at ${publishAt.toISOString()}` : ''}`);
  if (!backfill && !publishAt) {
    if (prev && prev !== panna) {
      await Result.updateOne({ _id: doc._id }, { [`${half}Notified`]: true });
      const v = visibleResult(await Result.findById(doc._id), now);
      await notify({ title: `${market.name} result corrected`, body: `Updated result: ${v?.text}`, type: 'result', marketId: market._id, createdBy: who(req) });
    } else await notifyDueResults(now);
  }
  res.json(rawResult(await Result.findById(doc._id), new Date()));
}));

r.delete('/results/:id/:half', ah(async (req, res) => {
  const snapshot = await Result.findById(oid(req.params.id, 'Result'));
  if (!snapshot) throw httpError(404, 'Result not found.');
  const { half } = req.params;
  if (!['open', 'close'].includes(half)) throw httpError(400, 'Invalid half.');
  const { prev, name } = await withMarket(String(snapshot.marketId), async (market, session) => {
    const doc = await Result.findById(snapshot._id).session(session);
    if (!doc) throw httpError(404, 'Result not found.');
    if (half === 'open' && doc.closePanna) throw httpError(400, 'Remove the close result first.');
    if (await Round.exists({ marketId: market._id, date: doc.marketDate, voided: false }).session(session)) {
      throw httpError(409, 'Void and refund the practice round before removing a played result.');
    }
    const value = doc[half + 'Panna'];
    doc[half + 'Panna'] = undefined;
    doc[half + 'At'] = undefined;
    doc[half + 'Notified'] = false;
    doc.history.push({ at: new Date(), by: who(req), action: 'remove', half, value });
    if (!doc.openPanna && !doc.closePanna) await doc.deleteOne({ session });
    else await doc.save({ session });
    return { prev: value, name: market.name };
  });
  logActivity(who(req), 'Removed result', `${name} ${snapshot.marketDate} ${half}`, prev);
  res.json({ ok: true });
}));

// Bulk history import: one "YYYY-MM-DD,123-45-678" per line, past dates only, never overwrites.
r.post('/results/import', ah(async (req, res) => {
  const market = await Market.findById(oid(req.body.marketId, 'Market'));
  if (!market) throw httpError(404, 'Market not found.');
  const today = dateKey(new Date());
  const lines = String(req.body.rows || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 1000);
  const errors = []; let added = 0, skipped = 0;
  for (const [i, line] of lines.entries()) {
    const m = line.match(/^(\d{4}-\d{2}-\d{2})\s*[,;\s]\s*(\d{3})-(\d{2})-(\d{3})$/);
    if (!m) { errors.push(`Line ${i + 1}: format must be YYYY-MM-DD,123-45-678`); continue; }
    const [, date, open, jodi, close] = m;
    if (!validDate(date) || date >= today) { errors.push(`Line ${i + 1}: only valid past dates can be imported`); continue; }
    if (!isValidPanna(open) || !isValidPanna(close) || !isValidJodi(jodi) || `${ankOf(open)}${ankOf(close)}` !== jodi) { errors.push(`Line ${i + 1}: panna/jodi do not match`); continue; }
    const r0 = await withMarket(String(market._id), async (locked, session) => {
      if (await Round.exists({ marketId: locked._id, date }).session(session)
        || !reachedCutoff(locked, date, 'close', new Date())) return { upsertedCount: 0 };
      return Result.updateOne({ marketId: locked._id, marketDate: date }, { $setOnInsert: { openPanna: open, closePanna: close, openNotified: true, closeNotified: true, publishedBy: who(req), history: [{ at: new Date(), by: who(req), action: 'import', half: 'both', value: `${open}-${jodi}-${close}` }] } }, { upsert: true, session });
    });
    if (r0.upsertedCount) added++; else skipped++;
  }
  logActivity(who(req), 'Imported history', market.name, `${added} added, ${skipped} skipped, ${errors.length} errors`);
  res.json({ added, skipped, errors: errors.slice(0, 50) });
}));

// ---- starline / jackpot ------------------------------------------------------
r.get('/slots', ah(async (req, res) => {
  const kind = req.query.kind === 'jackpot' ? 'jackpot' : 'starline';
  const now = new Date();
  const date = DATE.test(req.query.date || '') ? req.query.date : dateKey(now);
  const s = await getSettings();
  const rows = await SlotResult.find({ kind, date });
  const byTime = new Map(rows.map((x) => [x.time, x]));
  const times = [...new Set([...s[kind].times, ...rows.map((x) => x.time)])].sort();
  res.json({ kind, date, name: s[kind].name, rows: times.map((time) => { const x = byTime.get(time); return { time, id: x ? String(x._id) : null, value: x?.value || null, publishAt: x?.publishAt || null, live: !!x && (!x.publishAt || x.publishAt <= now) }; }) });
}));
r.put('/slots', ah(async (req, res) => {
  const kind = req.body.kind;
  if (!['starline', 'jackpot'].includes(kind)) throw httpError(400, 'Invalid game.');
  const today = dateKey(new Date());
  const date = req.body.date || today;
  if (!DATE.test(date) || date > today) throw httpError(400, 'Choose today or a past date.');
  if (!TIME.test(req.body.time || '')) throw httpError(400, 'Invalid time.');
  const value = String(req.body.value || '');
  if (kind === 'starline' ? !isValidPanna(value) : !isValidJodi(value)) throw httpError(400, kind === 'starline' ? 'Enter a valid 3-digit panna.' : 'Enter a 2-digit jodi.');
  const publishAt = parsePublishAt(req.body.publishAt);
  const doc = await SlotResult.findOneAndUpdate({ kind, date, time: req.body.time }, { value, publishAt, publishedBy: who(req) }, { upsert: true, new: true, runValidators: true });
  logActivity(who(req), `Published ${kind}`, `${date} ${req.body.time}`, value);
  res.json(doc);
}));
r.delete('/slots/:id', ah(async (req, res) => {
  const doc = await SlotResult.findByIdAndDelete(oid(req.params.id));
  if (!doc) throw httpError(404, 'Not found.');
  logActivity(who(req), `Removed ${doc.kind}`, `${doc.date} ${doc.time}`, doc.value);
  res.json({ ok: true });
}));

// ---- notifications -----------------------------------------------------------
r.get('/notifications', ah(async (_req, res) => res.json(await Notification.find({ userId: null }).sort({ createdAt: -1 }).limit(100))));
r.post('/notifications', ah(async (req, res) => {
  const title = str(req.body.title, 120), body = str(req.body.body, 500);
  const type = ['announce', 'market', 'result'].includes(req.body.type) ? req.body.type : 'announce';
  if (title.length < 3 || body.length < 3) throw httpError(400, 'Enter a title and message.');
  const n = await notify({ title, body, type, createdBy: who(req) });
  logActivity(who(req), 'Sent notification', title);
  res.status(201).json(n);
}));
r.delete('/notifications/:id', ah(async (req, res) => {
  const n = await Notification.findOneAndDelete({ _id: oid(req.params.id), userId: null });
  if (!n) throw httpError(404, 'Not found.');
  logActivity(who(req), 'Deleted notification', n.title);
  res.json({ ok: true });
}));

// ---- settings ----------------------------------------------------------------
r.get('/settings', ah(async (_req, res) => res.json(await getSettings())));
r.put('/settings', ah(async (req, res) => {
  const s = await getSettings();
  const b = req.body;
  if (b.appName !== undefined) { const n = str(b.appName, 40); if (n.length < 2) throw httpError(400, 'App name is too short.'); s.appName = n; }
  for (const k of ['tagline', 'announcement', 'about', 'disclaimer']) if (b[k] !== undefined) s[k] = str(b[k], k === 'announcement' ? 400 : 2000);
  if (b.contacts) for (const k of ['whatsapp', 'phone', 'email', 'hours']) if (b.contacts[k] !== undefined) s.contacts[k] = str(b.contacts[k], 80);
  if (Array.isArray(b.faqs)) s.faqs = b.faqs.slice(0, 30).map((f) => ({ q: str(f.q, 200), a: str(f.a, 1000) })).filter((f) => f.q && f.a);
  if (Array.isArray(b.banners)) s.banners = b.banners.slice(0, 10).map((x) => ({ title: str(x.title, 80), imageUrl: str(x.imageUrl, 500), link: str(x.link, 500), active: x.active !== false })).filter((x) => /^https:\/\//.test(x.imageUrl));
  for (const kind of ['starline', 'jackpot']) {
    const g = b[kind]; if (!g) continue;
    if (g.name !== undefined) s[kind].name = str(g.name, 40) || s[kind].name;
    if (g.enabled !== undefined) s[kind].enabled = !!g.enabled;
    if (Array.isArray(g.times)) { const bad = g.times.find((t) => !TIME.test(t)); if (bad) throw httpError(400, `Invalid time "${bad}" — use HH:MM.`); s[kind].times = [...new Set(g.times)].sort(); }
  }
  await s.save();
  logActivity(who(req), 'Updated settings', Object.keys(b).join(', '));
  res.json(s);
}));

// ---- bank -------------------------------------------------------------------
r.get('/bank', ah(async (_req, res) => {
  const settings = await Settings.findOne({ key: 'app' }).select('+merchantUpi').lean();
  res.set('Cache-Control', 'no-store');
  res.json({ merchantName: '', upiId: '', merchantCode: '', ...settings?.merchantUpi });
}));

r.put('/bank', ah(async (req, res) => {
  const merchantName = typeof req.body?.merchantName === 'string' ? req.body.merchantName.trim() : '';
  const upiId = typeof req.body?.upiId === 'string' ? req.body.upiId.trim() : '';
  const suppliedCode = req.body?.merchantCode;
  const merchantCode = typeof suppliedCode === 'string' ? suppliedCode.trim() : '';
  if (!merchantName || merchantName.length > 80 || /[\x00-\x1f\x7f]/u.test(merchantName)) {
    throw httpError(400, 'Enter a merchant display name of up to 80 characters.');
  }
  if (upiId.length > 160 || !/^[a-z0-9][a-z0-9._+-]*@[a-z0-9][a-z0-9.-]*$/i.test(upiId)) {
    throw httpError(400, 'Enter a merchant UPI ID in the format name@provider.');
  }
  if ((suppliedCode !== undefined && typeof suppliedCode !== 'string') || (merchantCode && !/^\d{4}$/.test(merchantCode))) {
    throw httpError(400, 'Enter the four-digit merchant category code supplied by your provider.');
  }
  const settings = await getSettings();
  const storedCode = suppliedCode !== undefined ? merchantCode : {
    $cond: [
      { $eq: ['$merchantUpi.upiId', { $literal: upiId }] },
      { $ifNull: ['$merchantUpi.merchantCode', ''] },
      '',
    ],
  };
  const saved = await Settings.findByIdAndUpdate(settings._id, [{
    $set: { merchantUpi: { merchantName: { $literal: merchantName }, upiId: { $literal: upiId }, merchantCode: storedCode } },
  }], { new: true }).select('+merchantUpi').lean();
  await logActivity(who(req), 'Updated merchant UPI details');
  res.set('Cache-Control', 'no-store');
  res.json(saved.merchantUpi);
}));

function bankAccountFields(account) {
  return {
    accountHolder: account?.accountHolder ?? '',
    bankName: account?.bankName ?? '',
    ifsc: account?.ifsc ?? '',
    accountLast4: account?.accountNumber?.slice(-4) ?? '',
  };
}

r.get('/bank/account', ah(async (_req, res) => {
  const settings = await Settings.findOne({ key: 'app' }).select('+bankAccount').lean();
  res.set('Cache-Control', 'no-store');
  res.json(bankAccountFields(settings?.bankAccount));
}));

r.put('/bank/account', ah(async (req, res) => {
  const input = (name) => typeof req.body?.[name] === 'string' ? req.body[name].trim() : '';
  const accountHolder = input('accountHolder');
  const bankName = input('bankName');
  const ifsc = input('ifsc').toUpperCase();
  const accountNumber = input('accountNumber');
  if (!accountHolder || !bankName || [accountHolder, bankName].some((name) => name.length > 120 || /[\x00-\x1f\x7f]/u.test(name))) {
    throw httpError(400, 'Enter the account holder and bank name.');
  }
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) throw httpError(400, 'Enter a valid 11-character IFSC.');
  if (req.body?.accountNumber != null && typeof req.body.accountNumber !== 'string') {
    throw httpError(400, 'Enter the account number as digits.');
  }
  if (accountNumber && !/^\d{5,32}$/.test(accountNumber)) throw httpError(400, 'Enter a valid account number using digits only.');

  const { _id } = await getSettings();
  const saved = await Settings.findOneAndUpdate(
    { _id, ...(!accountNumber && { 'bankAccount.accountNumber': { $exists: true } }) },
    { $set: {
      'bankAccount.accountHolder': accountHolder,
      'bankAccount.bankName': bankName,
      'bankAccount.ifsc': ifsc,
      ...(accountNumber && { 'bankAccount.accountNumber': accountNumber }),
    } },
    { new: true },
  ).select('+bankAccount').lean();
  if (!saved) throw httpError(400, 'Enter the account number for the first save.');
  await logActivity(who(req), 'Updated bank account details');
  res.set('Cache-Control', 'no-store');
  res.json(bankAccountFields(saved.bankAccount));
}));

r.get('/bank/top-ups', ah(async (req, res) => {
  const status = req.query.status;
  const limit = 30;
  const filter = status === 'approved' ? { approvedAt: { $exists: true } } : { ...pendingUpiFilter };
  if (status === 'no_deposit') filter.noDepositAt = { $exists: true };
  if (req.query.before) filter._id = { $lt: oid(req.query.before, 'Page') };
  const [checkout, orders] = await Promise.all([
    upiTopUpConfig(),
    UpiTopUp.find(filter).sort({ _id: -1 }).limit(limit + 1).populate('userId', 'name phone').lean(),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({
    ...checkout,
    orders: orders.slice(0, limit).map((order) => ({
      ...upiTopUpView(order),
      user: order.userId ?? (order.payerPhone ? { name: order.payerName, phone: order.payerPhone } : null),
      reportedReference: order.reportedReference, bankReference: order.bankReference,
      approvedBy: order.approvedBy, upiId: order.upiId,
    })),
    next: orders.length > limit ? String(orders[limit - 1]._id) : null,
  });
}));

r.post('/bank/top-ups/:id/approve', ah(async (req, res) => {
  res.json(await approveUpiTopUp(req.params.id, req.body, who(req)));
}));

r.put('/bank/top-ups/:id/review', ah(async (req, res) => {
  const state = req.body?.state;
  const { order, changed } = await reviewUpiDeposit(req.params.id, state, who(req));
  if (changed) await logActivity(who(req), state === 'no_deposit' ? 'Marked UPI deposit missing' : 'Reopened UPI top-up', order.id);
  res.json(order);
}));

// ---- users -------------------------------------------------------------------
r.get('/users', ah(async (req, res) => {
  const q = str(req.query.q, 40);
  const filter = q ? { $or: [{ phone: { $regex: q.replace(/\D/g, '') || '^$' } }, { name: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }] } : {};
  if (req.query.status === 'active') filter.active = true;
  if (req.query.status === 'disabled') filter.active = false;
  const page = Math.max(1, Number(req.query.page) || 1), limit = 25;
  const [total, items] = await Promise.all([User.countDocuments(filter), User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)]);
  res.json({ total, page, pages: Math.max(1, Math.ceil(total / limit)), items: items.map((u) => ({ ...cleanUser(u), lastSeenAt: u.lastSeenAt, devices: u.pushTokens.length })) });
}));
r.get('/users/:id', ah(async (req, res) => {
  const u = await User.findById(oid(req.params.id, 'User'));
  if (!u) throw httpError(404, 'User not found.');
  res.json({ user: { ...cleanUser(u), lastSeenAt: u.lastSeenAt, devices: u.pushTokens.length }, tickets: await Ticket.find({ userId: u._id }).sort({ createdAt: -1 }).limit(20) });
}));
r.patch('/users/:id', ah(async (req, res) => {
  const u = await User.findById(oid(req.params.id, 'User'));
  if (!u) throw httpError(404, 'User not found.');
  if (typeof req.body.active === 'boolean' && req.body.active !== u.active) {
    u.active = req.body.active;
    if (!u.active) { u.tokenVersion = (u.tokenVersion || 0) + 1; u.pushTokens = []; }
    logActivity(who(req), u.active ? 'Enabled user' : 'Disabled user', `${u.name} (${u.phone})`);
  }
  await u.save();
  res.json(cleanUser(u));
}));

// ---- support tickets -----------------------------------------------------------
r.get('/tickets', ah(async (req, res) => {
  const filter = ['open', 'answered', 'closed'].includes(req.query.status) ? { status: req.query.status } : {};
  res.json(await Ticket.find(filter).populate('userId', 'name phone').sort({ createdAt: -1 }).limit(200));
}));
r.patch('/tickets/:id', ah(async (req, res) => {
  const t = await Ticket.findById(oid(req.params.id, 'Ticket'));
  if (!t) throw httpError(404, 'Ticket not found.');
  if (req.body.reply !== undefined) { const reply = str(req.body.reply, 1000); if (reply.length < 2) throw httpError(400, 'Write a reply.'); t.reply = reply; t.repliedAt = new Date(); t.status = 'answered'; }
  if (['open', 'answered', 'closed'].includes(req.body.status)) t.status = req.body.status;
  await t.save();
  logActivity(who(req), 'Updated ticket', String(t._id), t.status);
  res.json(await t.populate('userId', 'name phone'));
}));

// ---- activity ----------------------------------------------------------------
r.get('/activity', ah(async (req, res) => res.json(await Activity.find().sort({ createdAt: -1 }).limit(Math.min(Number(req.query.limit) || 100, 500)))));

export default r;
