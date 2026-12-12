// Spending insights tests. The aggregation pipeline itself is run with mingo,
// a library that executes MongoDB pipelines in JavaScript, so no database is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import 'mingo/init/system';
import { Aggregator } from 'mingo';
import { guessCategory } from '../src/utils/categories.js';
import { insightsPipeline, isMonth, lastMonths, monthIn, shapeInsights } from '../src/utils/insights.js';

test('guessCategory picks a category from the description', () => {
  assert.equal(guessCategory('Rent for December'), 'rent');
  assert.equal(guessCategory('BESCOM bill Nov'), 'utilities');
  assert.equal(guessCategory('Airtel Wi-Fi'), 'internet');
  assert.equal(guessCategory('Milk and eggs'), 'groceries');
  assert.equal(guessCategory('Swiggy dinner'), 'food');
  assert.equal(guessCategory('Maid salary'), 'household');
  assert.equal(guessCategory('Uber to airport'), 'transport');
  assert.equal(guessCategory('Birthday gift for Kabir'), 'other');
});

test('lastMonths counts back across a year boundary', () => {
  assert.deepEqual(lastMonths('2026-02', 4), ['2025-11', '2025-12', '2026-01', '2026-02']);
  assert.deepEqual(lastMonths('2026-12', 1), ['2026-12']);
});

test('monthIn uses the viewer time zone', () => {
  const lateNightUtc = new Date('2026-11-30T20:00:00Z'); // already 1 Dec, 01:30 in India
  assert.equal(monthIn(lateNightUtc, 'Asia/Kolkata'), '2026-12');
  assert.equal(monthIn(lateNightUtc, 'UTC'), '2026-11');
  assert.ok(isMonth('2026-12'));
  assert.ok(!isMonth('2026-13'));
});

// Sample flat: Asha (a), Ravi (r), Meera (m)
const H = 'flat302';
const members = [
  { _id: 'a', name: 'Asha Rao' },
  { _id: 'r', name: 'Ravi Kumar' },
  { _id: 'm', name: 'Meera Iyer' },
];
const expense = (date, amount, category, paidBy, splitAmong, extra = {}) => ({
  household: H, date: new Date(date), amount, category, paidBy, splitAmong, description: `${category} ${amount}`, ...extra,
});
const sample = [
  expense('2026-11-05T10:00:00Z', 15000, 'rent', 'a', ['a', 'r', 'm']),
  expense('2026-11-20T10:00:00Z', 900, 'groceries', 'r', ['a', 'r', 'm']),
  expense('2026-12-05T10:00:00Z', 15000, 'rent', 'a', ['a', 'r', 'm']),
  expense('2026-12-08T10:00:00Z', 3240, 'utilities', 'm', ['a', 'r', 'm']),
  expense('2026-12-10T10:00:00Z', 600, 'food', 'r', ['r', 'm']), // only Ravi and Meera ate
  expense('2026-11-30T20:00:00Z', 300, undefined, 'r', ['a', 'r', 'm']), // 1 Dec in India; no category -> other
  expense('2026-12-11T10:00:00Z', 5000, undefined, 'm', ['a'], { isSettlement: true }), // repayment: not spending
  { ...expense('2026-12-09T10:00:00Z', 99999, 'rent', 'a', ['a']), household: 'another-flat' },
];

function run(month = '2026-12', count = 3, tz = 'Asia/Kolkata') {
  const months = lastMonths(month, count);
  const [facet] = new Aggregator(insightsPipeline(H, months, tz)).run(sample);
  return shapeInsights(facet, months, members);
}

test('pipeline totals spending per month and category, in the viewer time zone', () => {
  const { months } = run();
  assert.deepEqual(months.map((m) => m.month), ['2026-10', '2026-11', '2026-12']);
  assert.equal(months[0].total, 0);
  assert.equal(months[1].total, 15900);
  assert.equal(months[2].total, 15000 + 3240 + 600 + 300);
  assert.equal(months[2].byCategory.other, 300); // the late-night expense counts in December in India
});

test('repayments and other flats are left out', () => {
  const { selected } = run();
  assert.equal(selected.expenseCount, 4);
  assert.ok(!selected.biggest.some((e) => e.amount === 99999 || e.amount === 5000));
});

test('selected month: categories sorted, compared with last month', () => {
  const { selected } = run();
  assert.equal(selected.previousMonth, '2026-11');
  assert.equal(selected.previousTotal, 15900);
  assert.deepEqual(selected.categories.map((c) => c.category), ['rent', 'utilities', 'food', 'other', 'groceries']);
  const groceries = selected.categories.find((c) => c.category === 'groceries');
  assert.deepEqual(groceries, { category: 'groceries', total: 0, previous: 900 }); // shown because it dropped to 0
});

test('who paid vs who used it, per person', () => {
  const people = Object.fromEntries(run().selected.people.map((p) => [p.user._id, p]));
  assert.equal(people.a.paid, 15000);
  assert.equal(people.r.paid, 900);
  assert.equal(people.m.paid, 3240);
  // Asha's share: a third of rent, utilities and the 300; nothing of the food Ravi and Meera shared
  assert.equal(people.a.share, 6180);
  assert.equal(people.r.share, 6180 + 300);
  const totalShares = Object.values(people).reduce((sum, p) => sum + p.share, 0);
  assert.equal(Math.round(totalShares), 19140); // shares add up to what was spent
});

test('biggest expenses come first, with payer names', () => {
  const { biggest } = run().selected;
  assert.equal(biggest[0].amount, 15000);
  assert.equal(biggest[0].paidBy.name, 'Asha Rao');
  assert.equal(biggest.length, 4);
});

test('an empty month still returns a full, zeroed shape', () => {
  const { months, selected } = run('2025-06', 6);
  assert.equal(months.length, 6);
  assert.ok(months.every((m) => m.total === 0));
  assert.equal(selected.total, 0);
  assert.deepEqual(selected.categories, []);
  assert.equal(selected.people.length, 3);
});
