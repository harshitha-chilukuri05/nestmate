// Chore scheduling helpers. Pure functions so they can be unit tested.

export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Whose turn is next: move one step along the rotation and wrap around at the end. */
export function nextIndex(currentIndex, rotationLength) {
  if (rotationLength === 0) return 0;
  return (currentIndex + 1) % rotationLength;
}

/**
 * When a chore is done, when is it due next?
 * We count from whichever is later: the old due date or today.
 * - Done early (due Friday, done Wednesday) -> next due is Friday + 1 period.
 * - Done late (due Monday, done Wednesday)  -> next due is Wednesday + 1 period,
 *   so a late chore doesn't stay "overdue" forever.
 */
export function nextDueDate(currentDue, frequency, now = new Date()) {
  const base = new Date(Math.max(startOfDay(currentDue).getTime(), startOfDay(now).getTime()));

  if (frequency === 'daily') base.setDate(base.getDate() + 1);
  else if (frequency === 'weekly') base.setDate(base.getDate() + 7);
  else if (frequency === 'monthly') base.setMonth(base.getMonth() + 1);
  else throw new Error(`Unknown frequency: ${frequency}`);

  return base;
}

/** Is this person on vacation mode right now? */
export function isAway(person, now = new Date()) {
  return Boolean(person?.awayUntil) && new Date(person.awayUntil) > now;
}

/**
 * Starting at position `start`, find the first person in the rotation who is available
 * (not away). Wraps around the end of the list.
 * If nobody is available (everyone is away), returns `start` so the chore still has an owner.
 *
 * pickTurn(['asha', 'ravi', 'meera'], 1, id => id !== 'ravi')  -> 2 (skips Ravi)
 */
export function pickTurn(rotationIds, start, isAvailable) {
  const n = rotationIds.length;
  if (n === 0) return 0;
  for (let step = 0; step < n; step++) {
    const i = (start + step) % n;
    if (isAvailable(rotationIds[i])) return i;
  }
  return start % n;
}

/**
 * Take someone out of a rotation (they left the flat) while keeping the turn order fair.
 * - Someone before the current person leaves: the index shifts down so the same person keeps the turn.
 * - The current person leaves: the turn passes to whoever was next after them.
 */
export function removeFromRotation(rotationIds, currentIndex, userId) {
  const removeAt = rotationIds.findIndex((id) => String(id) === String(userId));
  if (removeAt === -1) return { rotation: rotationIds, currentIndex };

  const rotation = rotationIds.filter((_, i) => i !== removeAt);
  if (rotation.length === 0) return { rotation, currentIndex: 0 };

  // If the removed person was before the current one, everyone after them moves up one place.
  // If it was the current person, the same index now points at the next person.
  const shifted = removeAt < currentIndex ? currentIndex - 1 : currentIndex;
  return { rotation, currentIndex: shifted % rotation.length };
}
