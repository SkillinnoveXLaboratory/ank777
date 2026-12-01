import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongo, server, base;
const ADMIN = { email: 'admin@test.local', password: 'admin-password-123' };

before(async () => {
  mongo = await MongoMemoryServer.create();
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGODB_URI: mongo.getUri(), JWT_SECRET: 'x'.repeat(40), ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password,
    OTP_DEV_MODE: 'true', CORS_ORIGINS: 'http://allowed.test', APP_NAME: 'TestApp',
  });
  const { createApp } = await import('../src/app.js');
  const { seed } = await import('../scripts/seed.js');
  await mongoose.connect(process.env.MONGODB_URI);
  await seed({ history: 20 });
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server?.close(); await mongoose.disconnect(); await mongo?.stop(); });

async function call(path, { method = 'GET', body, token, origin } = {}) {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(origin ? { Origin: origin } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

const state = {};

test('public config and markets come from the database', async () => {
  const c = await call('/api/config');
  assert.equal(c.status, 200);
  assert.equal(c.body.appName, 'TestApp');
  assert.equal(c.body.starline.name, 'King Starline');
  assert.ok(c.body.faqs.length >= 3);
  const m = await call('/api/markets');
  assert.equal(m.body.length, 13);
  assert.ok(['upcoming', 'running', 'closed', 'holiday'].includes(m.body[0].status));
  state.market = m.body.find((x) => x.name === 'KALYAN');
});

test('cors blocks unknown browser origins but allows native apps', async () => {
  assert.equal((await call('/api/markets', { origin: 'http://evil.test' })).status, 403);
  assert.equal((await call('/api/markets', { origin: 'http://allowed.test' })).status, 200);
});

test('register requires OTP, then login works', async () => {
  const phone = '9123456780';
  assert.equal((await call('/api/auth/register', { method: 'POST', body: { name: 'Ravi', phone, password: 'secret123' } })).status, 400);
  const sent = await call('/api/auth/otp/send', { method: 'POST', body: { phone, purpose: 'register' } });
  assert.equal(sent.status, 200);
  assert.match(sent.body.devCode, /^\d{6}$/);
  assert.equal((await call('/api/auth/otp/verify', { method: 'POST', body: { phone, purpose: 'register', code: '000000' === sent.body.devCode ? '111111' : '000000' } })).status, 400);
  const v = await call('/api/auth/otp/verify', { method: 'POST', body: { phone, purpose: 'register', code: sent.body.devCode } });
  assert.ok(v.body.otpToken);
  const reg = await call('/api/auth/register', { method: 'POST', body: { name: 'Ravi Kumar', phone, password: 'secret123', otpToken: v.body.otpToken } });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.name, 'Ravi Kumar');
  assert.equal(reg.body.user.points, undefined);
  assert.equal((await call('/api/auth/login', { method: 'POST', body: { phone, password: 'wrong-pass' } })).status, 401);
  const login = await call('/api/auth/login', { method: 'POST', body: { phone, password: 'secret123' } });
  state.token = login.body.token;
  assert.equal((await call('/api/me', { token: state.token })).body.user.phone, phone);
});

test('OTP login and password reset', async () => {
  const phone = '9123456780';
  const s = await call('/api/auth/otp/send', { method: 'POST', body: { phone, purpose: 'reset' } });
  const v = await call('/api/auth/otp/verify', { method: 'POST', body: { phone, purpose: 'reset', code: s.body.devCode } });
  assert.equal((await call('/api/auth/reset', { method: 'POST', body: { otpToken: v.body.otpToken, password: 'newsecret1' } })).status, 200);
  assert.equal((await call('/api/me', { token: state.token })).status, 401, 'old sessions are revoked after reset');
  // reusing the reset token for register is refused
  assert.equal((await call('/api/auth/register', { method: 'POST', body: { name: 'X', phone: '9000000000', password: 'whatever1', otpToken: v.body.otpToken } })).status, 400);
  const ls = await call('/api/auth/otp/send', { method: 'POST', body: { phone, purpose: 'login' } });
  const lv = await call('/api/auth/otp/verify', { method: 'POST', body: { phone, purpose: 'login', code: ls.body.devCode } });
  assert.ok(lv.body.token);
  state.token = lv.body.token;
});

test('admin login and route protection', async () => {
  assert.equal((await call('/api/admin/dashboard')).status, 401);
  assert.equal((await call('/api/admin/dashboard', { token: state.token })).status, 401, 'user token is not admin');
  assert.equal((await call('/api/auth/admin/login', { method: 'POST', body: { ...ADMIN, password: 'nope' } })).status, 401);
  const a = await call('/api/auth/admin/login', { method: 'POST', body: ADMIN });
  state.admin = a.body.token;
  const d = await call('/api/admin/dashboard', { token: state.admin });
  assert.equal(d.status, 200);
  assert.equal(d.body.markets, 13);
  assert.equal(d.body.users, 1);
});

test('admin publishes open then close; app sees it and gets notified', async () => {
  const id = state.market.id;
  const today = (await call('/api/config')).body.serverDate;
  assert.equal((await call('/api/admin/results', { method: 'PUT', token: state.admin, body: { marketId: id, half: 'close', panna: '569' } })).status, 400, 'close before open');
  assert.equal((await call('/api/admin/results', { method: 'PUT', token: state.admin, body: { marketId: id, half: 'open', panna: '821' } })).status, 400, 'invalid panna');
  const o = await call('/api/admin/results', { method: 'PUT', token: state.admin, body: { marketId: id, half: 'open', panna: '128' } });
  assert.equal(o.status, 200);
  assert.equal((await call(`/api/markets/${id}`)).body.text, '128-1*-***');
  await call('/api/admin/results', { method: 'PUT', token: state.admin, body: { marketId: id, half: 'close', panna: '569' } });
  const detail = await call(`/api/markets/${id}`);
  assert.equal(detail.body.text, '128-10-569');
  assert.ok(detail.body.history.length >= 10);
  const n = await call('/api/me/notifications', { token: state.token });
  assert.ok(n.body.items.some((x) => x.title === 'KALYAN result declared'));
  assert.ok(n.body.unread >= 2);
  // edit = correction notification + audit history
  await call('/api/admin/results', { method: 'PUT', token: state.admin, body: { marketId: id, half: 'close', panna: '137' } });
  assert.equal((await call(`/api/markets/${id}`)).body.text, '128-11-137');
  const raw = await call(`/api/admin/results?date=${today}`, { token: state.admin });
  const row = raw.body.rows.find((x) => x.market.id === id);
  assert.equal(row.result.history.length, 3);
  assert.ok((await call('/api/me/notifications', { token: state.token })).body.items.some((x) => x.title === 'KALYAN result corrected'));
  await call('/api/me/notifications/read', { method: 'POST', token: state.token, body: { all: true } });
  assert.equal((await call('/api/me/notifications', { token: state.token })).body.unread, 0);
});

test('scheduled results stay hidden until their time', async () => {
  const id = (await call('/api/markets')).body.find((x) => x.name === 'MAIN BAZAR').id;
  const at = new Date(Date.now() + 3600_000).toISOString();
  await call('/api/admin/results', { method: 'PUT', token: state.admin, body: { marketId: id, half: 'open', panna: '550', publishAt: at } });
  assert.equal((await call(`/api/markets/${id}`)).body.text, '***-**-***');
});

test('charts and stats are built from stored history', async () => {
  const id = state.market.id;
  const c = await call(`/api/markets/${id}/chart?weeks=4`);
  assert.equal(c.body.rows.length, 4);
  assert.equal(c.body.rows[0].days.length, 7);
  assert.ok(c.body.rows.flatMap((r) => r.days).filter((d) => d.result?.jodi).length >= 15);
  const s = await call(`/api/markets/${id}/stats?days=30`);
  assert.equal(s.body.total.length, 10);
  assert.ok(s.body.days >= 20);
  assert.equal(s.body.total.reduce((a, b) => a + b, 0), s.body.days * 2);
});

test('history import validates rows and never overwrites', async () => {
  const id = state.market.id;
  const r = await call('/api/admin/results/import', { method: 'POST', token: state.admin, body: { marketId: id, rows: '2020-01-01,128-10-569\n2020-01-02,128-99-569\nbad line\n2020-01-01,137-11-137' } });
  assert.deepEqual([r.body.added, r.body.skipped, r.body.errors.length], [1, 1, 2]);
});

test('starline/jackpot slots, settings, tickets, users, activity', async () => {
  const today = (await call('/api/config')).body.serverDate;
  assert.equal((await call('/api/admin/slots', { method: 'PUT', token: state.admin, body: { kind: 'starline', date: today, time: '10:00', value: '128' } })).status, 200);
  assert.equal((await call('/api/admin/slots', { method: 'PUT', token: state.admin, body: { kind: 'jackpot', date: today, time: '10:00', value: '7' } })).status, 400);
  const sl = await call('/api/slots/starline');
  assert.equal(sl.body.slots.find((x) => x.time === '10:00').value, '128-1');

  await call('/api/admin/settings', { method: 'PUT', token: state.admin, body: { announcement: 'Hello from admin', contacts: { whatsapp: '9000011111' }, faqs: [{ q: 'Q1', a: 'A1' }], jackpot: { enabled: false } } });
  const c = await call('/api/config');
  assert.equal(c.body.announcement, 'Hello from admin');
  assert.equal(c.body.contacts.whatsapp, '9000011111');
  assert.equal(c.body.faqs.length, 1);
  assert.equal((await call('/api/slots/jackpot')).status, 404);

  const t = await call('/api/me/tickets', { method: 'POST', token: state.token, body: { message: 'Chart is not loading' } });
  assert.equal(t.status, 201);
  const reply = await call(`/api/admin/tickets/${t.body._id}`, { method: 'PATCH', token: state.admin, body: { reply: 'Fixed now, please refresh.' } });
  assert.equal(reply.body.status, 'answered');
  assert.equal((await call('/api/me/tickets', { token: state.token })).body[0].reply, 'Fixed now, please refresh.');

  await call('/api/admin/notifications', { method: 'POST', token: state.admin, body: { title: 'Holiday', body: 'Markets closed on Sunday', type: 'market' } });
  await call('/api/me/prefs', { method: 'PATCH', token: state.token, body: { market: false } });
  assert.ok(!(await call('/api/me/notifications', { token: state.token })).body.items.some((x) => x.type === 'market'));

  const users = await call('/api/admin/users?q=ravi', { token: state.admin });
  assert.equal(users.body.total, 1);
  await call(`/api/admin/users/${users.body.items[0].id}`, { method: 'PATCH', token: state.admin, body: { active: false } });
  assert.equal((await call('/api/me', { token: state.token })).status, 401);

  const act = await call('/api/admin/activity', { token: state.admin });
  assert.ok(act.body.some((a) => a.action === 'Published result'));
  assert.ok(act.body.some((a) => a.action === 'Disabled user'));
});

test('market management validates and protects history', async () => {
  const bad = await call('/api/admin/markets', { method: 'POST', token: state.admin, body: { name: 'TEST', openTime: '12:00', closeTime: '11:00' } });
  assert.equal(bad.status, 400);
  const m = await call('/api/admin/markets', { method: 'POST', token: state.admin, body: { name: 'new day', openTime: '12:00', closeTime: '13:00', days: [1, 2, 3] } });
  assert.equal(m.body.name, 'NEW DAY');
  assert.equal((await call(`/api/admin/markets/${m.body._id}`, { method: 'DELETE', token: state.admin })).status, 200);
  assert.equal((await call(`/api/admin/markets/${state.market.id}`, { method: 'DELETE', token: state.admin })).status, 409);
  await call(`/api/admin/markets/${state.market.id}`, { method: 'PATCH', token: state.admin, body: { active: false } });
  assert.equal((await call('/api/markets')).body.length, 12);
  assert.equal((await call(`/api/markets/${state.market.id}`)).status, 404);
});
