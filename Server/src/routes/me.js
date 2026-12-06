import { Router } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Notification, Ticket, User } from '../models.js';
import { ah, cleanUser, httpError, requireUser, userToken } from '../services.js';

const r = Router();
r.use(requireUser);

r.get('/', ah(async (req, res) => {
  req.user.lastSeenAt = new Date();
  await req.user.save();
  res.json({ user: cleanUser(req.user) });
}));

r.patch('/', ah(async (req, res) => {
  const name = String(req.body.name ?? req.user.name).trim();
  const email = String(req.body.email ?? req.user.email ?? '').trim().toLowerCase();
  if (name.length < 2 || name.length > 80) throw httpError(400, 'Enter a valid name.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, 'Enter a valid email address.');
  req.user.name = name; req.user.email = email;
  await req.user.save();
  res.json({ user: cleanUser(req.user) });
}));

r.post('/password', ah(async (req, res) => {
  const { current = '', next = '' } = req.body;
  if (!(await bcrypt.compare(String(current), req.user.passwordHash))) throw httpError(400, 'Current password is incorrect.');
  if (typeof next !== 'string' || next.length < 8 || next.length > 72) throw httpError(400, 'New password must be 8 to 72 characters.');
  req.user.passwordHash = await bcrypt.hash(next, 12);
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1; // logs out other devices
  await req.user.save();
  res.json({ token: userToken(req.user) });
}));

r.patch('/prefs', ah(async (req, res) => {
  for (const k of ['results', 'market', 'announce']) if (typeof req.body[k] === 'boolean') req.user.prefs[k] = req.body[k];
  await req.user.save();
  res.json({ user: cleanUser(req.user) });
}));

r.post('/push-token', ah(async (req, res) => {
  const token = String(req.body.token || '');
  if (!/^Expo(nent)?PushToken\[.+\]$/.test(token)) throw httpError(400, 'Invalid push token.');
  await User.updateMany({ pushTokens: token, _id: { $ne: req.user._id } }, { $pull: { pushTokens: token } });
  await User.updateOne({ _id: req.user._id }, { $addToSet: { pushTokens: token } });
  res.json({ ok: true });
}));

r.delete('/push-token', ah(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $pull: { pushTokens: String(req.body.token || '') } });
  res.json({ ok: true });
}));

const notificationAudience = (userId) => ({ $or: [{ userId: null }, { userId }] });
const TYPE_PREF = { result: 'results', market: 'market', announce: 'announce' };
r.get('/notifications', ah(async (req, res) => {
  const list = await Notification.find({ ...notificationAudience(req.user._id), createdAt: { $gte: new Date(Date.now() - 30 * 86_400_000) } }).sort({ createdAt: -1 }).limit(100);
  const read = new Set(req.user.readNotifications.map(String));
  const visible = list.filter((n) => req.user.prefs?.[TYPE_PREF[n.type]] !== false);
  res.json({
    unread: visible.filter((n) => !read.has(String(n._id))).length,
    items: visible.map((n) => ({ id: String(n._id), title: n.title, body: n.body, type: n.type, marketId: n.marketId, createdAt: n.createdAt, read: read.has(String(n._id)) })),
  });
}));

r.post('/notifications/read', ah(async (req, res) => {
  const filter = notificationAudience(req.user._id);
  if (!req.body.all) {
    const ids = Array.isArray(req.body.ids) ? req.body.ids.slice(0, 100) : [];
    filter._id = { $in: ids.filter((id) => typeof id === 'string' && mongoose.isValidObjectId(id)) };
  }
  const ids = (await Notification.find(filter).sort({ createdAt: -1 }).limit(100).select('_id')).map((n) => n._id);
  await User.updateOne({ _id: req.user._id }, { $addToSet: { readNotifications: { $each: ids } } });
  // keep the read list bounded
  await User.updateOne({ _id: req.user._id }, { $push: { readNotifications: { $each: [], $slice: -300 } } });
  res.json({ ok: true });
}));

r.get('/tickets', ah(async (req, res) => {
  res.json(await Ticket.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50));
}));

r.post('/tickets', ah(async (req, res) => {
  const message = String(req.body.message || '').trim();
  const subject = String(req.body.subject || '').trim() || 'Support request';
  if (message.length < 5) throw httpError(400, 'Please describe your issue (at least 5 characters).');
  if (await Ticket.countDocuments({ userId: req.user._id, status: 'open' }) >= 5) throw httpError(429, 'You already have 5 open requests. Please wait for a reply.');
  res.status(201).json(await Ticket.create({ userId: req.user._id, subject: subject.slice(0, 120), message: message.slice(0, 1000) }));
}));

export default r;
