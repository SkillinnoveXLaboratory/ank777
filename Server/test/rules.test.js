import test from 'node:test';
import assert from 'node:assert/strict';
process.env.NODE_ENV = 'test';
const { validValue, matches, pointRules } = await import('../server.js');

test('each simulated game type validates its required number shape', () => {
  assert.equal(validValue('open_ank', '4'), true);
  assert.equal(validValue('open_ank', '44'), false);
  assert.equal(validValue('jodi', '45'), true);
  assert.equal(validValue('jodi', '4'), false);
  assert.equal(validValue('open_patti', '123'), true);
  assert.equal(validValue('close_patti', '12'), false);
  assert.equal(validValue('unknown', '1'), undefined);
});

test('published result matching uses open/close jodi digits and pattis correctly', () => {
  const result = { openPanna: '123', jodi: '45', closePanna: '678' };
  assert.equal(matches({ type: 'open_ank', value: '4' }, result), true);
  assert.equal(matches({ type: 'close_ank', value: '5' }, result), true);
  assert.equal(matches({ type: 'jodi', value: '45' }, result), true);
  assert.equal(matches({ type: 'open_patti', value: '123' }, result), true);
  assert.equal(matches({ type: 'close_patti', value: '678' }, result), true);
  assert.equal(matches({ type: 'jodi', value: '54' }, result), false);
  assert.equal(Object.keys(pointRules).length, 5);
});
