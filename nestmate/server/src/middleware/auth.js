import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Household from '../models/Household.js';

// Checks the "Authorization: Bearer <token>" header and loads the logged-in user.
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ message: 'Please log in' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(payload.id);
  } catch {
    return res.status(401).json({ message: 'Session expired, please log in again' });
  }

  if (!req.user) {
    return res.status(401).json({ message: 'User no longer exists' });
  }
  next();
}

// Use after requireAuth. Loads the user's household (with member names) into req.household.
export async function requireHousehold(req, res, next) {
  if (!req.user.household) {
    return res.status(403).json({ message: 'Create or join a household first' });
  }

  req.household = await Household.findById(req.user.household).populate('members', 'name email upiId awayUntil');
  if (!req.household) {
    return res.status(403).json({ message: 'Household not found' });
  }
  next();
}
