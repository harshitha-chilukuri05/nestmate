import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitEvenly, computeBalances, settleUp } from '../src/utils/balances.js';

test('splitEvenly hands out leftover paise so shares add up exactly', () => {
  assert.deepEqual(splitEvenly(1000, 3), [334, 333, 333]);
  assert.deepEqual(splitEvenly(900, 3), [300, 300, 300]);
  assert.equal(splitEvenly(10001, 7).reduce((a, b) => a + b), 10001);
});

test('computeBalances: payer is credited, everyone in the split is charged', () => {
  const balances = computeBalances(
    [{ amount: 300, paidBy: 'asha', splitAmong: ['asha', 'ravi', 'meera'] }],
    ['asha', 'ravi', 'meera']
  );
  // Asha paid 300 and owes 100 of it herself -> she is owed 200
  assert.deepEqual(balances, { asha: 20000, ravi: -10000, meera: -10000 });
});

test('balances always add up to zero', () => {
  const balances = computeBalances(
    [
      { amount: 99.99, paidBy: 'a', splitAmong: ['a', 'b', 'c'] },
      { amount: 450, paidBy: 'b', splitAmong: ['a', 'c'] },
      { amount: 12.5, paidBy: 'c', splitAmong: ['a', 'b', 'c', 'd'] },
    ],
    ['a', 'b', 'c', 'd']
  );
  assert.equal(Object.values(balances).reduce((x, y) => x + y, 0), 0);
});

test('a settlement cancels out a debt', () => {
  const balances = computeBalances(
    [
      { amount: 200, paidBy: 'a', splitAmong: ['a', 'b'] },
      { amount: 100, paidBy: 'b', splitAmong: ['a'] }, // b pays a back
    ],
    ['a', 'b']
  );
  assert.deepEqual(balances, { a: 0, b: 0 });
});

test('settleUp produces payments that clear every balance', () => {
  const balances = { a: 50000, b: -20000, c: -20000, d: -10000 };
  const payments = settleUp(balances);

  const after = { ...balances };
  for (const p of payments) {
    after[p.from] += p.amount;
    after[p.to] -= p.amount;
  }
  assert.ok(Object.values(after).every((v) => v === 0));
  // Never more than (people - 1) payments
  assert.ok(payments.length <= 3);
});

test('settleUp returns nothing when everyone is even', () => {
  assert.deepEqual(settleUp({ a: 0, b: 0 }), []);
});
