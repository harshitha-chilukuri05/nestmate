import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { notifyHousehold } from '../realtime.js';

const router = Router();

function signToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const { name, email, password } = req.body;

  if (!name?.trim() || !email?.trim() || !password) {
    return res.status(400).json({ message: 'Name, email and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters' });
  }

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    return res.status(409).json({ message: 'An account with this email already exists' });
  }

  const hash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, password: hash });

  res.status(201).json({ token: signToken(user._id), user: user.toPublic() });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  // Same message for "no such user" and "wrong password" so attackers can't tell which emails exist
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: 'Incorrect email or password' });
  }

  res.json({ token: signToken(user._id), user: user.toPublic() });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toPublic() });
});

// PATCH /api/auth/me  { name?, upiId? }  -> update your profile
router.patch('/me', requireAuth, async (req, res) => {
  const { name, upiId } = req.body;

  if (name !== undefined) {
    if (!String(name).trim()) return res.status(400).json({ message: 'Name cannot be empty' });
    req.user.name = String(name);
  }
  if (upiId !== undefined) {
    req.user.upiId = String(upiId).trim();
  }

  await req.user.save(); // the schema checks the UPI ID format

  // Flatmates' screens refresh so they see the new name / UPI ID
  if (req.user.household) {
    notifyHousehold(req.user.household, { topics: ['household'], by: req.user._id });
  }
  res.json({ user: req.user.toPublic() });
});

export default router;
