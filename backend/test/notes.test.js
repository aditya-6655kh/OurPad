const { test } = require('node:test');
const assert = require('node:assert/strict');
const noteId = '00000000-0000-4000-8000-000000000001';
const ownerId = '00000000-0000-4000-8000-000000000002';
const friendId = '00000000-0000-4000-8000-000000000003';
const roles = new Map([[ownerId, 'owner']]);
let mutations = 0;
let queries = 0;
let failRename = false;
let exists = true;
const friend = { id: friendId, username: 'Friend', email: 'friend@example.com' };
require.cache[require.resolve('../config/db')] = { exports: { query: async (sql, args) => {
  queries++;
  if (sql.startsWith('WITH renamed AS')) {
    if (failRename) throw new Error('Simulated rename failure');
    if (!exists || args[2] !== ownerId) return { rows: [] };
    mutations++;
    return { rows: [{ notes_id: noteId, title: args[0], updated_at: '2026-11-21T00:00:00.000Z', metadata_version: '2026-11-21T00:00:00.000001', user_ids: [...roles.keys()] }] };
  }
  if (sql.includes('CASE WHEN n.user_id=$2')) return { rows: exists && roles.has(args[1]) ? [{ role: roles.get(args[1]), owner_id: ownerId }] : [] };
  if (sql.includes('FROM users WHERE lower(email)')) return { rows: args[0].toLowerCase() === friend.email ? [friend] : [] };
  if (sql.startsWith('INSERT INTO note_members')) { mutations++; roles.set(args[1], args[2]); return { rows: [] }; }
  if (sql.startsWith('DELETE FROM note_members')) { mutations++; roles.delete(args[1]); return { rows: [] }; }
  if (sql.includes('UNION SELECT')) return { rows: [...roles.keys()].map(user_id => ({ user_id })) };
  throw new Error('Unexpected query: ' + sql);
} } };
const router = require('../routes/notes');
const { events } = require('../services/note-access');
async function request(method, path, userId, body, params = {}) {
  const route = router.stack.find(layer => layer.route?.path === path && layer.route.methods[method]).route;
  const req = { user: { id: userId }, params: { id: noteId, ...params }, body };
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
  for (const layer of route.stack) {
    let proceed = false;
    await layer.handle(req, res, error => { if (error) throw error; proceed = true; });
    if (!proceed) break;
  }
  return res;
}
test('unrelated accounts cannot manage membership', async () => {
  const before = mutations;
  const result = await request('post', '/:id/members', friendId, { email: friend.email, role: 'editor' });
  assert.equal(result.statusCode, 404);
  assert.equal(mutations, before);
});
test('owner grants by registered email and cannot assign owner role', async () => {
  assert.equal((await request('post', '/:id/members', ownerId, { email: friend.email, role: 'owner' })).statusCode, 400);
  assert.equal((await request('post', '/:id/members', ownerId, { email: 'missing@example.com', role: 'editor' })).statusCode, 404);
  const result = await request('post', '/:id/members', ownerId, { email: ' FRIEND@example.com ', role: 'editor' });
  assert.equal(result.statusCode, 200);
  assert.equal(roles.get(friendId), 'editor');
});
test('editors and viewers cannot rename, delete or manage sharing', async () => {
  for (const role of ['editor', 'viewer']) {
    roles.set(friendId, role);
    for (const [method, path] of [['put', '/:id'], ['delete', '/:id'], ['get', '/:id/members'], ['post', '/:id/members'], ['delete', '/:id/members/:userId']]) {
      assert.equal((await request(method, path, friendId, { title: 'changed', email: friend.email, role: 'editor' }, { userId: friendId })).statusCode, 403);
    }
  }
});
test('owner membership updates emit access invalidation and removal excludes recipient', async () => {
  const changes = [];
  const listener = event => changes.push(event);
  events.on('changed', listener);
  try {
    await request('post', '/:id/members', ownerId, { email: friend.email, role: 'editor' });
    assert.equal(changes.at(-1).accessUserId, friendId);
    await request('post', '/:id/members', ownerId, { email: friend.email, role: 'editor' });
    assert.equal(changes.at(-1).accessUserId, undefined, 'unchanged role must not disconnect editor');
    const removed = await request('delete', '/:id/members/:userId', ownerId, undefined, { userId: friendId });
    assert.equal(removed.statusCode, 200);
    assert.equal(roles.has(friendId), false);
    assert.ok(changes.at(-1).userIds.includes(friendId), 'notify removed user to refresh');
    assert.equal(changes.at(-1).accessUserId, friendId);
  } finally { events.off('changed', listener); }
});
test('REST content replacement cannot bypass collaborative editing', async () => {
  assert.equal((await request('put', '/:id', ownerId, { title: 'Title', content: {} })).statusCode, 400);
});

test('owner rename uses one query and emits canonical metadata only to its audience', async t => {
  roles.set(friendId, 'viewer');
  t.after(() => roles.delete(friendId));
  const changes = [];
  const listener = event => changes.push(event);
  events.on('changed', listener);
  t.after(() => events.off('changed', listener));
  const before = queries;
  const result = await request('put', '/:id', ownerId, { title: '  New title  ' });
  assert.equal(queries - before, 1);
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.title, 'New title');
  assert.equal(result.body.user_ids, undefined, 'recipient IDs are not exposed in the response');
  assert.deepEqual(changes, [{ noteId, userIds: [ownerId, friendId], note: result.body }]);
});

test('rename validation and denied ownership cannot mutate or broadcast', async t => {
  const changes = [];
  const listener = event => changes.push(event);
  events.on('changed', listener);
  t.after(() => { events.off('changed', listener); exists = true; roles.delete(friendId); });
  const before = mutations;
  for (const title of ['', '   ', 'a'.repeat(256), 12]) {
    assert.equal((await request('put', '/:id', ownerId, { title })).statusCode, 400);
  }
  roles.delete(friendId);
  assert.equal((await request('put', '/:id', friendId, { title: 'denied' })).statusCode, 404);
  for (const role of ['editor', 'viewer']) {
    roles.set(friendId, role);
    assert.equal((await request('put', '/:id', friendId, { title: 'denied' })).statusCode, 403);
  }
  exists = false;
  assert.equal((await request('put', '/:id', ownerId, { title: 'missing' })).statusCode, 404);
  assert.equal(mutations, before);
  assert.deepEqual(changes, []);
});

test('database rename failure propagates without broadcasting success', async t => {
  const changes = [];
  const listener = event => changes.push(event);
  events.on('changed', listener);
  failRename = true;
  t.after(() => { failRename = false; events.off('changed', listener); });
  await assert.rejects(request('put', '/:id', ownerId, { title: 'fails' }), /Simulated rename failure/);
  assert.deepEqual(changes, []);
});
