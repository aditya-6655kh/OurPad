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
let loads = 0;
let failLoad = false;
let failSave = false;
require.cache[require.resolve('../config/db')] = { exports: { query: async (sql, values) => {
  const id = sql.startsWith('UPDATE') ? values[1] : values[0];
  const note = notes.get(id);
  if (sql.includes('AND user_id')) return { rows: note && values[1] === 'owner' ? [{ notes_id: id }] : [] };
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
  const c = await new Client().connect(id);
  assert.equal(c.doc.getText('test').toString(), 'hello world');
  c.close(); await settle();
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
test('awareness is removed when its client disconnects', async () => {
  const id = note();
  const a = await new Client().connect(id);
  const b = await new Client().connect(id);
  a.awareness.setLocalState({ name: 'Writer' });
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, 1);
  encoding.writeVarUint8Array(enc, awarenessProtocol.encodeAwarenessUpdate(a.awareness, [a.doc.clientID]));
  a.emit('message', encoding.toUint8Array(enc));
  assert.equal(b.awareness.getStates().get(a.doc.clientID).name, 'Writer');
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

test('failed final save retains edits and retries before releasing the room', async () => {
  const id = note();
  const a = await new Client().connect(id);
  a.doc.getText('test').insert(0, 'keep this');
  failSave = true;
  a.close();
  await settle();
  failSave = false;
  await new Promise(resolve => setTimeout(resolve, 2100));
  const b = await new Client().connect(id);
  assert.equal(b.doc.getText('test').toString(), 'keep this');
  b.close(); await settle();
});
