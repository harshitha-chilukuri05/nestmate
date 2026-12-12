// Bill photo upload tests: real multipart requests through multer, saved to the local uploads folder.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { receiptUpload, saveReceipt, deleteReceipt, UPLOAD_DIR } from '../src/utils/storage.js';
import { errorHandler } from '../src/middleware/error.js';

delete process.env.CLOUDINARY_CLOUD_NAME; // force local storage for the test

let server;
let url;

before(async () => {
  const app = express();
  app.post('/upload', receiptUpload, async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'Choose a photo to upload' });
    res.json(await saveReceipt(req.file));
  });
  app.use(errorHandler);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  url = `http://localhost:${server.address().port}/upload`;
});

after(() => server.close());

function send(bytes, type, name) {
  const form = new FormData();
  form.append('receipt', new Blob([bytes], { type }), name);
  return fetch(url, { method: 'POST', body: form });
}

// Smallest valid PNG header bytes are enough: multer checks the declared type, not the pixels
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

test('saves a photo locally and deletes it again', async () => {
  const res = await send(PNG, 'image/png', 'bill.png');
  assert.equal(res.status, 200);
  const receipt = await res.json();

  assert.equal(receipt.storage, 'local');
  assert.match(receipt.url, /^\/uploads\/[0-9a-f-]{36}\.png$/);
  const filePath = path.join(UPLOAD_DIR, receipt.publicId);
  await fs.access(filePath); // throws if the file isn't there

  await deleteReceipt(receipt);
  await assert.rejects(fs.access(filePath));
});

test('rejects files that are not photos', async () => {
  const res = await send(Buffer.from('hello'), 'text/plain', 'notes.txt');
  assert.equal(res.status, 400);
  assert.match((await res.json()).message, /JPG, PNG or WEBP/);
});

test('rejects photos over 5 MB', async () => {
  const res = await send(Buffer.alloc(5 * 1024 * 1024 + 1), 'image/jpeg', 'huge.jpg');
  assert.equal(res.status, 400);
  assert.match((await res.json()).message, /5 MB/);
});

test('deleteReceipt cannot escape the uploads folder', async () => {
  const outside = path.join(UPLOAD_DIR, '..', 'keep-me.txt');
  await fs.writeFile(outside, 'important');
  await deleteReceipt({ publicId: '../keep-me.txt', storage: 'local' });
  assert.equal(await fs.readFile(outside, 'utf8'), 'important');
  await fs.unlink(outside);
});
