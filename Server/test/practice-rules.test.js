import test from 'node:test';
import assert from 'node:assert/strict';
import { motorCoverage, pannas, practiceWindow, validPick, winningValue } from '../src/practice-rules.js';

test('practice formats distinguish repeated digits, order, sessions and leading zeroes', () => {
  for (const [game, half, value] of [
    ['ank', 'open', '0'], ['jodi', 'both', '05'], ['single', 'close', '190'],
    ['double', 'open', '550'], ['triple', 'close', '000'], ['half_open', 'both', '0550'],
    ['half_close', 'both', '1230'], ['full', 'both', '000000'],
  ]) assert.equal(validPick(game, half, value), true);
  for (const [game, half, value] of [
    ['single', 'close', '019'], ['single', 'close', '550'], ['double', 'open', '555'],
    ['triple', 'close', '559'], ['jodi', 'close', '05'], ['ank', 'open', 0], ['toString', 'open', '1'],
    ['half_open', 'both', '0055'], ['half_close', 'open', '1230'], ['full', 'both', '123055'],
  ]) assert.equal(validPick(game, half, value), false);
  assert.equal(winningValue({ game: 'triple', half: 'close' }, { complete: true, closePanna: '000' }), '000');
  assert.equal(winningValue({ game: 'jodi', half: 'both' }, { complete: false }), null);
});

test('number catalogues and Motor coverage use canonical Pannas', () => {
  assert.deepEqual(Object.values(pannas).map((values) => values.length), [120, 90, 10]);
  assert.equal(new Set(Object.values(pannas).flat()).size, 220);
  assert.deepEqual(motorCoverage('sp_motor', '4321'), ['123', '124', '134', '234']);
  assert.deepEqual(motorCoverage('dp_motor', '05'), ['550', '500']);
  assert.equal(motorCoverage('dp_motor', '1234').length, 12);
  assert.equal(validPick('sp_motor', 'open', '201'), true);
  assert.equal(validPick('dp_motor', 'close', '05'), true);
  for (const [game, session, number] of [
    ['sp_motor', 'both', '1234'], ['sp_motor', 'open', '12'],
    ['sp_motor', 'open', '1123'], ['dp_motor', 'close', '00'], ['dp_motor', 'close', '1'],
  ]) assert.equal(validPick(game, session, number), false);
});

test('next entry windows skip non-running dates and respect overnight rollover', () => {
  const friday = '2026-12-04';
  const now = new Date(`${friday}T22:00:00+05:30`);
  const market = { active: true, practice: true, openTime: '14:00', closeTime: '17:00', days: [1, 2, 3, 4, 5] };
  assert.deepEqual(practiceWindow(market, friday, null, null, now).nextRound, { date: '2026-12-07', time: '00:00' });
  const overnightMarket = { ...market, closeTime: '01:30', days: [4, 5, 6] };
  const full = practiceWindow(overnightMarket, friday, { ...overnightMarket, count: 200 }, null, now);
  assert.equal(full.reason, 'full');
  assert.equal(full.close, false);
  assert.deepEqual(full.nextRound, { date: '2026-12-05', time: '01:30' });
  const holiday = practiceWindow(market, '2026-12-05', null, null, new Date('2026-12-05T01:00:00+05:30'));
  assert.equal(holiday.reason, 'holiday');
  assert.deepEqual(holiday.nextRound, { date: '2026-12-07', time: '00:00' });
});
