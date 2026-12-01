import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models.js';
import { adminToken, ah, cleanUser, httpError, issueOtp, logActivity, readOtpToken, safeEqual, userToken, verifyOtp } from '../services.js';
import { config } from '../config.js';

const r = Router();
const PHONE = /^\d{10}$/;
const phoneOf = (v) => { const p = String(v || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''); if (!PHONE.test(p)) throw httpError(400, 'Enter a valid 10-digit mobile number.'); return p; };
const checkPassword = (p) => { if (typeof p !== 'string' || p.length < 8 || p.length > 72) throw httpError(400, 'Password must be 8 to 72 characters.'); return p; };

r.post('/otp/send', ah(async (req, res) => {
  const phone = phoneOf(req.body.phone);
  const purpose = req.body.purpose;
  if (!['register', 'login', 'reset'].includes(purpose)) throw httpError(400, 'Invalid OTP purpose.');
  const user = await User.findOne({ phone });
  if (purpose === 'register' && user) throw httpError(409, 'This mobile number is already registered. Please log in.');
  if (purpose !== 'register' && !user) throw httpError(404, 'No account found with this mobile number.');
  if (user && !user.active) throw httpError(403, 'Your account has been disabled. Contact support.');
  res.json(await issueOtp(phone, purpose));
}));

r.post('/otp/verify', ah(async (req, res) => {
  const phone = phoneOf(req.body.phone);
  const code = String(req.body.code || '');
  if (!/^\d{4,8}$/.test(code)) throw httpError(400, 'Enter the OTP you received.');
  const otpToken = await verifyOtp(phone, req.body.purpose, code);
  if (req.body.purpose === 'login') {
    const user = await User.findOne({ phone, active: true });
    if (!user) throw httpError(404, 'Account not found.');
    return res.json({ token: userToken(user), user: cleanUser(user) });
  }
  res.json({ otpToken });
}));

r.post('/register', ah(async (req, res) => {
  const phone = readOtpToken(req.body.otpToken, 'register');
  const name = String(req.body.name || '').trim();
  if (name.length < 2 || name.length > 80) throw httpError(400, 'Enter your full name.');
  const password = checkPassword(req.body.password);
  if (await User.exists({ phone })) throw httpError(409, 'This mobile number is already registered.');
  const user = await User.create({ name, phone, passwordHash: await bcrypt.hash(password, 12) });
  res.status(201).json({ token: userToken(user), user: cleanUser(user) });
}));

r.post('/login', ah(async (req, res) => {
  const phone = phoneOf(req.body.phone);
  const user = await User.findOne({ phone });
  const ok = user && await bcrypt.compare(String(req.body.password || ''), user.passwordHash);
  if (!ok) throw httpError(401, 'Invalid mobile number or password.');
  if (!user.active) throw httpError(403, 'Your account has been disabled. Contact support.');
  res.json({ token: userToken(user), user: cleanUser(user) });
}));

r.post('/reset', ah(async (req, res) => {
  const phone = readOtpToken(req.body.otpToken, 'reset');
  const password = checkPassword(req.body.password);
  const user = await User.findOneAndUpdate({ phone }, { passwordHash: await bcrypt.hash(password, 12), $inc: { tokenVersion: 1 } }, { new: true });
  if (!user) throw httpError(404, 'Account not found.');
  res.json({ ok: true });
}));

r.post('/admin/login', ah(async (req, res) => {
  const emailOk = safeEqual(String(req.body.email || '').toLowerCase(), config.adminEmail.toLowerCase());
  const passOk = safeEqual(String(req.body.password || ''), config.adminPassword);
  if (!emailOk || !passOk) throw httpError(401, 'Invalid administrator credentials.');
  logActivity(config.adminEmail, 'Signed in');
  res.json({ token: adminToken(), email: config.adminEmail });
}));

export default r;
