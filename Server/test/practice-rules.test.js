import test from 'node:test';
import assert from 'node:assert/strict';
import { motorCoverage, pannas, validPick, winningValue } from '../src/practice-rules.js';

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
