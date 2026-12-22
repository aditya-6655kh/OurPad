const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const Y = require('yjs');
const sync = require('y-protocols/dist/sync.cjs');
const awarenessProtocol = require('y-protocols/dist/awareness.cjs');
const encoding = require('lib0/dist/encoding.cjs');
const decoding = require('lib0/dist/decoding.cjs');

// Exercise the real protocol with isolated storage and an in-process transport.
const notes = new Map();
const memberships = new Map();
let loads = 0;
let failLoad = false;
let failSave = false;
let accessQueries = 0;
let beforeAccess;
require.cache[require.resolve('../config/db')] = { exports: { query: async (sql, values) => {
  // PostgreSQL UUID comparisons are case insensitive.
  const id = (sql.startsWith('UPDATE') ? values[1] : values[0]).toLowerCase();
  const note = notes.get(id);
  if (sql.includes('CASE WHEN n.user_id=$2')) {
    accessQueries++;
    if (beforeAccess) await beforeAccess(id, values[1]);
    const role = values[1] === 'owner' ? 'owner' : memberships.get(`${id}:${values[1]}`);
    return { rows: note && role ? [{ notes_id: id, owner_id: 'owner', username: values[1], role }] : [] };
  }
  if (sql.startsWith('SELECT')) {
    loads++;
    if (failLoad) throw new Error('Simulated database outage');
    await new Promise(resolve => setTimeout(resolve, 5));
    return { rows: note ? [{ ...note }] : [] };
  }
  if (failSave) throw new Error('Simulated save failure');
  if (note) note.yjs_state = Buffer.from(values[0]);
  return { rows: [] };
} } };
// Short bounded cache settings keep real protocol expiry checks fast.
process.env.YJS_IDLE_ROOM_TTL_MS = '1000';
process.env.YJS_MAX_IDLE_ROOMS = '2';
const { setupWSConnection } = require('../yjs-server');
let nextId = 0;
function note(content) {
  const id = `00000000-0000-4000-8000-${String(++nextId).padStart(12, '0')}`;
  notes.set(id, { content: content || {}, yjs_state: null });
  return id;
}
class Client extends EventEmitter {
  constructor() {
    super();
    this.readyState = 1;
    this.doc = new Y.Doc();
    this.awareness = new awarenessProtocol.Awareness(this.doc);
    this.awareness.setLocalState(null);
    // Match y-websocket: remote awareness changes are echoed back as well.
    this.awareness.on('update', ({ added, updated, removed }) => {
      if (this.readyState !== 1) return;
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, 1);
      encoding.writeVarUint8Array(enc, awarenessProtocol.encodeAwarenessUpdate(this.awareness, [...added, ...updated, ...removed]));
      this.emit('message', encoding.toUint8Array(enc));
    });
    this.doc.on('update', (update, origin) => {
      if (origin === this) return;
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, 0);
      sync.writeUpdate(enc, update);
      this.emit('message', encoding.toUint8Array(enc));
    });
  }
  pause() {}
  resume() {}
  ping() { this.emit('pong'); }
  send(message, callback) {
    const dec = decoding.createDecoder(message);
    const type = decoding.readVarUint(dec);
    if (type === 0) {
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, 0);
      sync.readSyncMessage(dec, enc, this.doc, this);
      if (encoding.length(enc) > 1) this.emit('message', encoding.toUint8Array(enc));
    } else {
      awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(dec), this);
    }
    callback?.();
  }
  close(code) {
    if (this.readyState === 3) return;
    this.closeCode = code;
    this.readyState = 3;
    this.emit('close');
    this.awareness.destroy();
    this.doc.destroy();
  }
  terminate() { this.close(1006); }
  async connect(id, user = 'owner') {
    await setupWSConnection(this, { url: `/note-${id}`, user: { id: user } });
    if (this.readyState === 1) {
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, 0);
      sync.writeSyncStep1(enc, this.doc);
      this.emit('message', encoding.toUint8Array(enc));
    }
    return this;
  }
}
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

test('UUID casing shares one room, preserves both edits and cannot bypass revocation', async t => {
  const id = 'abcdefab-1234-4000-8000-abcdefabcdef';
  const friendId = 'abcdefab-1234-4000-8000-000000000001';
  notes.set(id, { content: {}, yjs_state: null });
  memberships.set(`${id}:${friendId}`, 'editor');
  const before = loads;
  const [owner, friend] = await Promise.all([
    new Client().connect(id), new Client().connect(id.toUpperCase(), friendId),
  ]);
  t.after(async () => { owner.close(); friend.close(); await settle(); });
  assert.equal(loads - before, 1, 'one database UUID must have exactly one live document');
  owner.doc.getText('test').insert(0, 'Owner');
  friend.doc.getText('test').insert(5, ' + friend');
  assert.equal(owner.doc.getText('test').toString(), 'Owner + friend');
  assert.equal(friend.doc.getText('test').toString(), 'Owner + friend');
  memberships.delete(`${id}:${friendId}`);
  require('../services/note-access').events.emit('changed', { noteId: id.toUpperCase(), accessUserId: friendId.toUpperCase() });
  assert.equal(friend.closeCode, 1008);
  owner.close(); await settle();
  const reopened = await new Client().connect(id);
  t.after(() => reopened.close());
  assert.equal(reopened.doc.getText('test').toString(), 'Owner + friend');
});

test('two clients receive edits in both directions and reload saved content', async () => {
  const id = note();
  const a = await new Client().connect(id);
  const b = await new Client().connect(id);
  a.doc.getText('test').insert(0, 'hello');
  assert.equal(b.doc.getText('test').toString(), 'hello');
  b.doc.getText('test').insert(5, ' world');
  assert.equal(a.doc.getText('test').toString(), 'hello world');
  a.close(); b.close();
  await settle();
  await new Promise(resolve => setTimeout(resolve, 1100));
  const before = loads;
  const c = await new Client().connect(id);
  assert.equal(loads - before, 1, 'expired room must reload saved content');
  assert.equal(c.doc.getText('test').toString(), 'hello world');
  c.close(); await settle();
});

test('warm reopen skips document SQL, saves on close and checks current permissions', async t => {
  const id = note();
  memberships.set(`${id}:friend`, 'editor');
  const a = await new Client().connect(id);
  t.after(() => a.close());
  a.doc.getText('test').insert(0, 'saved immediately');
  a.awareness.setLocalState({ user: { id: 'owner' } });
  a.close(); await settle();
  const saved = new Y.Doc();
  Y.applyUpdate(saved, notes.get(id).yjs_state);
  assert.equal(saved.getText('test').toString(), 'saved immediately');
  saved.destroy();
  const before = loads;
  const beforeAccessQueries = accessQueries;
  const b = await new Client().connect(id, 'friend');
  t.after(() => b.close());
  assert.equal(loads, before, 'warm document should not be read from storage');
  assert.equal(accessQueries - beforeAccessQueries, 2, 'both authorization checks remain');
  assert.equal(b.doc.getText('test').toString(), 'saved immediately');
  assert.equal(b.awareness.getStates().size, 0, 'departed users are not cached');
  b.close(); await settle();
  memberships.delete(`${id}:friend`);
  require('../services/note-access').events.emit('changed', { noteId: id, accessUserId: 'friend' });
  const denied = await new Client().connect(id, 'friend');
  t.after(() => denied.close());
  assert.equal(denied.closeCode, 1008);
  assert.equal(loads, before);
});

test('idle capacity evicts the oldest closed room and leaves active rooms alone', async t => {
  const activeId = note();
  const active = await new Client().connect(activeId);
  t.after(() => active.close());
  const ids = [note(), note(), note()];
  for (const id of ids) {
    const client = await new Client().connect(id);
    client.close(); await settle();
  }
  let before = loads;
  const warm = await new Client().connect(ids[2]);
  t.after(() => warm.close());
  assert.equal(loads, before, 'most recently closed room stays warm');
  const peer = await new Client().connect(activeId);
  t.after(() => peer.close());
  assert.equal(loads, before, 'capacity pressure cannot evict active rooms');
  before = loads;
  const evicted = await new Client().connect(ids[0]);
  t.after(() => evicted.close());
  assert.equal(loads - before, 1, 'oldest idle room must be loaded again');
});

test('reopening protects a cached room while authorization is pending past expiry', async t => {
  const id = note();
  const a = await new Client().connect(id);
  a.doc.getText('test').insert(0, 'retained');
  a.close(); await settle();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let entered;
  const waiting = new Promise(resolve => { entered = resolve; });
  let checks = 0;
  beforeAccess = async queriedId => {
    if (queriedId === id && ++checks === 2) { entered(); await gate; }
  };
  t.after(() => { beforeAccess = undefined; release(); });
  const before = loads;
  const b = new Client();
  t.after(() => b.close());
  const connecting = b.connect(id);
  await waiting;
  await new Promise(resolve => setTimeout(resolve, 1100));
  release();
  await connecting;
  beforeAccess = undefined;
  assert.equal(loads, before);
  assert.equal(b.readyState, 1);
  assert.equal(b.doc.getText('test').toString(), 'retained');
});

test('deleting an idle note purges its cached document', async t => {
  const id = note();
  const a = await new Client().connect(id);
  a.doc.getText('test').insert(0, 'old document');
  a.close(); await settle();
  notes.delete(id);
  require('../services/note-access').events.emit('changed', { noteId: id, deleted: true });
  await settle();
  const denied = await new Client().connect(id);
  t.after(() => denied.close());
  assert.equal(denied.closeCode, 1008);
  // Recreating this fixture ID makes stale cached state observable.
  notes.set(id, { content: {}, yjs_state: null });
  const before = loads;
  const b = await new Client().connect(id);
  t.after(() => b.close());
  assert.equal(loads - before, 1);
  assert.equal(b.doc.getText('test').toString(), '');
});
test('another user and missing note cannot join', async () => {
  const id = note();
  const a = await new Client().connect(id, 'someone-else');
  assert.equal(a.closeCode, 1008);
  const b = await new Client().connect('00000000-0000-4000-8000-999999999999');
  assert.equal(b.closeCode, 1008);
});
test('concurrent first connections migrate legacy content exactly once', async () => {
  const id = note({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Legacy note' }] }] });
  const before = loads;
  const [a, b] = await Promise.all([new Client().connect(id), new Client().connect(id)]);
  assert.equal(loads - before, 1);
  assert.equal(a.doc.getXmlFragment('default').toString(), '<paragraph>Legacy note</paragraph>');
  assert.equal(b.doc.getXmlFragment('default').toString(), a.doc.getXmlFragment('default').toString());
  a.doc.getXmlFragment('default').delete(0, 1);
  a.close(); b.close(); await settle();
  const c = await new Client().connect(id);
  assert.equal(c.doc.getXmlFragment('default').length, 0, 'deleted legacy content must not reappear');
  c.close(); await settle();
});
test('legacy code blocks keep their language when migrated to Yjs', async () => {
  const id = note({ type: 'doc', content: [
    { type: 'codeBlock', attrs: { language: 'python' }, content: [{ type: 'text', text: 'def add(a, b):\n    return a + b' }] },
    { type: 'codeBlock', content: [{ type: 'text', text: 'plain' }] },
  ] });
  const a = await new Client().connect(id);
  const blocks = a.doc.getXmlFragment('default').toArray();
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].nodeName, 'codeBlock');
  assert.equal(blocks[0].getAttribute('language'), 'python');
  assert.equal(blocks[0].toArray()[0].toString(), 'def add(a, b):\n    return a + b');
  assert.equal(blocks[1].nodeName, 'codeBlock');
  assert.equal(blocks[1].toArray()[0].toString(), 'plain');
  a.close(); await settle();
});
test('awareness is removed when its client disconnects', async () => {
  const id = note();
  const a = await new Client().connect(id);
  const b = await new Client().connect(id);
  a.awareness.setLocalState({ name: 'Writer' });
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, 1);
  encoding.writeVarUint8Array(enc, awarenessProtocol.encodeAwarenessUpdate(a.awareness, [a.doc.clientID]));
  a.emit('message', encoding.toUint8Array(enc));
  assert.equal(b.awareness.getStates().get(a.doc.clientID).user.name, 'owner');
  const clientId = a.doc.clientID;
  a.close();
  assert.equal(b.awareness.getStates().has(clientId), false);
  b.close(); await settle();
});
test('malformed messages close only the offending connection', async () => {
  const id = note();
  const a = await new Client().connect(id);
  const b = await new Client().connect(id);
  a.emit('message', new Uint8Array([]));
  assert.equal(a.closeCode, 1003);
  b.doc.getText('test').insert(0, 'still usable');
  assert.equal(b.readyState, 1);
  b.close(); await settle();
});
test('database load failure closes connection and can recover', async () => {
  const id = note();
  failLoad = true;
  const a = await new Client().connect(id);
  assert.equal(a.closeCode, 1011);
  failLoad = false;
  const b = await new Client().connect(id);
  assert.equal(b.readyState, 1);
  b.close(); await settle();
});

test('failed final save survives idle expiry and retries before caching the room', async t => {
  const id = note();
  const a = await new Client().connect(id);
  t.after(() => { failSave = false; a.close(); });
  a.doc.getText('test').insert(0, 'keep this');
  failSave = true;
  a.close();
  await settle();
  await new Promise(resolve => setTimeout(resolve, 1100));
  const before = loads;
  const unsaved = await new Client().connect(id);
  t.after(() => unsaved.close());
  assert.equal(loads, before, 'dirty rooms must not expire before saving');
  assert.equal(unsaved.doc.getText('test').toString(), 'keep this');
  unsaved.close(); await settle();
  failSave = false;
  await new Promise(resolve => setTimeout(resolve, 2100));
  const saved = new Y.Doc();
  Y.applyUpdate(saved, notes.get(id).yjs_state);
  assert.equal(saved.getText('test').toString(), 'keep this', 'retry must reach storage');
  saved.destroy();
  const b = await new Client().connect(id);
  assert.equal(b.doc.getText('test').toString(), 'keep this');
  b.close(); await settle();
});

test('separate owner and editor accounts exchange edits; viewer receives but cannot write', async () => {
  const id = note();
  memberships.set(`${id}:friend`, 'editor');
  memberships.set(`${id}:reader`, 'viewer');
  const a = await new Client().connect(id);
  const b = await new Client().connect(id, 'friend');
  const reader = await new Client().connect(id, 'reader');
  a.doc.getText('test').insert(0, 'Owner');
  b.doc.getText('test').insert(5, ' + friend');
  assert.equal(a.doc.getText('test').toString(), 'Owner + friend');
  assert.equal(reader.doc.getText('test').toString(), 'Owner + friend');
  reader.doc.getText('test').insert(0, 'forbidden');
  assert.equal(reader.closeCode, 1008);
  assert.equal(a.doc.getText('test').toString(), 'Owner + friend');
  a.close(); b.close(); await settle();
});
test('viewer sync-step-2 payload cannot inject document updates', async () => {
  const id = note();
  memberships.set(`${id}:reader`, 'viewer');
  const owner = await new Client().connect(id);
  const reader = await new Client().connect(id, 'reader');
  const attack = new Y.Doc();
  attack.getText('test').insert(0, 'forbidden');
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, 0);
  sync.writeSyncStep2(enc, attack);
  reader.emit('message', encoding.toUint8Array(enc));
  assert.equal(owner.doc.getText('test').toString(), '');
  attack.destroy(); owner.close(); reader.close(); await settle();
});
test('revocation closes an open session and denies reconnect; owner keeps access', async () => {
  const id = note();
  memberships.set(`${id}:friend`, 'editor');
  const owner = await new Client().connect(id);
  const friend = await new Client().connect(id, 'friend');
  memberships.delete(`${id}:friend`);
  require('../services/note-access').events.emit('changed', { noteId: id, accessUserId: 'friend' });
  assert.equal(friend.closeCode, 1008);
  assert.equal(owner.readyState, 1);
  const reconnect = await new Client().connect(id, 'friend');
  assert.equal(reconnect.closeCode, 1008);
  owner.close(); await settle();
});
test('downgrade forces reconnection with viewer permissions; deletion closes all sessions', async () => {
  const id = note();
  memberships.set(`${id}:friend`, 'editor');
  const owner = await new Client().connect(id);
  const friend = await new Client().connect(id, 'friend');
  memberships.set(`${id}:friend`, 'viewer');
  const { events } = require('../services/note-access');
  events.emit('changed', { noteId: id, accessUserId: 'friend' });
  assert.equal(friend.closeCode, 1008);
  const viewer = await new Client().connect(id, 'friend');
  assert.equal(viewer.readyState, 1);
  owner.doc.getText('test').insert(0, 'Still visible');
  assert.equal(viewer.doc.getText('test').toString(), 'Still visible');
  notes.delete(id);
  events.emit('changed', { noteId: id, deleted: true });
  assert.equal(owner.closeCode, 1008);
  assert.equal(viewer.closeCode, 1008);
  await settle();
});
