import test from 'node:test';
import assert from 'node:assert/strict';
import { upiActivityMessage, upiActivityReturn } from '../src/lib/upi-result.js';

test('UPI activity messages distinguish reported success, failure and pending', () => {
  assert.equal(
    upiActivityMessage({ resultCode: -1, extra: { response: 'txnId=example&status=success' } }),
    'UPI app reported success. Payment verification pending.',
  );
  assert.equal(
    upiActivityMessage({ resultCode: -1, extra: { Status: 'FAILURE' } }),
    'UPI app reported failure.',
  );
  assert.equal(
    upiActivityMessage({ resultCode: -1, data: 'upi://return?%53tatus=%53UBMITTED' }),
    'Payment pending.',
  );
});

test('UPI activity automatically captures a usable reference when the app returns one', () => {
  assert.deepEqual(upiActivityReturn({
    resultCode: -1, extra: { response: 'Status=SUCCESS&txnRef=ORDER001&txnId=TXN002&ApprovalRefNo=00012345' },
  }), { status: 'SUCCESS', reference: '00012345' });
  assert.deepEqual(upiActivityReturn({
    resultCode: -1, extra: { tezResponse: '{"Status":"SUBMITTED","txnId":"TXN003"}' },
  }), { status: 'SUBMITTED', reference: 'TXN003' });
  assert.deepEqual(upiActivityReturn({
    resultCode: -1, extra: { response: 'Status=SUCCESS&txnRef=ORDER001' },
  }), { status: 'SUCCESS' });
});

test('cancelled, missing, malformed and conflicting activity responses are unconfirmed', () => {
  const unconfirmed = 'Payment app closed without confirmation. Android cannot tell whether the user tapped Cancel or the app exited without a result.';
  const examples = [
    null,
    { resultCode: 0 },
    { resultCode: 0, extra: { response: 'Status=SUCCESS' } },
    { resultCode: -1 },
    { resultCode: -1, extra: { response: 'txnId=SUCCESS&Status=%ZZ' } },
    { resultCode: -1, extra: { Status: 'SUCCESS' }, data: 'upi://return?Status=FAILURE' },
  ];
  for (const result of examples) assert.equal(upiActivityMessage(result), unconfirmed);
});
