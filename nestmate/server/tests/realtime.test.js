// Real-time layer tests: a real Socket.io server and real clients, with the database lookup stubbed out.
import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { io as connect } from 'socket.io-client';
import User from '../src/models/User.js';
import { initRealtime, notifyHousehold } from '../src/realtime.js';

process.env.JWT_SECRET = 'test-secret';

// Pretend database: which household each user belongs to
const households = { asha: 'flat302', ravi: 'flat302', zoya: 'flat101', newbie: null };

let server;
let url;
const sockets = [];

before(async () => {
  mock.method(User, 'findById', (id) => ({
    select: async () => (id in households ? { household: households[id] } : null),
  }));
  server = http.createServer();
  initRealtime(server, '*');
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://localhost:${server.address().port}`;
});

after(() => {
  sockets.forEach((s) => s.disconnect());
  server.close();
  mock.restoreAll();
});

function join(token) {
  return new Promise((resolve, reject) => {
    const socket = connect(url, { auth: { token }, reconnection: false, transports: ['websocket'] });
    sockets.push(socket);
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET);

function nextUpdate(socket, waitMs = 300) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), waitMs);
    socket.once('update', (event) => {
      clearTimeout(timer);
      resolve(event);
    });
  });
}

test('rejects connections without a valid token', async () => {
  await assert.rejects(join('not-a-token'), /Unauthorized/);
});

test('rejects users who have not joined a household yet', async () => {
  await assert.rejects(join(tokenFor('newbie')), /Join a household first/);
});

test('updates reach flatmates in the same household only', async () => {
  const asha = await join(tokenFor('asha'));
  const ravi = await join(tokenFor('ravi'));
  const zoya = await join(tokenFor('zoya'));

  const [ashaGot, raviGot, zoyaGot] = await Promise.all([
    nextUpdate(asha),
    nextUpdate(ravi),
    nextUpdate(zoya),
    // give the joins a moment, then send
    new Promise((r) => setTimeout(r, 50)).then(() =>
      notifyHousehold('flat302', { topics: ['groceries'], by: 'ravi', message: 'Ravi added Milk to the shopping list' })
    ),
  ]);

  assert.deepEqual(ashaGot, { topics: ['groceries'], by: 'ravi', message: 'Ravi added Milk to the shopping list' });
  assert.deepEqual(raviGot.topics, ['groceries']); // the sender gets it too, so their other tabs refresh
  assert.equal(zoyaGot, null); // a different flat hears nothing
});
