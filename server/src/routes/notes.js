import { Router } from 'express';
import Note from '../models/Note.js';
import { requireAuth, requireHousehold } from '../middleware/auth.js';
import { firstName, notify } from '../realtime.js';

const router = Router();
router.use(requireAuth, requireHousehold);

const EDITABLE = ['title', 'body', 'color', 'pinned'];

function pickEditable(body) {
  const changes = {};
  for (const key of EDITABLE) if (body[key] !== undefined) changes[key] = body[key];
  if (changes.pinned !== undefined) changes.pinned = Boolean(changes.pinned);
  return changes;
}

const label = (note) => (note.title ? `"${note.title}"` : 'a note');

const populated = (query) => query.populate('createdBy', 'name').populate('updatedBy', 'name');

// GET /api/notes  -> pinned notes first, then most recently edited
router.get('/', async (req, res) => {
  const notes = await populated(Note.find({ household: req.household._id }).sort({ pinned: -1, updatedAt: -1 }));
  res.json(notes);
});

// POST /api/notes  { title, body, color, pinned }
router.post('/', async (req, res) => {
  const changes = pickEditable(req.body);
  if (!changes.title?.trim() && !changes.body?.trim()) {
    return res.status(400).json({ message: 'Write a title or some text for the note' });
  }

  const note = await Note.create({
    ...changes,
    household: req.household._id,
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });
  await note.populate([{ path: 'createdBy', select: 'name' }, { path: 'updatedBy', select: 'name' }]);

  notify(req, ['notes'], `${firstName(req.user)} added ${label(note)} to the notes board`);
  res.status(201).json(note);
});

// PATCH /api/notes/:id  -> any flatmate can edit, it's a shared board
router.patch('/:id', async (req, res) => {
  const note = await Note.findOne({ _id: req.params.id, household: req.household._id });
  if (!note) return res.status(404).json({ message: 'Note not found' });

  const changes = pickEditable(req.body);
  Object.assign(note, changes, { updatedBy: req.user._id });
  if (!note.title.trim() && !note.body.trim()) {
    return res.status(400).json({ message: 'A note needs a title or some text' });
  }
  await note.save();
  await note.populate([{ path: 'createdBy', select: 'name' }, { path: 'updatedBy', select: 'name' }]);

  // Pinning alone is a quiet change; edits to the text get a popup
  const onlyPinChanged = Object.keys(changes).every((k) => k === 'pinned');
  notify(req, ['notes'], onlyPinChanged ? null : `${firstName(req.user)} updated ${label(note)}`);
  res.json(note);
});

// DELETE /api/notes/:id
router.delete('/:id', async (req, res) => {
  const note = await Note.findOneAndDelete({ _id: req.params.id, household: req.household._id });
  if (!note) return res.status(404).json({ message: 'Note not found' });

  notify(req, ['notes'], `${firstName(req.user)} removed ${label(note)}`);
  res.json({ message: 'Note deleted' });
});

export default router;
