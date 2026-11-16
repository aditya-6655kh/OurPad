const { test } = require('node:test');
const assert = require('node:assert/strict');
const noteId = '00000000-0000-4000-8000-000000000001';
const ownerId = '00000000-0000-4000-8000-000000000002';
const friendId = '00000000-0000-4000-8000-000000000003';
const roles = new Map([[ownerId, 'owner']]);
let mutations = 0;
const friend = { id: friendId, username: 'Friend', email: 'friend@example.com' };
require.cache[require.resolve('../config/db')] = { exports: { query: async (sql, args) => {
  if (sql.includes('CASE WHEN n.user_id=$2')) return { rows: roles.has(args[1]) ? [{ role: roles.get(args[1]), owner_id: ownerId }] : [] };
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
