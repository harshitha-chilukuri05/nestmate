import { Router } from 'express';
import ReceiptImage from '../models/ReceiptImage.js';

const router = Router();

const TOKEN = /^[a-f0-9]{32}$/;

// GET /api/receipts/:token  -> the photo itself, for <img src="...">
// No login check: an <img> tag can't send the login token. Instead the address contains a long
// random token that can't be guessed, so only people shown the expense ever get the link.
router.get('/:token', async (req, res) => {
  const { token } = req.params;
  if (!TOKEN.test(token)) return res.status(404).json({ message: 'Photo not found' });

  const image = await ReceiptImage.findOne({ token }).select('data contentType');
  if (!image) return res.status(404).json({ message: 'Photo not found' });

  res.set({
    'Content-Type': image.contentType,
    // A photo never changes (a replacement gets a new token), so browsers can keep it for good
    'Cache-Control': 'private, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'cross-origin', // shown on the Vercel site, served from Render
  });
  res.send(image.data);
});

export default router;
