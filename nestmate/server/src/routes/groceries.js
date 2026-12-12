import { Router } from 'express';
import GroceryItem from '../models/GroceryItem.js';
import Expense from '../models/Expense.js';
import { requireAuth, requireHousehold } from '../middleware/auth.js';
import { memberIds } from '../utils/members.js';
import { firstName, formatRupees, notify } from '../realtime.js';

const router = Router();
router.use(requireAuth, requireHousehold);

// GET /api/groceries  -> items still to buy, plus items bought in the last 7 days
router.get('/', async (req, res) => {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const items = await GroceryItem.find({
    household: req.household._id,
    $or: [{ bought: false }, { boughtAt: { $gte: weekAgo } }],
  })
    .sort({ createdAt: -1 })
    .populate('addedBy', 'name')
    .populate('boughtBy', 'name');

  res.json(items);
});

// POST /api/groceries  { name, quantity }
router.post('/', async (req, res) => {
  const item = await GroceryItem.create({
    household: req.household._id,
    name: req.body.name,
    quantity: req.body.quantity,
    addedBy: req.user._id,
  });
  await item.populate('addedBy', 'name');
  notify(req, ['groceries'], `${firstName(req.user)} added ${item.name} to the shopping list`);
  res.status(201).json(item);
});

// POST /api/groceries/buy  { itemIds: [...], price }
// Marks items as bought. If a price is given, it becomes a shared expense split across the house.
router.post('/buy', async (req, res) => {
  const { itemIds, price } = req.body;
  if (!Array.isArray(itemIds) || itemIds.length === 0) {
    return res.status(400).json({ message: 'Select at least one item' });
  }

  const total = Number(price) || 0;
  if (total < 0) {
    return res.status(400).json({ message: 'Price cannot be negative' });
  }

  const items = await GroceryItem.find({ _id: { $in: itemIds }, household: req.household._id, bought: false });
  if (items.length === 0) {
    return res.status(404).json({ message: 'Those items were not found or are already bought' });
  }

  let expense = null;
  if (total > 0) {
    const names = items.map((i) => i.name).join(', ');
    expense = await Expense.create({
      household: req.household._id,
      description: `Groceries: ${names}`.slice(0, 100),
      category: 'groceries',
      amount: Math.round(total * 100) / 100,
      paidBy: req.user._id,
      splitAmong: memberIds(req.household),
      createdBy: req.user._id,
    });
  }

  await GroceryItem.updateMany(
    { _id: { $in: items.map((i) => i._id) } },
    { bought: true, boughtBy: req.user._id, boughtAt: new Date(), expense: expense?._id }
  );

  const what = items.length === 1 ? items[0].name : `${items.length} items`;
  const cost = expense ? ` for ${formatRupees(expense.amount)}, split with the flat` : '';
  notify(req, expense ? ['groceries', 'expenses'] : ['groceries'], `${firstName(req.user)} bought ${what}${cost}`);

  res.json({ updated: items.length, expense });
});

// DELETE /api/groceries/:id
router.delete('/:id', async (req, res) => {
  const item = await GroceryItem.findOneAndDelete({ _id: req.params.id, household: req.household._id });
  if (!item) return res.status(404).json({ message: 'Item not found' });
  notify(req, ['groceries']); // quiet refresh, no popup
  res.json({ message: 'Item removed' });
});

export default router;
