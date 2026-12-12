import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';
import { errorHandler } from './middleware/error.js';
import { initRealtime } from './realtime.js';
import { UPLOAD_DIR, usingCloudinary } from './utils/storage.js';
import authRoutes from './routes/auth.js';
import householdRoutes from './routes/household.js';
import choreRoutes from './routes/chores.js';
import groceryRoutes from './routes/groceries.js';
import expenseRoutes from './routes/expenses.js';
import noteRoutes from './routes/notes.js';

// Website address(es) allowed to use the API, comma-separated for more than one.
// A trailing "/" is removed: browsers send the address without it, and a mismatch blocks every request.
const CLIENT_ORIGINS = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((url) => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const app = express();

app.use(cors({ origin: CLIENT_ORIGINS }));
app.use(express.json());
// Express 5 leaves req.body undefined when a request has no JSON body
app.use((req, res, next) => {
  req.body ??= {};
  next();
});

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// Bill photos saved on this computer (only used when Cloudinary isn't configured)
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.use('/api/auth', authRoutes);
app.use('/api/household', householdRoutes);
app.use('/api/chores', choreRoutes);
app.use('/api/groceries', groceryRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/notes', noteRoutes);

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));
app.use(errorHandler);

// Socket.io needs the raw HTTP server, so we create it ourselves instead of app.listen()
const server = http.createServer(app);
initRealtime(server, CLIENT_ORIGINS);

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}`);
    console.log(`Real-time updates on, bill photos stored ${usingCloudinary() ? 'on Cloudinary' : 'in server/uploads'}`);
  });
});
