import { Router } from 'express';
import crypto from 'node:crypto';
import Household from '../models/Household.js';
import Chore from '../models/Chore.js';
import GroceryItem from '../models/GroceryItem.js';
import Expense from '../models/Expense.js';
import Note from '../models/Note.js';
import { requireAuth, requireHousehold } from '../middleware/auth.js';
import { firstName, formatRupees, notify, notifyHousehold } from '../realtime.js';
import { computeBalances } from '../utils/balances.js';
import { pickTurn, removeFromRotation } from '../utils/choreRotation.js';
import { availability, memberIds } from '../utils/members.js';
import { deleteReceipt } from '../utils/storage.js';

const router = Router();
router.use(requireAuth);

// No 0/O or 1/I so codes are easy to read out loud
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

async function generateInviteCode() {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = Array.from({ length: 6 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
    if (!(await Household.exists({ inviteCode: code }))) return code;
  }
  throw new Error('Could not generate a unique invite code');
}

// GET /api/household  -> the logged-in user's household
router.get('/', requireHousehold, (req, res) => {
  res.json({ household: req.household });
});

// POST /api/household  { name }  -> create a new household
router.post('/', async (req, res) => {
  if (req.user.household) {
    return res.status(400).json({ message: 'You are already in a household' });
  }

  const household = await Household.create({
    name: req.body.name,
    inviteCode: await generateInviteCode(),
    members: [req.user._id],
  });

  req.user.household = household._id;
  await req.user.save();

  res.status(201).json({ household });
});

// POST /api/household/join  { inviteCode }
router.post('/join', async (req, res) => {
  if (req.user.household) {
    return res.status(400).json({ message: 'You are already in a household' });
  }

  const code = String(req.body.inviteCode || '').trim().toUpperCase();
  const household = await Household.findOne({ inviteCode: code });
  if (!household) {
    return res.status(404).json({ message: 'No household found with that code' });
  }

  household.members.push(req.user._id);
  await household.save();

  // The new flatmate joins the end of every existing chore rotation
  await Chore.updateMany({ household: household._id }, { $push: { rotation: req.user._id } });

  req.user.household = household._id;
  await req.user.save();

  notifyHousehold(household._id, {
    topics: ['household', 'chores'],
    by: req.user._id,
    message: `${firstName(req.user)} joined the flat`,
  });
  res.json({ household });
});

const MAX_AWAY_DAYS = 90;

// PUT /api/household/away  { until }  -> vacation mode: chore rotations skip you until this moment
router.put('/away', requireHousehold, async (req, res) => {
  const until = new Date(req.body.until);
  const now = new Date();

  if (Number.isNaN(until.getTime()) || until <= now) {
    return res.status(400).json({ message: 'Pick a date in the future' });
  }
  if (until - now > MAX_AWAY_DAYS * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ message: `Vacation mode can be set for up to ${MAX_AWAY_DAYS} days` });
  }

  req.user.awayUntil = until;
  await req.user.save();

  // Update our in-memory copy too, so the availability check below already sees you as away
  const me = req.household.members.find((m) => m._id.equals(req.user._id));
  me.awayUntil = until;
  const isAvailable = availability(req.household, now);

  // Any chore that's your turn right now passes to the next available flatmate
  let handedOver = 0;
  const chores = await Chore.find({ household: req.household._id });
  for (const chore of chores) {
    if (chore.rotation[chore.currentIndex]?.equals(req.user._id)) {
      const next = pickTurn(chore.rotation, chore.currentIndex, isAvailable);
      if (next !== chore.currentIndex) {
        chore.currentIndex = next;
        await chore.save();
        handedOver++;
      }
    }
  }

  notify(req, ['household', 'chores'], `${firstName(req.user)} is away for a while. Chores will skip them until they're back.`);
  res.json({ user: req.user.toPublic(), handedOver });
});

// DELETE /api/household/away  -> back home, rejoin the rotations
router.delete('/away', requireHousehold, async (req, res) => {
  req.user.awayUntil = null;
  await req.user.save();

  notify(req, ['household', 'chores'], `${firstName(req.user)} is back. They're in the chore rotation again.`);
  res.json({ user: req.user.toPublic() });
});

// POST /api/household/leave  -> leave the flat (only once your balance is zero)
router.post('/leave', requireHousehold, async (req, res) => {
  const householdId = req.household._id;
  const myId = req.user._id.toString();

  // 1. Money must be settled first, otherwise flatmates would be left with debts nobody can pay
  const expenses = await Expense.find({ household: householdId }).select('amount paidBy splitAmong');
  const balances = computeBalances(
    expenses.map((e) => ({ amount: e.amount, paidBy: e.paidBy.toString(), splitAmong: e.splitAmong.map(String) })),
    memberIds(req.household)
  );
  const myBalance = balances[myId] ?? 0; // in paise
  if (myBalance !== 0) {
    const amount = formatRupees(Math.abs(myBalance) / 100);
    return res.status(400).json({
      message:
        myBalance < 0
          ? `You still owe ${amount}. Settle up before leaving.`
          : `Your flatmates still owe you ${amount}. Settle up before leaving.`,
    });
  }

  const remaining = req.household.members.filter((m) => m._id.toString() !== myId);

  if (remaining.length === 0) {
    // 2a. Last person out: delete the flat and everything in it, including bill photos
    const withPhotos = await Expense.find({ household: householdId, receipt: { $exists: true } }).select('receipt');
    await Promise.all([
      Chore.deleteMany({ household: householdId }),
      GroceryItem.deleteMany({ household: householdId }),
      Expense.deleteMany({ household: householdId }),
      Note.deleteMany({ household: householdId }),
      Household.deleteOne({ _id: householdId }),
    ]);
    await Promise.all(withPhotos.map((e) => deleteReceipt(e.receipt)));
  } else {
    // 2b. Take them out of the member list and every chore rotation, passing their turns on fairly
    await Household.updateOne({ _id: householdId }, { $pull: { members: req.user._id } });

    const isAvailable = availability({ members: remaining });
    const chores = await Chore.find({ household: householdId });
    for (const chore of chores) {
      const { rotation, currentIndex } = removeFromRotation(chore.rotation, chore.currentIndex, req.user._id);
      chore.rotation = rotation;
      chore.currentIndex = pickTurn(rotation, currentIndex, isAvailable);
      await chore.save();
    }

    notifyHousehold(householdId, {
      topics: ['household', 'chores', 'expenses'],
      by: req.user._id,
      message: `${firstName(req.user)} left the flat`,
    });
  }

  req.user.household = null;
  req.user.awayUntil = null;
  await req.user.save();

  res.json({ user: req.user.toPublic(), deletedHousehold: remaining.length === 0 });
});

export default router;
