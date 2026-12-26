const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = 'isolated-test-secret';
const users = [];
require.cache[require.resolve('../config/db')] = { exports: { query: async (sql, args) => {
  if (sql.startsWith('insert')) {
    const user = { id: 'test-user', username: args[0], email: args[1], password_hash: args[2] };
    users.push(user);
    return { rows: [{ id: user.id, username: user.username }] };
  }
  return { rows: users.filter(user => user.username === args[0] || (sql.includes('or email') && user.email === args[1])) };
} } };
const router = require('../routes/users');
async function request(path, body) {
  const handler = router.stack.find(layer => layer.route?.path === path).route.stack.at(-1).handle;
  const response = { statusCode: 200, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } };
  await handler({ body }, response);
  return response;
}
test('registration validates fields, hashes passwords, and rejects duplicate email or username', async () => {
  assert.equal((await request('/register', { username: 'alice', password: 'secret' })).statusCode, 400);
  const response = await request('/register', { username: 'alice', email: 'alice@example.com', password: 'secret' });
  assert.equal(response.statusCode, 200);
  assert.equal(jwt.verify(response.body.token, process.env.JWT_SECRET).id, 'test-user');
  assert.equal(await bcrypt.compare('secret', users[0].password_hash), true);
  assert.equal(response.body.user.password_hash, undefined);
  assert.equal((await request('/register', { username: 'bob', email: 'alice@example.com', password: 'secret' })).statusCode, 400);
  assert.equal((await request('/register', { username: 'alice', email: 'new@example.com', password: 'secret' })).statusCode, 400);
});
test('login checks credentials and returns only public user fields', async () => {
  assert.equal((await request('/login', {})).statusCode, 400);
  const wrong = await request('/login', { username: 'alice', password: 'wrong' });
  const unknown = await request('/login', { username: 'nobody', password: 'wrong' });
  assert.equal(wrong.statusCode, 400);
  assert.deepEqual([unknown.statusCode, unknown.body], [wrong.statusCode, wrong.body], 'must not reveal which usernames exist');
  const response = await request('/login', { username: 'alice', password: 'secret' });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.user, { id: 'test-user', username: 'alice' });
});
