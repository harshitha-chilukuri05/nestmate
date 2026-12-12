import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextIndex, nextDueDate } from '../src/utils/choreRotation.js';

test('nextIndex moves to the next person and wraps around', () => {
  assert.equal(nextIndex(0, 3), 1);
  assert.equal(nextIndex(2, 3), 0);
  assert.equal(nextIndex(0, 1), 0);
  assert.equal(nextIndex(0, 0), 0);
});

test('chore done early: next due date counts from the old due date', () => {
  const due = new Date(2026, 0, 10); // due 10 Jan
  const now = new Date(2026, 0, 8); // done 8 Jan
  assert.deepEqual(nextDueDate(due, 'weekly', now), new Date(2026, 0, 17));
});

test('chore done late: next due date counts from today', () => {
  const due = new Date(2026, 0, 10); // due 10 Jan
  const now = new Date(2026, 0, 12, 18, 30); // done 12 Jan evening
  assert.deepEqual(nextDueDate(due, 'daily', now), new Date(2026, 0, 13));
  assert.deepEqual(nextDueDate(due, 'weekly', now), new Date(2026, 0, 19));
});

test('monthly chores move by a calendar month', () => {
  const due = new Date(2026, 2, 5);
  assert.deepEqual(nextDueDate(due, 'monthly', new Date(2026, 2, 1)), new Date(2026, 3, 5));
});

// ---------- Vacation mode and leaving ----------
import { isAway, pickTurn, removeFromRotation } from '../src/utils/choreRotation.js';
import { availability } from '../src/utils/members.js';

const everyone = ['asha', 'ravi', 'meera', 'kabir'];
const allHome = () => true;

test('isAway is true only until the chosen moment', () => {
  const now = new Date(2026, 11, 12, 10, 0);
  assert.equal(isAway({ awayUntil: new Date(2026, 11, 20, 23, 59) }, now), true);
  assert.equal(isAway({ awayUntil: new Date(2026, 11, 11, 23, 59) }, now), false); // already back
  assert.equal(isAway({ awayUntil: null }, now), false);
  assert.equal(isAway({}, now), false);
});

test('pickTurn returns the start position when everyone is home', () => {
  assert.equal(pickTurn(everyone, 1, allHome), 1);
  assert.equal(pickTurn(everyone, 4, allHome), 0); // wraps around
});

test('pickTurn skips people who are away', () => {
  const ravisAway = (id) => id !== 'ravi';
  assert.equal(pickTurn(everyone, 1, ravisAway), 2); // Ravi's turn goes to Meera

  const ravisAndMeerasAway = (id) => id !== 'ravi' && id !== 'meera';
  assert.equal(pickTurn(everyone, 1, ravisAndMeerasAway), 3); // ...or to Kabir
  assert.equal(pickTurn(everyone, 3, (id) => id === 'ravi'), 1); // wraps all the way round to Ravi
});

test('pickTurn keeps the chore with someone if the whole flat is away', () => {
  assert.equal(pickTurn(everyone, 2, () => false), 2);
  assert.equal(pickTurn([], 0, allHome), 0);
});

test('removeFromRotation: someone before the current person leaves, the same person keeps the turn', () => {
  // Meera (index 2) has the turn, Asha (index 0) leaves
  const { rotation, currentIndex } = removeFromRotation(everyone, 2, 'asha');
  assert.deepEqual(rotation, ['ravi', 'meera', 'kabir']);
  assert.equal(rotation[currentIndex], 'meera');
});

test('removeFromRotation: someone after the current person leaves, nothing moves', () => {
  const { rotation, currentIndex } = removeFromRotation(everyone, 1, 'kabir');
  assert.equal(rotation[currentIndex], 'ravi');
});

test('removeFromRotation: the person whose turn it is leaves, the next person takes over', () => {
  assert.equal(removeFromRotation(everyone, 1, 'ravi').rotation[removeFromRotation(everyone, 1, 'ravi').currentIndex], 'meera');
  // last in the list leaves on their turn -> wraps to the first person
  const last = removeFromRotation(everyone, 3, 'kabir');
  assert.equal(last.rotation[last.currentIndex], 'asha');
});

test('removeFromRotation handles the last person and unknown ids', () => {
  assert.deepEqual(removeFromRotation(['asha'], 0, 'asha'), { rotation: [], currentIndex: 0 });
  assert.deepEqual(removeFromRotation(everyone, 2, 'zoya'), { rotation: everyone, currentIndex: 2 });
});

test('availability: away people and ex-members cannot take a turn', () => {
  const now = new Date(2026, 11, 12);
  const household = {
    members: [
      { _id: 'asha', awayUntil: null },
      { _id: 'ravi', awayUntil: new Date(2026, 11, 20) },
      { _id: 'meera', awayUntil: new Date(2026, 11, 1) }, // trip already over
    ],
  };
  const canTakeTurn = availability(household, now);
  assert.equal(canTakeTurn('asha'), true);
  assert.equal(canTakeTurn('ravi'), false);
  assert.equal(canTakeTurn('meera'), true);
  assert.equal(canTakeTurn('kabir'), false); // not in the flat
  assert.equal(canTakeTurn({ _id: 'asha' }), true); // works with populated members too
});
