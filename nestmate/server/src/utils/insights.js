// Spending insights: the MongoDB aggregation pipeline plus pure helpers that shape its output.
import { CATEGORY_IDS } from './categories.js';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isMonth(value) {
  return MONTH_PATTERN.test(value);
}

/** "YYYY-MM" for a date in a time zone, e.g. monthIn(new Date(), 'Asia/Kolkata') -> "2026-12" */
export function monthIn(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}`;
}

export function isTimeZone(value) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return typeof value === 'string' && value.length > 0;
  } catch {
    return false;
  }
}

/** The `count` months ending at `last`, oldest first: lastMonths('2026-02', 3) -> ['2025-12', '2026-01', '2026-02'] */
export function lastMonths(last, count) {
  const [year, month] = last.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1 - (count - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

/**
 * The aggregation pipeline. It runs inside MongoDB, so only the totals travel to the server.
 * Settlements (repayments) are excluded: they move money between flatmates, they aren't spending.
 */
export function insightsPipeline(householdId, months, timeZone) {
  const [firstYear, firstMonth] = months[0].split('-').map(Number);
  // A day of slack either side of the range covers any time zone; the exact month match comes next
  const roughStart = new Date(Date.UTC(firstYear, firstMonth - 1, 1) - 24 * 60 * 60 * 1000);
  const selected = months[months.length - 1];

  return [
    { $match: { household: householdId, isSettlement: { $ne: true }, date: { $gte: roughStart } } },
    {
      $addFields: {
        // Which month the expense belongs to, in the viewer's time zone
        month: { $dateToString: { format: '%Y-%m', date: '$date', timezone: timeZone } },
        category: { $ifNull: ['$category', 'other'] },
      },
    },
    { $match: { month: { $in: months } } },
    {
      $facet: {
        // Total per month per category, for the 6-month chart
        monthly: [{ $group: { _id: { month: '$month', category: '$category' }, total: { $sum: '$amount' } } }],
        // Who paid how much in the selected month
        paid: [{ $match: { month: selected } }, { $group: { _id: '$paidBy', total: { $sum: '$amount' } } }],
        // Each person's share of what was spent in the selected month
        shares: [
          { $match: { month: selected } },
          { $project: { splitAmong: 1, share: { $divide: ['$amount', { $size: '$splitAmong' }] } } },
          { $unwind: '$splitAmong' },
          { $group: { _id: '$splitAmong', total: { $sum: '$share' } } },
        ],
        biggest: [
          { $match: { month: selected } },
          { $sort: { amount: -1 } },
          { $limit: 5 },
          { $project: { description: 1, amount: 1, category: 1, date: 1, paidBy: 1 } },
        ],
        count: [{ $match: { month: selected } }, { $count: 'n' }],
      },
    },
  ];
}

const round = (n) => Math.round(n * 100) / 100;

/** Turn the raw $facet output into what the Insights page needs. Pure, so it's unit tested. */
export function shapeInsights(facet, months, members) {
  const selected = months[months.length - 1];
  const previous = months.length > 1 ? months[months.length - 2] : null;

  const perMonth = Object.fromEntries(months.map((m) => [m, Object.fromEntries(CATEGORY_IDS.map((c) => [c, 0]))]));
  for (const row of facet.monthly ?? []) {
    const category = CATEGORY_IDS.includes(row._id.category) ? row._id.category : 'other';
    if (perMonth[row._id.month]) perMonth[row._id.month][category] += row.total;
  }

  const monthTotal = (m) => (m ? Object.values(perMonth[m]).reduce((a, b) => a + b, 0) : 0);
  const byId = (rows) => Object.fromEntries((rows ?? []).map((r) => [String(r._id), r.total]));
  const paid = byId(facet.paid);
  const shares = byId(facet.shares);
  const names = Object.fromEntries(members.map((m) => [String(m._id), m.name]));

  return {
    months: months.map((m) => ({
      month: m,
      total: round(monthTotal(m)),
      byCategory: Object.fromEntries(CATEGORY_IDS.map((c) => [c, round(perMonth[m][c])])),
    })),
    selected: {
      month: selected,
      total: round(monthTotal(selected)),
      previousMonth: previous,
      previousTotal: round(monthTotal(previous)),
      expenseCount: facet.count?.[0]?.n ?? 0,
      categories: CATEGORY_IDS.map((c) => ({
        category: c,
        total: round(perMonth[selected][c]),
        previous: previous ? round(perMonth[previous][c]) : 0,
      }))
        .filter((c) => c.total > 0 || c.previous > 0)
        .sort((a, b) => b.total - a.total),
      people: members.map((m) => {
        const id = String(m._id);
        return { user: { _id: m._id, name: m.name }, paid: round(paid[id] ?? 0), share: round(shares[id] ?? 0) };
      }),
      biggest: (facet.biggest ?? []).map((e) => ({
        _id: e._id,
        description: e.description,
        amount: e.amount,
        category: e.category ?? 'other',
        date: e.date,
        paidBy: { _id: e.paidBy, name: names[String(e.paidBy)] ?? 'A former flatmate' },
      })),
    },
  };
}
