// Bill photo tests: real multipart uploads through multer and the real photo route,
// with the database replaced by an in-memory stand-in.
import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import ReceiptImage from '../src/models/ReceiptImage.js';
import { receiptUpload, saveReceipt, deleteReceipt, deleteHouseholdReceipts } from '../src/utils/storage.js';
import receiptRoutes from '../src/routes/receipts.js';
import { errorHandler } from '../src/middleware/error.js';

// In-memory "collection"
const images = new Map();

let server;
let base;

before(async () => {
  mock.method(ReceiptImage, 'create', async (doc) => {
    images.set(doc.token, { ...doc });
    return doc;
  });
  mock.method(ReceiptImage, 'findOne', ({ token }) => ({ select: async () => images.get(token) ?? null }));
  mock.method(ReceiptImage, 'deleteOne', async ({ token }) => ({ deletedCount: images.delete(token) ? 1 : 0 }));
  mock.method(ReceiptImage, 'deleteMany', async ({ household }) => {
    for (const [token, img] of images) if (img.household === household) images.delete(token);
  });

  const app = express();
  app.post('/upload', receiptUpload, async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'Choose a photo to upload' });
    res.json(await saveReceipt(req.file, { householdId: 'flat302', userId: 'asha' }));
  });
  app.use('/api/receipts', receiptRoutes);
  app.use(errorHandler);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}`;
});

after(() => {
  server.close();
  mock.restoreAll();
});

function upload(bytes, type, name) {
  const form = new FormData();
  form.append('receipt', new Blob([bytes], { type }), name);
  return fetch(`${base}/upload`, { method: 'POST', body: form });
}

const JPEG = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');

test('saves a photo in the database and serves it back at an unguessable address', async () => {
  const res = await upload(JPEG, 'image/jpeg', 'bill.jpg');
  assert.equal(res.status, 200);
  const receipt = await res.json();

  assert.equal(receipt.storage, 'mongo');
  assert.match(receipt.url, /^\/api\/receipts\/[a-f0-9]{32}$/);
  const stored = images.get(receipt.publicId);
  assert.equal(stored.household, 'flat302');
  assert.equal(stored.size, JPEG.length);

  const photo = await fetch(base + receipt.url);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.match(photo.headers.get('cache-control'), /immutable/);
  assert.equal(photo.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), JPEG);
});

test('every photo gets a different address', async () => {
  const a = await (await upload(JPEG, 'image/jpeg', 'a.jpg')).json();
  const b = await (await upload(JPEG, 'image/jpeg', 'b.jpg')).json();
  assert.notEqual(a.url, b.url);
});

test('unknown or malformed photo addresses return 404', async () => {
  assert.equal((await fetch(`${base}/api/receipts/${'0'.repeat(32)}`)).status, 404);
  assert.equal((await fetch(`${base}/api/receipts/not-a-token`)).status, 404);
  assert.equal((await fetch(`${base}/api/receipts/%7B%22%24ne%22%3A1%7D`)).status, 404); // {"$ne":1}
});

test('rejects files that are not photos', async () => {
  const res = await upload(Buffer.from('hello'), 'text/plain', 'notes.txt');
  assert.equal(res.status, 400);
  assert.match((await res.json()).message, /JPG, PNG or WEBP/);
});

test('rejects photos over 2 MB (the browser compresses them first)', async () => {
  const res = await upload(Buffer.alloc(2 * 1024 * 1024 + 1), 'image/jpeg', 'huge.jpg');
  assert.equal(res.status, 400);
  assert.match((await res.json()).message, /2 MB/);
});

test('deleting removes the photo; photos from older versions are skipped safely', async () => {
  const receipt = await (await upload(JPEG, 'image/jpeg', 'gone.jpg')).json();
  await deleteReceipt(receipt);
  assert.equal(images.has(receipt.publicId), false);
  assert.equal((await fetch(base + receipt.url)).status, 404);

  await deleteReceipt({ storage: 'cloudinary', publicId: 'old/photo' }); // no error
  await deleteReceipt({ storage: 'local', publicId: 'x.jpg' }); // no error
  await deleteReceipt(undefined); // no error
});

test('deleting a household removes all of its photos', async () => {
  await upload(JPEG, 'image/jpeg', 'one.jpg');
  await upload(JPEG, 'image/jpeg', 'two.jpg');
  await deleteHouseholdReceipts('flat302');
  assert.equal([...images.values()].filter((i) => i.household === 'flat302').length, 0);
});
