import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongo, server, base;
const ADMIN = { email: 'admin@test.local', password: 'admin-password-123' };

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGODB_URI: mongo.getUri(), JWT_SECRET: 'x'.repeat(40), ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password,
    OTP_DEV_MODE: 'true', CORS_ORIGINS: 'http://allowed.test', APP_NAME: 'TestApp', APP_TIMEZONE: 'Asia/Kolkata',
  });
  const { createApp } = await import('../src/app.js');
  const { seed } = await import('../scripts/seed.js');
  await mongoose.connect(process.env.MONGODB_URI);
  const { Entry, Ledger, Round, Wallet } = await import('../src/practice.js');
  const { UpiTopUp } = await import('../src/upi-top-ups.js');
  await Promise.all([Entry, Ledger, Round, Wallet, UpiTopUp].map((model) => model.init()));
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

test('only admins can save and update the private merchant UPI configuration', async () => {
  const path = '/api/admin/bank';
  const form = { merchantName: '  Demo Merchant  ', upiId: '  fixture@bank  ' };
  assert.equal((await call(path, { token: state.token })).status, 401);
  assert.equal((await call(path, { method: 'PUT', token: state.token, body: form })).status, 401);
  assert.deepEqual((await call(path, { token: state.admin })).body, { merchantName: '', upiId: '', merchantCode: '' });
  assert.equal((await call(path, { method: 'PUT', token: state.admin, body: { ...form, upiId: 'upi://pay' } })).status, 400);
  const saved = await call(path, { method: 'PUT', token: state.admin, body: form });
  assert.deepEqual(saved, { status: 200, body: { merchantName: 'Demo Merchant', upiId: 'fixture@bank', merchantCode: '' } });
  assert.deepEqual((await call(path, { token: state.admin })).body, saved.body);
  const save = (body) => call(path, { method: 'PUT', token: state.admin, body });
  assert.equal((await save({ ...form, merchantCode: 'incorrect' })).status, 400);
  assert.equal((await save({ ...form, merchantCode: 1234 })).status, 400);
  assert.equal((await save({ ...form, merchantCode: ' 0123 ' })).body.merchantCode, '0123');
  assert.equal((await save(form)).body.merchantCode, '0123');
  const replacement = { ...form, upiId: 'second@bank' };
  assert.equal((await save(replacement)).body.merchantCode, '');
  const updated = await save({ ...replacement, merchantCode: '0123' });
  assert.deepEqual((await call(path, { token: state.admin })).body, updated.body);
  assert.equal((await call('/api/config')).body.merchantUpi, undefined);
  assert.equal((await call('/api/admin/settings', { token: state.admin })).body.merchantUpi, undefined);
});

test('bank account settings preserve account digits and expose only the last four to admins', async () => {
  const { Settings } = await import('../src/models.js');
  const path = '/api/admin/bank/account';
  const account = { accountHolder: ' Test Holder ', bankName: 'Test Bank', ifsc: 'test0001234', accountNumber: '0001234567' };
  const save = (body, token = state.admin) => call(path, { method: 'PUT', token, body });
  const read = (token = state.admin) => call(path, { token });
  assert.equal((await read(state.token)).status, 401);
  assert.equal((await save(account, state.token)).status, 401);
  assert.equal((await save({ ...account, ifsc: 'abcd1123456' })).status, 400);
  assert.equal((await save({ ...account, accountNumber: '' })).status, 400);
  assert.equal((await save({ ...account, accountNumber: 1234567 })).status, 400);

  const expected = { accountHolder: 'Test Holder', bankName: 'Test Bank', ifsc: 'TEST0001234', accountLast4: '4567' };
  assert.deepEqual(await save(account), { status: 200, body: expected });
  assert.deepEqual((await read()).body, expected);
  assert.deepEqual((await save({ ...expected, bankName: 'Updated Bank' })).body, { ...expected, bankName: 'Updated Bank' });
  const document = await Settings.findOne({ key: 'app' }).select('+bankAccount');
  assert.equal(document.bankAccount.accountNumber, '0001234567');
  assert.deepEqual((await save({ ...expected, accountNumber: '0012222222' })).body, { ...expected, accountLast4: '2222' });
  assert.equal((await call('/api/config')).body.bankAccount, undefined);
  assert.equal((await call('/api/admin/settings', { token: state.admin })).body.bankAccount, undefined);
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
  const bad = await call('/api/admin/markets', { method: 'POST', token: state.admin, body: { name: 'TEST', openTime: '12:00', closeTime: '12:00' } });
  assert.equal(bad.status, 400);
  const m = await call('/api/admin/markets', { method: 'POST', token: state.admin, body: { name: 'new day', openTime: '12:00', closeTime: '13:00', days: [1, 2, 3] } });
  assert.equal(m.body.name, 'NEW DAY');
  assert.equal((await call(`/api/admin/markets/${m.body._id}`, { method: 'DELETE', token: state.admin })).status, 200);
  assert.equal((await call(`/api/admin/markets/${state.market.id}`, { method: 'DELETE', token: state.admin })).status, 409);
  await call(`/api/admin/markets/${state.market.id}`, { method: 'PATCH', token: state.admin, body: { active: false } });
  assert.equal((await call('/api/markets')).body.length, 12);
  assert.equal((await call(`/api/markets/${state.market.id}`)).status, 404);
});

test('practice wallet, all game types, overnight settlement, and audited void', async (t) => {
  const now = new Date();
  const { dateKey, addDays } = await import('../src/results.js');
  const date = addDays(dateKey(now), 1);
  const clock = (day, time) => Date.parse(`${day}T${time}:00+05:30`);
  t.mock.timers.enable({ apis: ['Date'], now: clock(date, '20:00') });
  const { User } = await import('../src/models.js');
  await User.updateOne({ phone: '9123456780' }, { active: true });
  const credentials = await call('/api/auth/login', { method: 'POST', body: { phone: '9123456780', password: 'newsecret1' } });
  assert.equal(credentials.status, 200);
  const adminLogin = await call('/api/auth/admin/login', { method: 'POST', body: ADMIN });
  assert.equal(adminLogin.status, 200);
  const userId = credentials.body.user.id;
  const admin = (path, method = 'GET', body) => call(`/api/admin/${path}`, { token: adminLogin.body.token, method, body });
  const play = (path, method = 'GET', body) => call(`/api/play/${path}`, { token: credentials.body.token, method, body });
  const created = await admin('markets', 'POST', { name: 'Overnight practice', openTime: '22:00', closeTime: '01:00', practice: true });
  assert.equal(created.status, 201);
  const marketId = created.body._id;
  const entry = (game, half, value, key) => ({ marketId, date, game, half, value, requestId: `practice-test-key-${key}` });
  const publish = (half, panna, publishAt) => admin('results', 'PUT', { marketId, date, half, panna, publishAt });
  const reportPath = `practice/report?marketId=${marketId}&date=${date}`;
  const report = () => admin(reportPath);
  assert.equal((await report()).body.state, 'empty');
  assert.equal((await call(`/api/admin/${reportPath}`, { token: credentials.body.token })).status, 401);
  assert.equal((await play('wallet')).body.balance, 0);
  assert.equal((await play('entries', 'POST', entry('ank', 'open', '6', 0))).status, 409);
  const grant = { delta: 100, reason: 'Fixture points', requestId: 'practice-grant-key-1' };
  assert.equal((await admin(`practice/wallet/${userId}`, 'POST', grant)).body.balance, 100);
  assert.equal((await admin(`practice/wallet/${userId}`, 'POST', grant)).body.balance, 100);
  assert.equal((await call(`/api/admin/practice/wallet/${userId}`, { token: credentials.body.token })).status, 401);
  assert.equal((await publish('open', '123')).status, 409);
  assert.equal((await play('entries', 'POST', entry('single', 'open', '112', 9))).status, 400);
  const first = entry('ank', 'open', '6', 1);
  const duplicate = await Promise.all([play('entries', 'POST', first), play('entries', 'POST', first)]);
  assert.equal(duplicate[0].status, 201);
  assert.equal(duplicate[0].body.id, duplicate[1].body.id);
  for (const pick of [
    entry('jodi', 'both', '60', 2), entry('single', 'open', '123', 3),
    entry('double', 'close', '550', 4), entry('triple', 'close', '000', 5),
    entry('half_open', 'both', '6550', 13), entry('half_close', 'both', '1230', 14),
    entry('full', 'both', '123550', 15),
  ]) assert.equal((await play('entries', 'POST', pick)).status, 201);
  assert.equal((await play('wallet')).body.balance, 20);
  const contention = await Promise.all([6, 7, 8].map((key) => play('entries', 'POST', entry('ank', 'close', '0', key))));
  assert.deepEqual(contention.map((row) => row.status).sort(), [201, 201, 409]);
  assert.equal((await admin(`markets/${marketId}`, 'PATCH', { closeTime: '02:00' })).status, 409);
  const player2 = await User.create({
    name: 'Practice Tester', phone: '9123456781', passwordHash: (await User.findById(userId)).passwordHash,
  });
  const player2Login = await call('/api/auth/login', { method: 'POST', body: { phone: player2.phone, password: 'newsecret1' } });
  assert.equal(player2Login.status, 200);
  assert.equal((await admin(`practice/wallet/${player2.id}`, 'POST', grant)).status, 200);
  assert.equal((await call('/api/play/entries', {
    token: player2Login.body.token, method: 'POST', body: entry('ank', 'open', '6', 21),
  })).status, 201);
  const live = (await report()).body;
  assert.equal(live.state, 'open');
  assert.deepEqual(live.totals, { players: 2, count: 11, points: 110, pending: 11, voided: 0 });
  assert.equal(live.entries.length, 11);
  assert.ok(live.entries.every((row) => row.status === 'pending' && row.userId && !('requestId' in row)));
  assert.ok(live.entries.some((row) => row.player.name === 'Practice Tester'));
  const openSix = live.rows.find((row) => row._id.game === 'ank' && row._id.half === 'open');
  assert.deepEqual(openSix, { _id: { game: 'ank', half: 'open', value: '6' }, players: 2, count: 2, points: 20, credited: 0 });
  const closeZero = live.rows.find((row) => row._id.game === 'ank' && row._id.half === 'close');
  assert.deepEqual(closeZero, { _id: { game: 'ank', half: 'close', value: '0' }, players: 1, count: 2, points: 20, credited: 0 });
  assert.ok(live.rows.some((row) => row._id.game === 'triple' && row._id.value === '000'));
  assert.equal((await publish('open', '123', new Date(clock(date, '19:59')).toISOString())).status, 400);
  assert.equal((await publish('open', '123', new Date(clock(date, '22:00')).toISOString())).status, 200);
  assert.equal((await play(`markets/${marketId}`)).body.open, true);
  const { settleDue } = await import('../src/practice.js');
  await settleDue();
  assert.equal((await play('wallet')).body.balance, 0);
  t.mock.timers.setTime(clock(date, '22:01'));
  await settleDue();
  assert.equal((await play('wallet')).body.balance, 2460);
  assert.equal((await play('entries', 'POST', entry('jodi', 'both', '60', 12))).status, 409);
  assert.equal((await publish('close', '550')).status, 409);
  const nextDay = addDays(date, 1);
  t.mock.timers.setTime(clock(nextDay, '00:59'));
  const lateOffer = (await play(`markets/${marketId}`)).body;
  assert.equal(lateOffer.date, date);
  assert.equal(lateOffer.closeDate, nextDay);
  assert.equal(lateOffer.close, true);
  assert.equal(lateOffer.open, false);
  assert.equal(lateOffer.nextRound, null);
  t.mock.timers.setTime(clock(nextDay, '01:00'));
  const nextOffer = (await play(`markets/${marketId}`)).body;
  assert.equal(nextOffer.date, nextDay);
  assert.equal(nextOffer.closeDate, addDays(nextDay, 1));
  assert.equal(nextOffer.open, true);
  const waitingForClose = (await report()).body;
  assert.equal(waitingForClose.state, 'closed_waiting_result');
  assert.equal(waitingForClose.totals.pending, 8);
  assert.equal(waitingForClose.entries.length, 11);
  assert.equal((await publish('close', '550')).status, 200);
  assert.equal((await publish('close', '550')).status, 200);
  assert.equal((await play('wallet')).body.balance, 128280);
  const settled = await report();
  assert.equal(settled.body.state, 'settled');
  assert.equal(settled.body.rows[0].count, 2);
  assert.equal(settled.body.totals.pending, 0);
  assert.equal(settled.body.rows.find((row) => row._id.game === 'ank' && row._id.half === 'open').credited, 1920);
  const display = (await call(`/api/markets/${marketId}`)).body;
  assert.equal(display.text, '123-60-550');
  assert.equal(display.date, date);
  assert.equal(display.playDate, nextDay);
  assert.equal(display.closesNextDay, true);
  assert.equal((await publish('close', '000')).status, 409);
  const voidBody = { marketId, date, reason: 'Source correction' };
  assert.equal((await admin('practice/void', 'POST', voidBody)).status, 200);
  assert.equal((await admin('practice/void', 'POST', voidBody)).status, 200);
  assert.equal((await play('wallet')).body.balance, 100);
  const voided = (await report()).body;
  assert.equal(voided.state, 'void');
  assert.equal(voided.totals.voided, 11);
  assert.equal(voided.rows.reduce((credits, row) => credits + row.credited, 0), 0);
  assert.equal((await publish('close', '000')).status, 200);
});

test('manual entry amounts, rate snapshots, and private win notifications', async (t) => {
  const { Settings, User } = await import('../src/models.js');
  const { adminToken, userToken } = await import('../src/services.js');
  const { addDays, dateKey } = await import('../src/results.js');
  const date = addDays(dateKey(), 1);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(`${date}T20:00:00+05:30`) });
  t.after(() => Settings.updateOne({ key: 'app' }, { $unset: { 'gameRates.ank': 1 } }));
  const player = await User.findOne({ phone: '9123456780' });
  const other = await User.findOne({ phone: '9123456781' });
  const token = userToken(player);
  const admin = (path, method = 'GET', body) => call(`/api/admin/${path}`, { method, body, token: adminToken() });
  const play = (path, method = 'GET', body) => call(`/api/play/${path}`, { method, body, token });
  const created = await admin('markets', 'POST', { name: 'Rate check', openTime: '21:00', closeTime: '23:00', practice: true });
  assert.equal(created.status, 201);
  const marketId = created.body._id;
  const initial = (await play('wallet')).body.balance;
  const bid = { marketId, date, game: 'ank', half: 'open', value: '6', points: 25, rate: 960, requestId: 'manual-entry-rate-win-01' };
  assert.equal((await play('games/rates')).body.games.ank.award, 960);
  for (const points of [9, 10.5, 10001, '25']) assert.equal((await play('entries', 'POST', { ...bid, points })).status, 400);
  const placed = await play('entries', 'POST', bid);
  assert.equal(placed.status, 201);
  assert.equal(placed.body.cost, 25);
  assert.equal((await play('entries', 'POST', { ...bid, points: 30 })).status, 409);
  assert.equal((await admin('practice/games/ank/rate', 'PUT', { award: -1 })).status, 400);
  assert.equal((await admin('practice/games/ank/rate', 'PUT', { award: 1000 })).status, 200);
  assert.equal((await play('games/rates')).body.games.ank.award, 1000);
  assert.equal((await play('entries', 'POST', bid)).body.id, placed.body.id);
  const second = { ...bid, value: '2', points: 15, requestId: 'manual-entry-rate-loss-02' };
  assert.equal((await play('entries', 'POST', second)).status, 409);
  assert.equal((await play('entries', 'POST', { ...second, rate: 1000 })).status, 201);
  t.mock.timers.setTime(Date.parse(`${date}T21:01:00+05:30`));
  assert.equal((await admin('results', 'PUT', { marketId, date, half: 'open', panna: '123' })).status, 200);
  assert.equal((await play('wallet')).body.balance, initial - 40 + 2400);
  const history = (await play(`entries?marketId=${marketId}&status=won`)).body.rows;
  assert.equal(history.length, 1);
  assert.equal(history[0].credited, 2400);
  assert.equal((await play(`entries?marketId=${marketId}&status=lost`)).body.rows.length, 1);
  assert.equal((await admin(`practice/report?marketId=${marketId}&date=${date}`)).body.winners['ank:open'], '6');
  const notices = async (who) => (await call('/api/me/notifications', { token: who })).body.items
    .filter((item) => item.type === 'practice' && item.marketId === marketId);
  assert.match((await notices(token))[0].body, /2,400 demo points/);
  assert.deepEqual(await notices(userToken(other)), []);
  const undo = await admin('practice/void', 'POST', { marketId, date, reason: 'Test reversal' });
  assert.equal(undo.status, 200);
  assert.equal((await play('wallet')).body.balance, initial);
  assert.deepEqual(await notices(token), []);
  const { Wallet, changePoints } = await import('../src/practice.js');
  await Wallet.updateOne({ _id: player._id }, { $set: { balance: 1_000_000_000 } });
  try {
    await mongoose.connection.transaction(async (session) => {
      const credit = await changePoints(player._id, 2_400, { kind: 'win' }, session);
      assert.equal(credit.balance, 1_000_002_400);
      const debit = await changePoints(player._id, -10, { kind: 'entry' }, session, 10);
      assert.equal(debit.balance, 1_000_002_390);
      throw new Error('Rollback fixture');
    }).then(() => assert.fail('Expected fixture rollback'), (error) => assert.match(error.message, /Rollback fixture/));
  } finally {
    await Wallet.updateOne({ _id: player._id }, { $set: { balance: initial } });
  }
});

test('players can add whole demo points and concurrent retries credit only once', async () => {
  const { User } = await import('../src/models.js');
  const { userToken } = await import('../src/services.js');
  const token = userToken(await User.findOne({ phone: '9123456780' }));
  const wallet = () => call('/api/play/wallet', { token });
  const topUp = (body, authorization = token) => call('/api/play/wallet/top-up', { method: 'POST', token: authorization, body });
  const request = (points) => ({ points, requestId: `wallet-top-up-test-${points}` });

  assert.equal((await topUp(request(300), '')).status, 401);
  assert.equal((await topUp(request(300), state.admin)).status, 401);
  const initial = (await wallet()).body.balance;
  for (const points of [300, 1000, 10000, 725]) {
    assert.deepEqual(await topUp(request(points)), { status: 200, body: { points } });
  }
  const duplicate = request(500);
  for (const response of await Promise.all([topUp(duplicate), topUp(duplicate)])) {
    assert.deepEqual(response, { status: 200, body: { points: 500 } });
  }
  assert.equal((await topUp({ ...duplicate, points: 1000 })).status, 409);
  for (const points of [0, -5, 1.5, '500', 1_000_000_001]) {
    assert.equal((await topUp(request(points))).status, 400);
  }
  assert.equal((await topUp({ points: 300 })).status, 400);
  assert.equal((await topUp(request(1_000_000_000))).status, 409);
  const updated = (await wallet()).body;
  assert.equal(updated.balance, initial + 12_525);
  assert.deepEqual(updated.rows.filter((row) => row.kind === 'top_up').map((row) => row.delta).sort((a, b) => a - b),
    [300, 500, 725, 1000, 10000]);
});

test('admin number edits reach the app selectors and keep valid custom entries playable', async () => {
  const { User } = await import('../src/models.js');
  const { adminToken, userToken } = await import('../src/services.js');
  const token = userToken(await User.findOne({ phone: '9123456780' }));
  const admin = adminToken();
  const play = (game, query = '') => call(`/api/play/games/${game}/numbers${query}`, { token });
  const manage = (path, method, body, auth = admin) => call(`/api/admin/practice/games${path}`, { token: auth, method, body });
  assert.equal((await manage('', 'GET', undefined, token)).status, 401);
  assert.equal((await manage('/jodi/numbers/05', 'DELETE', undefined, token)).status, 401);
  const games = await manage('', 'GET');
  assert.equal(games.body.sp_motor.minDigits, 3);
  assert.equal(games.body.dp_motor.minDigits, 2);
  assert.deepEqual((await play('ank')).body.numbers, [...'0123456789']);
  const totals = { jodi: 100, single: 120, double: 90, triple: 10, sp_motor: 968, dp_motor: 1013, half_open: 2200, half_close: 2200, full: 48400 };
  for (const [game, total] of Object.entries(totals)) {
    assert.equal((await play(game)).body.total, total);
  }
  assert.deepEqual((await play('full', '?prefix=123550')).body.numbers, ['123550']);
  assert.equal((await play('jodi', '?page=2')).body.numbers[0], '24');
  assert.equal((await play('jodi', '?page=0')).status, 400);
  assert.equal((await play('jodi', '?prefix=abc')).status, 400);
  assert.equal((await play('constructor')).status, 404);

  assert.equal((await manage('/jodi/numbers/05', 'DELETE')).status, 200);
  assert.deepEqual((await play('jodi', '?prefix=05')).body.numbers, []);
  assert.deepEqual((await play('jodi', '?prefix=50')).body.numbers, ['50']);
  assert.equal((await manage('/jodi/numbers', 'PUT', { value: '05', previous: '06' })).status, 200);
  assert.deepEqual((await play('jodi', '?prefix=05')).body.numbers, ['05']);
  assert.deepEqual((await play('jodi', '?prefix=06')).body.numbers, []);
  assert.equal((await manage('/jodi/numbers', 'PUT', { value: '06' })).status, 200);
  assert.equal((await play('jodi')).body.total, 100);
  assert.equal((await manage('/double/numbers', 'PUT', { value: '123' })).status, 400);
  assert.equal((await manage('/full/numbers', 'PUT', { value: '012550' })).status, 400);
  assert.equal((await manage('/sp_motor/numbers/4321', 'DELETE')).status, 200);
  assert.deepEqual((await play('sp_motor', '?prefix=1234')).body.numbers.includes('1234'), false);
});

test('Motor entries charge per covered Panna, report the load, settle once and refund the full cost', async (t) => {
  const { User } = await import('../src/models.js');
  const { adminToken, userToken } = await import('../src/services.js');
  const { addDays, dateKey } = await import('../src/results.js');
  const date = addDays(dateKey(), 1);
  const at = (value) => Date.parse(`${date}T${value}:00+05:30`);
  t.mock.timers.enable({ apis: ['Date'], now: at('20:00') });
  const admin = (path, method = 'GET', body) => call(`/api/admin/${path}`, { token: adminToken(), method, body });
  const token = userToken(await User.findOne({ phone: '9123456780' }));
  const play = (path, method = 'GET', body) => call(`/api/play/${path}`, { token, method, body });
  const start = (await play('wallet')).body.balance;
  const created = await admin('markets', 'POST', { name: 'Motor practice', openTime: '21:00', closeTime: '23:00', practice: true });
  assert.equal(created.status, 201);
  const marketId = created.body._id;
  const publicDetail = async () => (await call(`/api/markets/${marketId}`)).body;
  const offer = async () => (await play(`markets/${marketId}`)).body;
  const upcoming = await publicDetail();
  const publicList = (await call('/api/markets')).body;
  assert.equal(upcoming.status, 'upcoming');
  assert.equal(upcoming.entryWindow.open, true);
  assert.equal(upcoming.entryWindow.both, true);
  assert.deepEqual(publicList.find((row) => row.id === marketId).entryWindow, upcoming.entryWindow);
  assert.equal((await offer()).open, true);
  const entry = (game, half, value, key) => ({ marketId, date, game, half, value, requestId: `motor-practice-entry-${key}` });
  const sp = entry('sp_motor', 'open', '4321', 1);
  const dp = entry('dp_motor', 'close', '50', 2);
  const placed = await play('entries', 'POST', sp);
  assert.equal(placed.status, 201);
  assert.equal(placed.body.cost, 40);
  assert.equal((await play('entries', 'POST', { ...sp, value: '1234' })).body.id, placed.body.id);
  assert.equal((await play('entries', 'POST', dp)).body.cost, 20);
  assert.equal((await play('entries', 'POST', entry('dp_motor', 'open', '99', 3))).status, 400);
  assert.equal((await play('wallet')).body.balance, start - 60);
  const report = () => admin(`practice/report?marketId=${marketId}&date=${date}`);
  const active = (await report()).body;
  assert.equal(active.totals.count, 2);
  assert.equal(active.totals.points, 60);
  assert.deepEqual(active.rows.map((row) => row._id.value).sort(), ['123', '124', '134', '234', '500', '550']);
  assert.ok(active.rows.every((row) => row.points === 10 && row.credited === 0));
  assert.deepEqual(active.entries.find((row) => row.game === 'sp_motor').coverage, ['123', '124', '134', '234']);

  const publish = (half, panna) => admin('results', 'PUT', { marketId, date, half, panna });
  t.mock.timers.setTime(at('21:00'));
  const closeOnly = (await publicDetail()).entryWindow;
  assert.equal(closeOnly.open, false);
  assert.equal(closeOnly.both, false);
  assert.equal(closeOnly.close, true);
  assert.equal((await play('entries', 'POST', entry('jodi', 'both', '60', 4))).status, 409);
  assert.equal((await publish('open', '123')).status, 200);
  assert.equal((await play('wallet')).body.balance, start - 60 + 1500);
  t.mock.timers.setTime(at('23:00'));
  const nextDay = addDays(date, 1);
  assert.equal((await offer()).close, false);
  assert.deepEqual((await publicDetail()).entryWindow.nextRound, { date: nextDay, time: '00:00' });
  const nextEntry = { ...entry('ank', 'open', '6', 5), date: nextDay };
  assert.equal((await play('entries', 'POST', nextEntry)).status, 409);
  assert.equal((await publish('close', '550')).status, 200);
  assert.equal((await publish('close', '550')).status, 200);
  assert.equal((await play('wallet')).body.balance, start - 60 + 4500);
  const settled = (await report()).body;
  assert.equal(settled.state, 'settled');
  assert.deepEqual(settled.rows.filter((row) => row.credited).map((row) => [row._id.value, row.credited]).sort(), [['123', 1500], ['550', 3000]]);
  assert.equal((await play('entries')).body.rows.find((row) => row.game === 'dp_motor').winningPick, '550');
  assert.equal((await admin('practice/void', 'POST', { marketId, date, reason: 'Fixture refund' })).status, 200);
  assert.equal((await play('wallet')).body.balance, start);
  t.mock.timers.setTime(Date.parse(`${nextDay}T00:00:00+05:30`));
  assert.equal((await offer()).date, nextDay);
  assert.equal((await publicDetail()).entryWindow.open, true);
  assert.equal((await play('entries', 'POST', nextEntry)).status, 201);
});

test('Jodi Bulk validates picks, debits once, and uses the published full result', async (t) => {
  const { User } = await import('../src/models.js');
  const { adminToken, userToken } = await import('../src/services.js');
  const { addDays, dateKey } = await import('../src/results.js');
  const date = addDays(dateKey(), 1);
  const at = (time) => Date.parse(`${date}T${time}:00+05:30`);
  t.mock.timers.enable({ apis: ['Date'], now: at('20:00') });
  const user = await User.findOne({ phone: '9123456780' });
  const token = userToken(user);
  const admin = (path, method = 'GET', body) => call(`/api/admin/${path}`, { token: adminToken(), method, body });
  const play = (path, method = 'GET', body) => call(`/api/play/${path}`, { token, method, body });
  const market = await admin('markets', 'POST', { name: 'Jodi Bulk practice', openTime: '21:00', closeTime: '23:00', practice: true });
  assert.equal(market.status, 201);
  const marketId = market.body._id;
  const { award } = (await play(`markets/${marketId}`)).body.games.jodi;
  assert.equal((await admin(`practice/wallet/${user.id}`, 'POST', {
    delta: 100, reason: 'Jodi Bulk fixture', requestId: 'jodi-bulk-fixture-grant',
  })).status, 200);
  const wallet = async () => (await play('wallet')).body;
  const initial = await wallet();
  const bulk = { marketId, date, game: 'jodi', half: 'both', points: 20, rate: award, values: ['42', '06', '00'], requestId: 'jodi-bulk-fixture-one' };
  const place = (body) => play('entries', 'POST', body);
  const bids = async () => (await play(`entries?marketId=${marketId}`)).body.rows;
  const report = async () => (await admin(`practice/report?marketId=${marketId}&date=${date}`)).body;
  const publish = (half, panna) => admin('results', 'PUT', { marketId, date, half, panna });
  for (const invalid of [
    { values: ['06', '06'] }, { values: ['6', '00'] }, { values: ['00', 6] },
    { values: ['06'] }, { half: 'close' }, { game: 'ank' }, { points: 9 }, { value: '06' },
  ]) assert.equal((await place({ ...bulk, ...invalid })).status, 400);
  assert.equal((await place({
    ...bulk, points: 10_000, values: Array.from({ length: 100 }, (_, index) => String(index).padStart(2, '0')),
  })).status, 409);
  assert.equal((await wallet()).balance, initial.balance);
  assert.deepEqual(await bids(), []);

  const [first, retry] = await Promise.all([place(bulk), place({ ...bulk, values: [...bulk.values].reverse() })]);
  assert.equal(first.status, 201);
  assert.deepEqual(first, retry);
  assert.equal(first.body.cost, 60);
  assert.equal((await wallet()).balance, initial.balance - 60);
  assert.equal((await place({ ...bulk, values: ['06', '43'] })).status, 409);
  const losing = await place({ ...bulk, values: ['12', '34'], points: 10, requestId: 'jodi-bulk-fixture-two' });
  assert.equal(losing.status, 201);
  assert.equal((await wallet()).balance, initial.balance - 80);
  assert.deepEqual((await report()).rows.map((row) => [row._id.value, row.points]), [
    ['00', 20], ['06', 20], ['42', 20], ['12', 10], ['34', 10],
  ]);

  t.mock.timers.setTime(at('21:00'));
  assert.equal((await place({ ...bulk, requestId: 'jodi-bulk-fixture-late' })).status, 409);
  assert.equal((await publish('open', '550')).status, 200);
  assert.ok((await bids()).every((entry) => entry.status === 'pending'));
  t.mock.timers.setTime(at('23:00'));
  assert.equal((await publish('close', '123')).status, 200);
  assert.equal((await publish('close', '123')).status, 200);
  const entries = await bids();
  const won = entries.find((entry) => entry._id === first.body.id);
  assert.equal(won.status, 'won');
  assert.equal(won.winningPick, '06');
  assert.deepEqual(won.coverage, ['00', '06', '42']);
  assert.equal(won.credited, 2 * award);
  assert.equal(entries.find((entry) => entry._id === losing.body.id).status, 'lost');
  assert.equal((await wallet()).balance, initial.balance - 80 + 2 * award);
  assert.deepEqual((await report()).rows.filter((row) => row.credited).map((row) => [row._id.value, row.credited]), [['06', 2 * award]]);

  assert.equal((await admin('practice/void', 'POST', { marketId, date, reason: 'Jodi Bulk fixture refund' })).status, 200);
  assert.equal((await wallet()).balance, initial.balance);
});

test('digit and Panna bulk entries settle by session and Odd Even counts zero as even', async (t) => {
  const { User } = await import('../src/models.js');
  const { adminToken, userToken } = await import('../src/services.js');
  const { addDays, dateKey } = await import('../src/results.js');
  const date = addDays(dateKey(), 1);
  const at = (time) => Date.parse(`${date}T${time}:00+05:30`);
  t.mock.timers.enable({ apis: ['Date'], now: at('20:00') });
  const user = await User.findOne({ phone: '9123456780' });
  const token = userToken(user);
  const admin = (path, method = 'GET', body) => call(`/api/admin/${path}`, { token: adminToken(), method, body });
  const play = (path, method = 'GET', body) => call(`/api/play/${path}`, { token, method, body });
  const market = await admin('markets', 'POST', { name: 'Bulk session fixture', openTime: '21:00', closeTime: '23:00', practice: true });
  assert.equal(market.status, 201);
  const marketId = market.body._id;
  const { games } = (await play(`markets/${marketId}`)).body;
  assert.deepEqual(['ank', 'jodi', 'single', 'double', 'triple'].map((game) => games[game].bulkLimit), [10, 100, 120, 90, 10]);
  assert.equal(games.odd_even.award, 19);
  assert.deepEqual((await play('games/odd_even/numbers')).body.numbers, ['Odd', 'Even']);
  assert.equal((await admin('practice/games/odd_even/numbers/Even', 'DELETE')).status, 400);
  assert.equal((await admin(`practice/wallet/${user.id}`, 'POST', {
    delta: 160, reason: 'Bulk session fixture', requestId: 'bulk-session-fixture-grant',
  })).status, 200);
  const wallet = async () => (await play('wallet')).body.balance;
  const initial = await wallet();
  const place = (options) => play('entries', 'POST', { marketId, date, points: 20, ...options });
  const entry = (game, half, values) => ({ game, half, values, requestId: `bulk-session-fixture-${game}` });
  const bets = async () => (await play(`entries?marketId=${marketId}`)).body.rows;
  const report = async () => (await admin(`practice/report?marketId=${marketId}&date=${date}`)).body;
  const publish = (half, panna) => admin('results', 'PUT', { marketId, date, half, panna });
  const digit = entry('ank', 'open', ['6', '0']);
  const single = entry('single', 'open', ['123', '124']);
  const double = entry('double', 'close', ['112', '550']);
  const triple = entry('triple', 'close', ['000', '111']);
  for (const invalid of [
    { ...digit, half: 'both' }, { ...digit, values: ['0', '0'] }, { ...digit, values: '0,6' },
    { ...single, values: ['112', '124'] }, { ...double, values: ['112', '111'] },
    { ...triple, values: ['000', '112'] }, entry('odd_even', 'close', ['Even', 'Odd']),
    { game: 'odd_even', half: 'open', value: '0', requestId: 'odd-even-invalid-fixture' },
  ]) assert.equal((await place(invalid)).status, 400);
  assert.equal(await wallet(), initial);

  for (const body of [digit, single, double]) {
    const response = await place(body);
    assert.equal(response.status, 201);
    assert.equal(response.body.cost, 40);
  }
  assert.equal((await place({ ...digit, values: ['0', '6'] })).body.cost, 40);
  const parity = { game: 'odd_even', half: 'close', value: 'Even', requestId: 'odd-even-close-fixture' };
  assert.equal((await place(parity)).status, 201);
  assert.equal((await admin('practice/games/odd_even/rate', 'PUT', { award: 18 })).status, 200);
  assert.equal(await wallet(), initial - 140);

  t.mock.timers.setTime(at('21:00'));
  assert.equal((await place({ ...digit, requestId: 'bulk-late-open-fixture' })).status, 409);
  assert.equal((await place(triple)).status, 201);
  assert.equal((await publish('open', '123')).status, 200);
  const openResults = await bets();
  assert.equal(openResults.find((row) => row.game === 'ank').winningPick, '6');
  assert.equal(openResults.find((row) => row.game === 'single').winningPick, '123');
  assert.ok(openResults.filter((row) => row.half === 'close').every((row) => row.status === 'pending'));
  assert.ok((await report()).rows.every((row) => row.points === 20));

  t.mock.timers.setTime(at('23:00'));
  assert.equal((await place({ ...triple, requestId: 'bulk-late-close-fixture' })).status, 409);
  assert.equal((await publish('close', '000')).status, 200);
  const complete = Object.fromEntries((await bets()).map((row) => [row.game, row]));
  assert.equal(complete.triple.winningPick, '000');
  assert.equal(complete.double.status, 'lost');
  assert.equal(complete.odd_even.status, 'won');
  assert.equal(complete.odd_even.credited, 38);
  assert.equal((await report()).winners['odd_even:close'], 'Even');
  assert.equal(await wallet(), initial - 180 + 2 * (games.ank.award + games.single.award + games.triple.award + games.odd_even.award));
  assert.equal((await admin('practice/void', 'POST', { marketId, date, reason: 'Bulk session fixture refund' })).status, 200);
  assert.equal(await wallet(), initial);
});

test('UPI returns are reported automatically and verified deposits credit the correct wallet once', async (t) => {
  const { config } = await import('../src/config.js');
  const { User } = await import('../src/models.js');
  const { UpiTopUp } = await import('../src/upi-top-ups.js');
  const { adminToken, userToken } = await import('../src/services.js');
  const user = await User.findOne({ phone: '9123456780' });
  const other = await User.findOne({ _id: { $ne: user._id }, active: true });
  const token = userToken(user);
  const otherToken = userToken(other);
  const admin = adminToken();
  const path = '/api/play/wallet/upi';
  const adminPath = '/api/admin/bank/top-ups';
  const body = { points: 300, requestId: 'create-upi-fixture-123' };
  const create = (value = body) => call(path, { method: 'POST', token, body: value });
  const wallet = () => call('/api/play/wallet', { token });
  const originalSetting = config.upiManualTopUps;
  t.after(() => { config.upiManualTopUps = originalSetting; });
  config.upiManualTopUps = false;
  assert.equal((await create()).status, 403);
  assert.equal((await call(path, { token })).body.enabled, false);
  config.upiManualTopUps = true;
  assert.equal((await call('/api/play/wallet/top-up', { method: 'POST', token, body })).status, 409);
  const originalBalance = (await wallet()).body.balance;
  const created = await create();
  assert.equal(created.status, 201);
  const { id, upiUrl } = created.body;
  const orderRecord = await UpiTopUp.findById(id).lean();
  assert.equal(orderRecord.payerName, user.name);
  assert.equal(orderRecord.payerPhone, user.phone);
  assert.equal(created.body.payerPhone, undefined);
  assert.equal(new URL(upiUrl).searchParams.get('am'), '300.00');
  assert.equal(new URL(upiUrl).searchParams.get('tr'), id);
  assert.equal(new URL(upiUrl).searchParams.get('pa'), 'second@bank');
  assert.equal(new URL(upiUrl).searchParams.get('mc'), '0123');
  const changedCode = await call('/api/admin/bank', {
    method: 'PUT', token: admin, body: { merchantName: 'Demo Merchant', upiId: 'second@bank', merchantCode: '0789' },
  });
  assert.equal(changedCode.status, 200);
  const retried = await create();
  assert.equal(retried.body.id, id);
  assert.equal(new URL(retried.body.upiUrl).searchParams.get('mc'), '0123');
  assert.equal((await create({ ...body, points: 500 })).status, 409);
  const report = (access = token) => call(`${path}/${id}/return`, {
    method: 'PUT', token: access, body: { status: 'SUCCESS', reference: 'TXN1234567', points: 50000 },
  });
  assert.equal((await report(otherToken)).status, 404);
  assert.equal((await report()).body.reportedStatus, 'SUCCESS');
  assert.equal((await report()).body.id, id);
  assert.equal((await wallet()).body.balance, originalBalance);
  const upiWallet = async () => (await call(path, { token })).body;
  assert.equal((await upiWallet()).pendingPoints, 300);
  assert.equal((await call(adminPath, { token })).status, 401);
  const queue = (await call(adminPath, { token: admin })).body.orders;
  const pending = queue.find((row) => row.id === id);
  assert.equal(pending.reportedReference, 'TXN1234567');
  assert.equal(pending.approvedAt, null);
  assert.equal(pending.user.phone, user.phone);
  assert.equal((await call(path, { token: otherToken })).body.orders.some((order) => order.id === id), false);

  const proof = { receivedPaise: 30000, bankReference: 'BANK9000123' };
  const approve = (orderId, value = proof, access = admin) => call(`${adminPath}/${orderId}/approve`, {
    method: 'POST', token: access, body: value,
  });
  const review = (state, access = admin) => call(`${adminPath}/${id}/review`, {
    method: 'PUT', token: access, body: { state },
  });
  assert.equal((await review('no_deposit', token)).status, 401);
  assert.equal((await review('approved')).status, 400);
  const closed = await review('no_deposit');
  assert.equal(closed.status, 200);
  assert.ok(closed.body.noDepositAt);
  assert.equal((await review('no_deposit')).body.noDepositAt, closed.body.noDepositAt);
  assert.equal((await upiWallet()).pendingPoints, 0);
  assert.equal((await wallet()).body.balance, originalBalance);
  assert.equal((await call(adminPath, { token: admin })).body.orders.some((row) => row.id === id), false);
  assert.equal((await call(`${adminPath}?status=no_deposit`, { token: admin })).body.orders.find((row) => row.id === id).reportedStatus, 'SUCCESS');
  assert.equal((await approve(id)).status, 409);
  assert.equal((await review('pending')).body.noDepositAt, null);
  assert.equal((await upiWallet()).pendingPoints, 300);
  assert.equal((await approve(id, proof, token)).status, 401);
  assert.equal((await approve(id, { receivedPaise: 30000 })).status, 400);
  assert.equal((await approve(id, { ...proof, receivedPaise: 300 })).status, 409);
  for (const result of await Promise.all([approve(id), approve(id)])) {
    assert.equal(result.status, 200);
    assert.ok(result.body.approvedAt);
  }
  assert.equal((await review('no_deposit')).status, 409);
  assert.equal((await upiWallet()).pendingPoints, 0);
  const second = await create({ ...body, requestId: 'create-upi-fixture-456' });
  assert.equal(second.status, 201);
  assert.equal(new URL(second.body.upiUrl).searchParams.get('mc'), '0789');
  assert.equal((await approve(second.body.id, { ...proof, bankReference: 'bank9000123' })).status, 409);
  const verified = (await wallet()).body;
  assert.equal(verified.balance, originalBalance + 300);
  const allLedgerRows = [...verified.rows];
  for (let cursor = verified.next; cursor;) {
    const page = (await call(`/api/play/wallet?before=${cursor}`, { token })).body;
    allLedgerRows.push(...page.rows);
    cursor = page.next;
  }
  assert.equal(allLedgerRows.filter((row) => row.kind === 'upi_credit' && String(row.paymentOrderId) === id).length, 1);
  assert.equal((await call(`${adminPath}?status=approved`, { token: admin })).body.orders.find((row) => row.id === id).bankReference, proof.bankReference);

  const archivedOrder = await UpiTopUp.create({
    userId: new mongoose.Types.ObjectId(), requestId: 'checkout-contact-fixture', points: 5, expectedPaise: 500,
    payerName: 'Checkout Contact', payerPhone: '9000000016',
  });
  const archivedRow = (await call(adminPath, { token: admin })).body.orders.find((row) => row.id === archivedOrder.id);
  assert.deepEqual(archivedRow.user, { name: 'Checkout Contact', phone: '9000000016' });
});
