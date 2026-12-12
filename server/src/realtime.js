// Real-time updates with Socket.io.
// Every flatmate's browser joins a "room" for their household. When anything changes
// (a chore is done, an expense is added...), the server sends an "update" event to that room
// and each browser re-fetches the parts of the page that changed.
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import User from './models/User.js';

let io = null;

const roomFor = (householdId) => `household:${householdId}`;

export function initRealtime(httpServer, allowedOrigins) {
  io = new Server(httpServer, { cors: { origin: allowedOrigins } });

  // Only logged-in users who belong to a household can connect.
  // The browser sends its JWT in the connection handshake.
  io.use(async (socket, next) => {
    try {
      const { id } = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
      const user = await User.findById(id).select('household');
      if (!user?.household) return next(new Error('Join a household first'));

      socket.data.userId = id;
      socket.data.householdId = user.household.toString();
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(roomFor(socket.data.householdId));
  });

  return io;
}

/**
 * Tell everyone in a household that something changed.
 * topics:  which parts of the app changed, e.g. ['groceries', 'expenses']
 * by:      who made the change (their own screen won't show a popup for it)
 * message: optional popup text for flatmates, e.g. "Ravi bought 3 items"
 */
export function notifyHousehold(householdId, { topics, by = null, message = null }) {
  if (!io) return;
  io.to(roomFor(householdId.toString())).emit('update', {
    topics,
    by: by ? by.toString() : null,
    message,
  });
}

// Shortcut for use inside routes that ran requireHousehold
export function notify(req, topics, message = null) {
  notifyHousehold(req.household._id, { topics, by: req.user._id, message });
}

// Short display name for popups: "Ravi Kumar" -> "Ravi"
export const firstName = (user) => user.name.split(' ')[0];

export const formatRupees = (amount) =>
  `₹${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
