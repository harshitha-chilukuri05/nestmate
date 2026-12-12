import { Router } from 'express';
import Chore from '../models/Chore.js';
import { requireAuth, requireHousehold } from '../middleware/auth.js';
import { nextDueDate, pickTurn, startOfDay } from '../utils/choreRotation.js';
import { availability } from '../utils/members.js';
import { firstName, notify } from '../realtime.js';

const router = Router();
router.use(requireAuth, requireHousehold);

// Shape a chore for the client: add whose turn it is, who's next (skipping anyone away) and trim history
function toResponse(chore, isAvailable) {
  const obj = chore.toObject();
  obj.assignedTo = obj.rotation[obj.currentIndex] ?? null;

  const ids = obj.rotation.map((m) => m._id ?? m);
  const next = pickTurn(ids, obj.currentIndex + 1, isAvailable);
  obj.nextUp = obj.rotation.length > 1 && next !== obj.currentIndex ? obj.rotation[next] : null;

  obj.history = obj.history.slice(-5).reverse();
  return obj;
}

function findChore(req) {
  return Chore.findOne({ _id: req.params.id, household: req.household._id });
}

// GET /api/chores
router.get('/', async (req, res) => {
  const chores = await Chore.find({ household: req.household._id })
    .sort({ dueDate: 1 })
    .populate('rotation', 'name')
    .populate('history.doneBy', 'name');
  const isAvailable = availability(req.household);
  res.json(chores.map((chore) => toResponse(chore, isAvailable)));
});

// GET /api/chores/leaderboard  -> chore points per member over the last 30 days
router.get('/leaderboard', async (req, res) => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const chores = await Chore.find({ household: req.household._id }).select('history');

  const points = new Map(req.household.members.map((m) => [m._id.toString(), 0]));
  for (const chore of chores) {
    for (const entry of chore.history) {
      const id = entry.doneBy.toString();
      if (entry.doneAt >= since && points.has(id)) {
        points.set(id, points.get(id) + entry.points);
      }
    }
  }

  const board = req.household.members
    .map((m) => ({ user: { _id: m._id, name: m.name }, points: points.get(m._id.toString()) }))
    .sort((a, b) => b.points - a.points);

  res.json(board);
});

// POST /api/chores  { title, frequency, points }
router.post('/', async (req, res) => {
  const { title, frequency, points } = req.body;
  const isAvailable = availability(req.household);

  // Everyone in the house takes turns, starting with whoever created the chore
  const rotation = [req.user._id, ...req.household.members.filter((m) => !m._id.equals(req.user._id)).map((m) => m._id)];

  const chore = await Chore.create({
    household: req.household._id,
    title,
    frequency,
    points,
    rotation,
    currentIndex: pickTurn(rotation, 0, isAvailable), // skips the creator if they're away
    dueDate: startOfDay(new Date()),
  });

  await chore.populate('rotation', 'name');
  notify(req, ['chores'], `${firstName(req.user)} added the chore "${chore.title}"`);
  res.status(201).json(toResponse(chore, isAvailable));
});

// POST /api/chores/:id/done  -> mark done, give points, pass to the next person
router.post('/:id/done', async (req, res) => {
  const chore = await findChore(req);
  if (!chore) return res.status(404).json({ message: 'Chore not found' });

  // Anyone can do the chore (e.g. covering for a flatmate); the points go to whoever did it
  chore.history.push({ doneBy: req.user._id, points: chore.points });
  // Pass to the next person, skipping anyone on vacation mode
  const isAvailable = availability(req.household);
  chore.currentIndex = pickTurn(chore.rotation, chore.currentIndex + 1, isAvailable);
  chore.dueDate = nextDueDate(chore.dueDate, chore.frequency);
  await chore.save();

  await chore.populate([{ path: 'rotation', select: 'name' }, { path: 'history.doneBy', select: 'name' }]);
  const response = toResponse(chore, isAvailable);
  const next = response.assignedTo ? ` It's ${firstName(response.assignedTo)}'s turn next.` : '';
  notify(req, ['chores'], `${firstName(req.user)} finished "${chore.title}".${next}`);
  res.json(response);
});

// DELETE /api/chores/:id
router.delete('/:id', async (req, res) => {
  const chore = await findChore(req);
  if (!chore) return res.status(404).json({ message: 'Chore not found' });

  await chore.deleteOne();
  notify(req, ['chores'], `${firstName(req.user)} deleted the chore "${chore.title}"`);
  res.json({ message: 'Chore deleted' });
});

export default router;
