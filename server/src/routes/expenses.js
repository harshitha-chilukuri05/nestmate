import { Router } from 'express';
import Expense from '../models/Expense.js';
import { requireAuth, requireHousehold } from '../middleware/auth.js';
import { computeBalances, settleUp } from '../utils/balances.js';
import { isMember, memberIds } from '../utils/members.js';
import { deleteReceipt, receiptUpload, saveReceipt } from '../utils/storage.js';
import { firstName, formatRupees, notify } from '../realtime.js';
import { guessCategory, isCategory } from '../utils/categories.js';
import { insightsPipeline, isMonth, isTimeZone, lastMonths, monthIn, shapeInsights } from '../utils/insights.js';

const router = Router();
router.use(requireAuth, requireHousehold);

const toRupees = (value) => Math.round(Number(value) * 100) / 100;

const POPULATE = [
  { path: 'paidBy', select: 'name' },
  { path: 'splitAmong', select: 'name' },
];

function findExpense(req) {
  return Expense.findOne({ _id: req.params.id, household: req.household._id });
}

// The person who paid or the person who added an expense can manage its bill photo
function canManage(expense, user) {
  return expense.createdBy.equals(user._id) || expense.paidBy.equals(user._id);
}

// Older expenses were saved before categories existed: give them a best guess, once
async function backfillCategories(householdId) {
  const missing = await Expense.find({ household: householdId, isSettlement: { $ne: true }, category: { $exists: false } })
    .select('description')
    .limit(500);
  if (missing.length === 0) return;
  await Expense.bulkWrite(
    missing.map((e) => ({ updateOne: { filter: { _id: e._id }, update: { $set: { category: guessCategory(e.description) } } } }))
  );
}

// GET /api/expenses  -> latest 50 expenses
router.get('/', async (req, res) => {
  await backfillCategories(req.household._id);
  const expenses = await Expense.find({ household: req.household._id }).sort({ date: -1 }).limit(50).populate(POPULATE);
  res.json(expenses);
});

// GET /api/expenses/balances  -> who owes what, and the fewest payments to settle up
router.get('/balances', async (req, res) => {
  const expenses = await Expense.find({ household: req.household._id }).select('amount paidBy splitAmong');
  const ids = memberIds(req.household);

  const balances = computeBalances(
    expenses.map((e) => ({
      amount: e.amount,
      paidBy: e.paidBy.toString(),
      splitAmong: e.splitAmong.map(String),
    })),
    ids
  );

  // upiId is included so the person who owes money can pay with one tap
  const byId = Object.fromEntries(
    req.household.members.map((m) => [m._id.toString(), { _id: m._id, name: m.name, upiId: m.upiId || '' }])
  );

  res.json({
    balances: ids.map((id) => ({ user: byId[id], amount: balances[id] / 100 })),
    settlements: settleUp(balances)
      .filter((p) => byId[p.from] && byId[p.to])
      .map((p) => ({ from: byId[p.from], to: byId[p.to], amount: p.amount / 100 })),
  });
});

// GET /api/expenses/insights?month=2026-12&months=6&tz=Asia/Kolkata
// Spending by month and category, who paid vs who used, and the biggest expenses.
router.get('/insights', async (req, res) => {
  let timeZone = isTimeZone(req.query.tz) ? req.query.tz : 'Asia/Kolkata';
  if (['UTC', 'Etc/UTC', 'GMT', 'Etc/GMT'].includes(timeZone)) timeZone = '+00:00'; // offset form works everywhere
  const month = isMonth(req.query.month) ? req.query.month : monthIn(new Date(), timeZone === '+00:00' ? 'UTC' : timeZone);
  const count = Math.min(12, Math.max(2, Number(req.query.months) || 6));
  const months = lastMonths(month, count);

  await backfillCategories(req.household._id);
  const [facet] = await Expense.aggregate(insightsPipeline(req.household._id, months, timeZone));
  res.json(shapeInsights(facet ?? {}, months, req.household.members));
});

// POST /api/expenses  { description, amount, paidBy?, splitAmong?, category? }
router.post('/', async (req, res) => {
  const { description, amount, paidBy, splitAmong, category } = req.body;
  const value = toRupees(amount);

  if (!description?.trim()) {
    return res.status(400).json({ message: 'Add a description' });
  }
  if (!(value > 0)) {
    return res.status(400).json({ message: 'Amount must be more than 0' });
  }

  const payer = paidBy || req.user._id.toString();
  if (!isMember(req.household, payer)) {
    return res.status(400).json({ message: 'The payer must be a member of the household' });
  }

  // Default: split among everyone in the house
  const participants =
    Array.isArray(splitAmong) && splitAmong.length > 0 ? [...new Set(splitAmong.map(String))] : memberIds(req.household);
  if (!participants.every((id) => isMember(req.household, id))) {
    return res.status(400).json({ message: 'Everyone in the split must be a member of the household' });
  }

  const expense = await Expense.create({
    household: req.household._id,
    description,
    amount: value,
    paidBy: payer,
    splitAmong: participants,
    category: isCategory(category) ? category : guessCategory(description),
    createdBy: req.user._id,
  });

  await expense.populate(POPULATE);
  notify(req, ['expenses'], `${firstName(req.user)} added ${expense.description} (${formatRupees(expense.amount)})`);
  res.status(201).json(expense);
});

// POST /api/expenses/settle  { to, amount }  -> record that I paid a flatmate back
router.post('/settle', async (req, res) => {
  const { to, amount } = req.body;
  const value = toRupees(amount);

  if (!isMember(req.household, to) || String(to) === req.user._id.toString()) {
    return res.status(400).json({ message: 'Choose a flatmate to pay' });
  }
  if (!(value > 0)) {
    return res.status(400).json({ message: 'Amount must be more than 0' });
  }

  const expense = await Expense.create({
    household: req.household._id,
    description: 'Settlement',
    amount: value,
    paidBy: req.user._id,
    splitAmong: [to],
    isSettlement: true,
    createdBy: req.user._id,
  });

  const receiver = req.household.members.find((m) => m._id.toString() === String(to));
  notify(req, ['expenses'], `${firstName(req.user)} paid ${firstName(receiver)} ${formatRupees(value)}`);
  res.status(201).json(expense);
});

// PATCH /api/expenses/:id  { category }  -> recategorise (the person who paid or added it)
router.patch('/:id', async (req, res) => {
  const expense = await findExpense(req);
  if (!expense) return res.status(404).json({ message: 'Expense not found' });
  if (!canManage(expense, req.user)) {
    return res.status(403).json({ message: 'Only the person who paid or added this expense can change it' });
  }
  if (expense.isSettlement) return res.status(400).json({ message: 'Repayments do not have a category' });
  if (!isCategory(req.body.category)) return res.status(400).json({ message: 'Choose a valid category' });

  expense.category = req.body.category;
  await expense.save();
  await expense.populate(POPULATE);
  notify(req, ['expenses']);
  res.json(expense);
});

// POST /api/expenses/:id/receipt  (multipart form, field "receipt")  -> attach or replace the bill photo
router.post('/:id/receipt', receiptUpload, async (req, res) => {
  const expense = await findExpense(req);
  if (!expense) return res.status(404).json({ message: 'Expense not found' });
  if (!canManage(expense, req.user)) {
    return res.status(403).json({ message: 'Only the person who paid or added this expense can change its bill photo' });
  }
  if (!req.file) return res.status(400).json({ message: 'Choose a photo to upload' });

  const previous = expense.receipt ? { ...expense.receipt.toObject() } : null;
  expense.receipt = await saveReceipt(req.file, { householdId: req.household._id, userId: req.user._id });
  await expense.save();
  await deleteReceipt(previous); // clean up the old photo only after the new one is saved

  await expense.populate(POPULATE);
  notify(req, ['expenses'], `${firstName(req.user)} attached a bill photo to ${expense.description}`);
  res.json(expense);
});

// DELETE /api/expenses/:id/receipt  -> remove the bill photo
router.delete('/:id/receipt', async (req, res) => {
  const expense = await findExpense(req);
  if (!expense) return res.status(404).json({ message: 'Expense not found' });
  if (!canManage(expense, req.user)) {
    return res.status(403).json({ message: 'Only the person who paid or added this expense can change its bill photo' });
  }
  if (!expense.receipt) return res.status(404).json({ message: 'This expense has no bill photo' });

  const previous = { ...expense.receipt.toObject() };
  expense.receipt = undefined;
  await expense.save();
  await deleteReceipt(previous);

  await expense.populate(POPULATE);
  notify(req, ['expenses']);
  res.json(expense);
});

// DELETE /api/expenses/:id  -> only the person who added it can delete it
router.delete('/:id', async (req, res) => {
  const expense = await findExpense(req);
  if (!expense) return res.status(404).json({ message: 'Expense not found' });
  if (!expense.createdBy.equals(req.user._id)) {
    return res.status(403).json({ message: 'Only the person who added this can delete it' });
  }

  await expense.deleteOne();
  await deleteReceipt(expense.receipt);

  const what = expense.isSettlement ? 'a repayment' : expense.description;
  notify(req, ['expenses'], `${firstName(req.user)} deleted ${what} (${formatRupees(expense.amount)})`);
  res.json({ message: 'Expense deleted' });
});

export default router;
