// Bill photo storage.
// In production, photos go to Cloudinary (free tier) because hosts like Render wipe their disk
// on every deploy. On your own computer, if Cloudinary isn't set up, photos are saved
// in server/uploads so everything still works without an account.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';

export const UPLOAD_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../uploads');

const MAX_SIZE_MB = 5;
const ALLOWED_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export function usingCloudinary() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
  );
}

let configured = false;
function cloud() {
  if (!configured) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
    configured = true;
  }
  return cloudinary;
}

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
    if (ALLOWED_TYPES[file.mimetype]) cb(null, true);
    else cb(new UploadError('Upload a photo in JPG, PNG or WEBP format'));
  },
}).single('receipt');

export const UPLOAD_LIMIT_MESSAGE = `Photo is too large. The limit is ${MAX_SIZE_MB} MB.`;

/** Save an uploaded photo and return what we store on the expense. */
export async function saveReceipt(file) {
  if (usingCloudinary()) {
    const result = await new Promise((resolve, reject) => {
      cloud()
        .uploader.upload_stream({ folder: 'nestmate/receipts', resource_type: 'image' }, (err, res) =>
          err ? reject(err) : resolve(res)
        )
        .end(file.buffer);
    });
    return { url: result.secure_url, publicId: result.public_id, storage: 'cloudinary' };
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  // Random file name so photos can't be guessed or overwrite each other
  const fileName = `${crypto.randomUUID()}.${ALLOWED_TYPES[file.mimetype]}`;
  await fs.writeFile(path.join(UPLOAD_DIR, fileName), file.buffer);
  return { url: `/uploads/${fileName}`, publicId: fileName, storage: 'local' };
}

/** Remove a stored photo. Failures are logged, not thrown: the expense change still goes ahead. */
export async function deleteReceipt(receipt) {
  if (!receipt?.publicId) return;
  try {
    if (receipt.storage === 'cloudinary') {
      await cloud().uploader.destroy(receipt.publicId);
    } else {
      // basename() stops a stored name like "../x" from reaching outside the uploads folder
      await fs.unlink(path.join(UPLOAD_DIR, path.basename(receipt.publicId)));
    }
  } catch (err) {
    console.warn('Could not delete bill photo:', err.message);
  }
}
