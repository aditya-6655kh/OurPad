const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const WebSocket = require('ws');
const Y = require('yjs');
const sync = require('y-protocols/dist/sync.cjs');
const encoding = require('lib0/dist/encoding.cjs');

// The real HTTP/WebSocket server with isolated storage.
process.env.JWT_SECRET = 'isolated-test-secret';
process.env.TRUST_PROXY = '1';
process.env.YJS_IDLE_ROOM_TTL_MS = '0'; // Cached rooms would keep the test process alive.
const noteId = '00000000-0000-4000-8000-000000000001';
const users = ['alice', 'bob', 'carol'].map(username => ({ id: username, username, password_hash: bcrypt.hashSync('secret', 4) }));
let outage = false;
let saveFailures = 0;
let saved = null;
require.cache[require.resolve('../config/db')] = { exports: { query: async (sql, values) => {
  if (outage) throw new Error('Simulated outage');
  if (sql.startsWith('select * from users')) return { rows: users.filter(user => user.username === values[0]) };
  if (sql.includes('CASE WHEN n.user_id=$2')) return { rows: [{ notes_id: noteId, username: 'alice', role: 'owner' }] };
  if (sql.startsWith('SELECT yjs_state')) return { rows: [{ yjs_state: saved, content: {} }] };
  if (sql.startsWith('UPDATE notes SET yjs_state')) {
    if (saveFailures > 0) { saveFailures--; throw new Error('Simulated save failure'); }
    saved = values[0];
  }
  return { rows: [] };
} } };
const { server, shutdown } = require('../app');
let base;
before(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `127.0.0.1:${server.address().port}`;
});
const post = (body, address = '203.0.113.1') => fetch(`http://${base}/api/login`, {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': address },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

test('malformed and oversized bodies return JSON without internals', async () => {
  const bad = await post('{bad');
  assert.equal(bad.status, 400);
  assert.deepEqual(await bad.json(), { message: 'Request body is not valid JSON', error: 'Request body is not valid JSON' });
  const large = await post({ username: 'x'.repeat(200000) });
  assert.equal(large.status, 413);
  assert.equal((await large.json()).message, 'Request is too large');
});
test('ten failed sign-ins block that username and address only', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await post({ username: 'alice', password: 'wrong' })).status, 400);
  const blocked = await post({ username: 'alice', password: 'secret' });
  assert.equal(blocked.status, 429);
  assert.match((await blocked.json()).message, /Too many failed/);
  assert.equal((await post({ username: 'bob', password: 'secret' })).status, 200);
  assert.equal((await post({ username: 'alice', password: 'secret' }, '203.0.113.2')).status, 200);
});
test('successful sign-ins and server errors do not use up attempts', async () => {
  for (let i = 0; i < 12; i++) assert.equal((await post({ username: 'carol', password: 'secret' })).status, 200);
  outage = true;
  for (let i = 0; i < 12; i++) assert.equal((await post({ username: 'carol', password: 'secret' })).status, 500);
  outage = false;
  assert.equal((await post({ username: 'carol', password: 'secret' })).status, 200);
});
// Must stay last: it stops the server.
test('shutdown saves edits still waiting for the save delay, retrying failures', async () => {
  const token = jwt.sign({ id: 'alice' }, process.env.JWT_SECRET);
  const ws = new WebSocket(`ws://${base}/note-${noteId}?token=${token}`);
  await new Promise((resolve, reject) => { ws.once('message', resolve); ws.once('error', reject); });
  const doc = new Y.Doc();
  doc.getText('test').insert(0, 'last words');
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 0);
  sync.writeUpdate(encoder, Y.encodeStateAsUpdate(doc));
  const echoed = new Promise(resolve => ws.once('pong', resolve));
  ws.send(encoding.toUint8Array(encoder));
  ws.ping(); // The pong confirms the edit was received.
  await echoed;
  const text = () => {
    const copy = new Y.Doc();
    Y.applyUpdate(copy, saved);
    return copy.getText('test').toString();
  };
  assert.equal(text(), '', 'the edit must still be unsaved');
  saveFailures = 1;
  const closeCode = new Promise(resolve => ws.once('close', resolve));
  assert.equal(await shutdown(), 0);
  assert.equal(await closeCode, 1001, 'clients treat this as a temporary disconnect');
  assert.equal(text(), 'last words');
  assert.equal(server.listening, false);
});
