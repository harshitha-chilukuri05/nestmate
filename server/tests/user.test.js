import { test } from 'node:test';
import assert from 'node:assert/strict';
import User from '../src/models/User.js';

const errorFor = (upiId) => new User({ name: 'Asha', email: 'asha@example.com', password: 'x', upiId }).validateSync()?.errors.upiId;

test('accepts real-looking UPI IDs', () => {
  for (const id of ['asha@okhdfcbank', 'asha.rao-92@ybl', '9876543210@paytm', 'ravi_k@oksbi']) {
    assert.equal(errorFor(id), undefined, id);
  }
});

test('an empty UPI ID is allowed (it is optional)', () => {
  assert.equal(errorFor(''), undefined);
});

test('rejects malformed UPI IDs', () => {
  for (const id of ['asha', 'asha@', '@ybl', 'asha@@ybl', 'asha rao@ybl', 'asha@1bank']) {
    assert.ok(errorFor(id), id);
  }
});
