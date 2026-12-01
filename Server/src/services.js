import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { Activity, Market, Notification, Otp, Result, Settings, User } from './models.js';
import { ankOf, visibleResult } from './results.js';

// ---- helpers ---------------------------------------------------------------
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const httpError = (status, message) => Object.assign(new Error(message), { status });
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest();
export const safeEqual = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

// ---- auth ------------------------------------------------------------------
export const userToken = (u) => jwt.sign({ sub: String(u._id), role: 'user', v: u.tokenVersion || 0 }, config.jwtSecret, { expiresIn: '30d' });
export const adminToken = () => jwt.sign({ role: 'admin', email: config.adminEmail }, config.jwtSecret, { expiresIn: '8h' });
const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '');

export const requireUser = ah(async (req, res, next) => {
  let p;
  try { p = jwt.verify(bearer(req), config.jwtSecret); } catch { throw httpError(401, 'Please log in again.'); }
  if (p.role !== 'user') throw httpError(401, 'Please log in again.');
  const user = await User.findById(p.sub);
  if (!user || (user.tokenVersion || 0) !== p.v) throw httpError(401, 'Please log in again.');
  if (!user.active) throw httpError(403, 'Your account has been disabled. Contact support.');
  req.user = user;
  next();
});

export function requireAdmin(req, _res, next) {
  try {
    const p = jwt.verify(bearer(req), config.jwtSecret);
    if (p.role !== 'admin') throw new Error();
    req.admin = p;
    next();
  } catch { next(httpError(401, 'Administrator authentication required.')); }
}

export const cleanUser = (u) => ({ id: String(u._id), name: u.name, phone: u.phone, email: u.email || '', prefs: u.prefs, active: u.active, createdAt: u.createdAt });

export const logActivity = (admin, action, target = '', details = '') => Activity.create({ admin, action, target, details }).catch((e) => console.error('activity log failed', e.message));

// ---- settings --------------------------------------------------------------
export async function getSettings() {
  const s = await Settings.findOneAndUpdate({ key: 'app' }, { $setOnInsert: { key: 'app', appName: config.appName } }, { upsert: true, new: true });
  return s;
}

// ---- OTP -------------------------------------------------------------------
const otpHash = (phone, purpose, code) => crypto.createHmac('sha256', config.jwtSecret).update(`${phone}|${purpose}|${code}`).digest('hex');

async function sendSms(phone, code) {
  const { msg91Key, msg91Template } = config.otp;
  if (!msg91Key || !msg91Template) return false;
  const url = `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(msg91Template)}&mobile=91${phone}&otp=${code}`;
  const r = await fetch(url, { method: 'POST', headers: { authkey: msg91Key, 'Content-Type': 'application/json' } });
  if (!r.ok) throw httpError(502, 'Could not send OTP SMS. Please try again.');
  return true;
}

export async function issueOtp(phone, purpose) {
  const recent = await Otp.findOne({ phone, purpose }).sort({ createdAt: -1 });
  if (recent && Date.now() - recent.createdAt.getTime() < 30_000) throw httpError(429, 'Please wait 30 seconds before requesting another OTP.');
  const code = String(crypto.randomInt(0, 10 ** config.otp.length)).padStart(config.otp.length, '0');
  const sent = await sendSms(phone, code);
  if (!sent && !config.otp.devMode) throw httpError(503, 'SMS service is not configured. Contact support.');
  await Otp.deleteMany({ phone, purpose });
  await Otp.create({ phone, purpose, codeHash: otpHash(phone, purpose, code), expiresAt: new Date(Date.now() + config.otp.ttlMinutes * 60_000) });
  if (!sent) console.log(`[OTP dev mode] ${purpose} code for ${phone}: ${code}`);
  return { length: config.otp.length, expiresInSeconds: config.otp.ttlMinutes * 60, ...(sent ? {} : { devCode: code }) };
}

export async function verifyOtp(phone, purpose, code) {
  const otp = await Otp.findOne({ phone, purpose }).sort({ createdAt: -1 });
  if (!otp || otp.expiresAt < new Date()) throw httpError(400, 'OTP expired. Please request a new one.');
  if (otp.attempts >= 5) throw httpError(429, 'Too many wrong attempts. Request a new OTP.');
  if (!safeEqual(otp.codeHash, otpHash(phone, purpose, code))) {
    otp.attempts += 1; await otp.save();
    throw httpError(400, 'Incorrect OTP.');
  }
  await Otp.deleteMany({ phone, purpose });
  return jwt.sign({ role: 'otp', phone, purpose }, config.jwtSecret, { expiresIn: '15m' });
}

export function readOtpToken(token, purpose) {
  try {
    const p = jwt.verify(token || '', config.jwtSecret);
    if (p.role !== 'otp' || p.purpose !== purpose) throw new Error();
    return p.phone;
  } catch { throw httpError(400, 'Phone verification expired. Please verify OTP again.'); }
}

// ---- push + notifications --------------------------------------------------
const PREF_FOR = { result: 'results', market: 'market', announce: 'announce' };

async function sendPush(type, title, body, data) {
  const users = await User.find({ active: true, [`prefs.${PREF_FOR[type]}`]: { $ne: false }, 'pushTokens.0': { $exists: true } }).select('pushTokens');
  const messages = users.flatMap((u) => u.pushTokens).filter((t) => /^Expo(nent)?PushToken\[/.test(t)).map((to) => ({ to, title, body, sound: 'default', data }));
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const r = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(config.expoAccessToken ? { Authorization: `Bearer ${config.expoAccessToken}` } : {}) },
        body: JSON.stringify(chunk),
      });
      if (r.ok) sent += chunk.length;
    } catch (e) { console.error('push send failed', e.message); }
  }
  return sent;
}

export async function notify({ title, body, type = 'announce', marketId, createdBy = 'system' }) {
  const n = await Notification.create({ title, body, type, marketId, createdBy });
  if (process.env.NODE_ENV !== 'test') {
    sendPush(type, title, body, { notificationId: String(n._id), type, marketId: marketId ? String(marketId) : undefined })
      .then((pushed) => pushed && Notification.updateOne({ _id: n._id }, { pushed }))
      .catch(() => {});
  }
  return n;
}

/** Sends "result declared" notifications for halves that have become visible (incl. scheduled ones). */
export async function notifyDueResults(now = new Date()) {
  const due = await Result.find({
    $or: [
      { openPanna: { $exists: true, $ne: null }, openNotified: false, $or: [{ openAt: null }, { openAt: { $lte: now } }] },
      { closePanna: { $exists: true, $ne: null }, closeNotified: false, $or: [{ closeAt: null }, { closeAt: { $lte: now } }] },
    ],
  }).limit(50);
  for (const r of due) {
    const market = await Market.findById(r.marketId);
    if (!market) continue;
    const v = visibleResult(r, now);
    const openDue = r.openPanna && !r.openNotified && (!r.openAt || r.openAt <= now);
    const closeDue = v?.complete && !r.closeNotified;
    // Mark first (atomically) so two server instances never double-notify.
    const set = {};
    if (openDue) set.openNotified = true;
    if (closeDue) set.closeNotified = true;
    if (!Object.keys(set).length) continue;
    const claimed = await Result.updateOne({ _id: r._id, ...(openDue ? { openNotified: false } : {}), ...(closeDue ? { closeNotified: false } : {}) }, { $set: set });
    if (!claimed.modifiedCount) continue;
    if (closeDue) await notify({ title: `${market.name} result declared`, body: `Result: ${v.text}`, type: 'result', marketId: market._id });
    else if (openDue) await notify({ title: `${market.name} open result`, body: `Open: ${r.openPanna}-${ankOf(r.openPanna)}`, type: 'result', marketId: market._id });
  }
}
