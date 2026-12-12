import { isAway } from './choreRotation.js';

// Member ids of a household (populated or not) as strings
export function memberIds(household) {
  return household.members.map((m) => (m._id ?? m).toString());
}

export function isMember(household, userId) {
  return memberIds(household).includes(String(userId));
}

/**
 * Returns a function that says whether a person can take a chore turn right now:
 * they must still be in the household and not on vacation mode.
 * Needs household.members populated with awayUntil.
 */
export function availability(household, now = new Date()) {
  const available = new Set(household.members.filter((m) => !isAway(m, now)).map((m) => m._id.toString()));
  return (id) => available.has(String(id?._id ?? id));
}
