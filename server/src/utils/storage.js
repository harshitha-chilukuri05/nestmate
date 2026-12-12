// Bill photo storage, in MongoDB.
// The browser shrinks each photo to about 200-300 KB before uploading (client/src/utils/images.js),
// so a free 512 MB Atlas database holds well over a thousand bills, with no extra service to set up.
import crypto from 'node:crypto';
import multer from 'multer';
import ReceiptImage from '../models/ReceiptImage.js';

// Photos arrive already compressed; this limit only stops oversized uploads from other clients.
// It also stays far below MongoDB's 16 MB per-document limit.
const MAX_SIZE_MB = 2;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

class UploadError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

// Express middleware: reads one image from the "receipt" form field into memory
export const receiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(new UploadError('Upload a photo in JPG, PNG or WEBP format'));
  },
}).single('receipt');

export const UPLOAD_LIMIT_MESSAGE = `Photo is too large. The limit is ${MAX_SIZE_MB} MB.`;

export const newToken = () => crypto.randomBytes(16).toString('hex'); // 32 hex characters

/** Save an uploaded photo and return what we store on the expense. */
export async function saveReceipt(file, { householdId, userId }) {
  const image = await ReceiptImage.create({
    household: householdId,
    token: newToken(),
    data: file.buffer,
    contentType: file.mimetype,
    size: file.size ?? file.buffer.length,
    uploadedBy: userId,
  });
  return { url: `/api/receipts/${image.token}`, publicId: image.token, storage: 'mongo' };
}

/**
 * Remove a stored photo. Failures are logged, not thrown: the expense change still goes ahead.
 * Photos saved by older versions of the app (Cloudinary or the local uploads folder) are skipped.
 */
export async function deleteReceipt(receipt) {
  if (receipt?.storage !== 'mongo' || !receipt.publicId) return;
  try {
    await ReceiptImage.deleteOne({ token: receipt.publicId });
  } catch (err) {
    console.warn('Could not delete bill photo:', err.message);
  }
}

/** Remove every photo belonging to a household (used when the last flatmate leaves). */
export function deleteHouseholdReceipts(householdId) {
  return ReceiptImage.deleteMany({ household: householdId });
}
