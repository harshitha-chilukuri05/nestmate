// Money logic for Nestmate. Kept as pure functions (no database) so it is easy to unit test.
// All maths happens in paise (integers) to avoid floating point errors like 0.1 + 0.2 = 0.30000000000000004.

/**
 * Split a total (in paise) between n people as evenly as possible.
 * The leftover paise go one each to the first people, so the shares always add up exactly.
 * splitEvenly(1000, 3) -> [334, 333, 333]
 */
export function splitEvenly(totalPaise, n) {
  const base = Math.floor(totalPaise / n);
  const remainder = totalPaise - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < remainder ? 1 : 0));
}

/**
 * Work out each member's net balance in paise.
 * Positive = the household owes them money. Negative = they owe money.
 *
 * expenses: [{ amount (rupees), paidBy (id string), splitAmong: [id strings] }]
 * memberIds: [id strings] so everyone appears even with no expenses
 */
export function computeBalances(expenses, memberIds = []) {
  const balances = {};
  for (const id of memberIds) balances[id] = 0;

  for (const expense of expenses) {
    const total = Math.round(expense.amount * 100);
    const people = expense.splitAmong;
    if (!people.length || total <= 0) continue;

    // The payer gets credit for the full amount...
    balances[expense.paidBy] = (balances[expense.paidBy] || 0) + total;

    // ...and every participant is charged their share (the payer too, if included).
    const shares = splitEvenly(total, people.length);
    people.forEach((id, i) => {
      balances[id] = (balances[id] || 0) - shares[i];
    });
  }

  return balances;
}

/**
 * Turn balances into a short list of payments that settles everyone.
 * Greedy approach: the person who owes the most pays the person who is owed the most,
 * then repeat. This needs at most (number of people - 1) payments.
 *
 * Returns [{ from, to, amount }] with amount in paise.
 */
export function settleUp(balances) {
  const debtors = [];
  const creditors = [];

  for (const [id, amount] of Object.entries(balances)) {
    if (amount < 0) debtors.push({ id, amount: -amount });
    else if (amount > 0) creditors.push({ id, amount });
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const payments = [];
  let d = 0;
  let c = 0;

  while (d < debtors.length && c < creditors.length) {
    const pay = Math.min(debtors[d].amount, creditors[c].amount);
    payments.push({ from: debtors[d].id, to: creditors[c].id, amount: pay });

    debtors[d].amount -= pay;
    creditors[c].amount -= pay;
    if (debtors[d].amount === 0) d++;
    if (creditors[c].amount === 0) c++;
  }

  return payments;
}
