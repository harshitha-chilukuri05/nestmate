import multer from 'multer';
import { UPLOAD_LIMIT_MESSAGE } from '../utils/storage.js';

// Central error handler. Express 5 forwards errors thrown in async routes here automatically.
export function errorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? UPLOAD_LIMIT_MESSAGE : 'Upload one photo at a time';
    return res.status(400).json({ message });
  }
  if (err.status && err.status < 500) {
    return res.status(err.status).json({ message: err.message });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid id' });
  }
  if (err.name === 'ValidationError') {
    const first = Object.values(err.errors)[0];
    return res.status(400).json({ message: first.message });
  }
  if (err.code === 11000) {
    return res.status(409).json({ message: 'That already exists' });
  }

  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server' });
}
