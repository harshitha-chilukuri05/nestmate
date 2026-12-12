// Shrinks a photo in the browser before it's uploaded.
// Phone photos are often 3-10 MB; a bill only needs to be readable, so we resize to at most
// 1600 px on the long side and save as JPEG, stepping quality down until it's about 300 KB.
// That keeps uploads fast on mobile data and lets a free 512 MB database hold well over a thousand bills.

const TARGET_BYTES = 300 * 1024;
export const MAX_ORIGINAL_MB = 25;
const KEEP_AS_IS = ['image/jpeg', 'image/png', 'image/webp'];

// Tried in order until the result is small enough: [longest side in px, JPEG quality]
const STEPS = [
  [1600, 0.82],
  [1600, 0.7],
  [1280, 0.7],
  [1024, 0.65],
  [800, 0.6],
];

export class PhotoError extends Error {}

export function formatBytes(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Returns a File ready to upload, or throws a PhotoError with a message to show. */
export async function compressPhoto(file) {
  if (!file.type.startsWith('image/')) {
    throw new PhotoError('Choose a photo, like a JPG or PNG.');
  }
  if (file.size > MAX_ORIGINAL_MB * 1024 * 1024) {
    throw new PhotoError(`Photo is too large. The limit is ${MAX_ORIGINAL_MB} MB.`);
  }

  let bitmap;
  try {
    // from-image applies the phone's rotation info, so portrait photos aren't saved sideways
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PhotoError("This photo format can't be opened in your browser. Try a JPG, PNG or screenshot instead.");
  }

  try {
    const longest = Math.max(bitmap.width, bitmap.height);

    // Already small and in a format the server accepts: upload it untouched
    if (file.size <= TARGET_BYTES && longest <= STEPS[0][0] && KEEP_AS_IS.includes(file.type)) {
      return file;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    let blob = null;

    for (const [edge, quality] of STEPS) {
      const scale = Math.min(1, edge / longest);
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      ctx.fillStyle = '#ffffff'; // transparent PNGs get a white background instead of black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob) throw new PhotoError("Couldn't process this photo. Try another one.");
      if (blob.size <= TARGET_BYTES) break;
    }

    const name = `${file.name.replace(/\.[^.]+$/, '') || 'bill'}.jpg`;
    return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() });
  } finally {
    bitmap.close?.();
  }
}
