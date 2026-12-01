import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, ankOf, chartWeeks, computeStats, isValidPanna, marketStatus, visibleResult } from '../src/results.js';

test('panna validation follows ascending order with 0 as 10', () => {
  for (const ok of ['128', '190', '550', '000', '777', '360', '100']) assert.equal(isValidPanna(ok), true, ok);
  for (const bad of ['821', '012', '12', '1234', 'abc', '', '091']) assert.equal(isValidPanna(bad), false, bad);
});

test('ank is the last digit of the panna digit sum', () => {
  assert.equal(ankOf('128'), 1);
  assert.equal(ankOf('569'), 0);
  assert.equal(ankOf('000'), 0);
});

test('visible result hides scheduled halves and builds text', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  const later = new Date('2026-12-01T11:00:00Z');
  assert.equal(visibleResult({ marketDate: '2026-12-01', openPanna: '128', openAt: later }, now), null);
  const half = visibleResult({ marketDate: '2026-12-01', openPanna: '128' }, now);
  assert.equal(half.text, '128-1*-***');
  assert.equal(half.complete, false);
  const scheduledClose = visibleResult({ marketDate: '2026-12-01', openPanna: '128', closePanna: '569', closeAt: later }, now);
  assert.equal(scheduledClose.text, '128-1*-***');
  const full = visibleResult({ marketDate: '2026-12-01', openPanna: '128', closePanna: '569' }, now);
  assert.deepEqual([full.text, full.jodi, full.complete], ['128-10-569', '10', true]);
});

test('market status respects running days and times', () => {
  const m = { openTime: '10:00', closeTime: '11:00', days: [1, 2, 3, 4, 5] };
  assert.equal(marketStatus(m, 9 * 60, 1), 'upcoming');
  assert.equal(marketStatus(m, 10 * 60 + 30, 1), 'running');
  assert.equal(marketStatus(m, 11 * 60, 1), 'closed');
  assert.equal(marketStatus(m, 10 * 60 + 30, 0), 'holiday');
});

test('chart weeks run Monday to Sunday and include history', () => {
  const now = new Date('2026-12-02T12:00:00Z'); // Wednesday in IST
  const results = [{ marketDate: '2026-11-30', openPanna: '128', closePanna: '569' }];
  const c = chartWeeks(results, 2, now);
  assert.equal(c.rows.length, 2);
  assert.equal(c.rows[1].start, '2026-11-30');
  assert.equal(c.rows[1].days[0].result.jodi, '10');
  assert.equal(c.rows[1].days[6].result, null);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('stats count open/close anks, top jodi and last seen', () => {
  const now = new Date('2026-12-05T12:00:00Z');
  const rows = [
    { marketDate: '2026-12-04', openPanna: '128', closePanna: '569' }, // 1,0 -> 10
    { marketDate: '2026-12-03', openPanna: '128', closePanna: '569' }, // 10
    { marketDate: '2026-12-02', openPanna: '237', closePanna: '135' }, // 2,9 -> 29
  ];
  const s = computeStats(rows, now);
  assert.equal(s.days, 3);
  assert.equal(s.open[1], 2);
  assert.equal(s.close[0], 2);
  assert.deepEqual(s.topJodi[0], { value: '10', count: 2 });
  assert.equal(s.lastSeen[1], 0);
  assert.equal(s.lastSeen[2], 2);
  assert.equal(s.lastSeen[5], null);
});
