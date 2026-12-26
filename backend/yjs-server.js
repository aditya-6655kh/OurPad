const Y = require('yjs');
const sync = require('y-protocols/dist/sync.cjs');
const awarenessProtocol = require('y-protocols/dist/awareness.cjs');
const encoding = require('lib0/dist/encoding.cjs');
const decoding = require('lib0/dist/decoding.cjs');
const { getSchema } = require('@tiptap/core');
const { StarterKit } = require('@tiptap/starter-kit');
const { prosemirrorJSONToYDoc } = require('y-prosemirror');
const db = require('./config/db');
const { getAccess, events, getRevision } = require('./services/note-access');

const schema = getSchema([StarterKit.configure({ undoRedo: false })]);
const rooms = new Map();
const idleRooms = new Map();
function nonnegativeInteger(value, fallback) {
  const parsed = Number(value);
  return value !== undefined && value !== '' && Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback;
}
const idleTtlMs = Math.min(nonnegativeInteger(process.env.YJS_IDLE_ROOM_TTL_MS, 60000), 2147483647);
const maxIdleRooms = nonnegativeInteger(process.env.YJS_MAX_IDLE_ROOMS, 20);
events.on('changed', ({ noteId, accessUserId, deleted }) => {
  const room = rooms.get(`note-${noteId.toLowerCase()}`);
  if (!room) return;
  if (deleted) room.deleted = true;
  for (const conn of room.conns.keys()) {
    if (deleted || conn.userId.toLowerCase() === accessUserId?.toLowerCase()) {
      conn.accessRevoked = true;
      conn.close(1008, deleted ? 'Note deleted' : 'Access changed');
    }
  }
  if (deleted && room.loaded) persist(room);
});
const roomPattern = /^note-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

function send(conn, message) {
  if (conn.readyState === 1) conn.send(message, error => { if (error) conn.terminate(); });
}
function broadcast(room, message, except) {
  for (const conn of room.conns.keys()) if (conn !== except) send(conn, message);
}
function destroyRoom(room) {
  clearTimeout(room.timer);
  activateRoom(room);
  room.awareness.destroy();
  room.doc.destroy();
  if (rooms.get(room.name) === room) rooms.delete(room.name);
}
function activateRoom(room) {
  clearTimeout(room.idleTimer);
  if (idleRooms.get(room.name) === room) idleRooms.delete(room.name);
}
function retainIdleRoom(room) {
  if (!room.loaded || room.conns.size || room.pending || rooms.get(room.name) !== room) return;
  if (room.deleted) return destroyRoom(room);
  // Unsaved edits must stay available for retry, even under cache pressure.
  if (room.dirty || idleRooms.has(room.name)) return;
  if (!idleTtlMs || !maxIdleRooms) return destroyRoom(room);
  idleRooms.set(room.name, room);
  room.idleTimer = setTimeout(() => {
    if (idleRooms.get(room.name) === room) destroyRoom(room);
  }, idleTtlMs);
  room.idleTimer.unref();
  // Evict the least recently closed clean room; active/admitting rooms aren't
  // in this map and cannot be evicted during an asynchronous access check.
  while (idleRooms.size > maxIdleRooms) destroyRoom(idleRooms.values().next().value);
}
function scheduleSave(room) {
  clearTimeout(room.timer);
  room.timer = setTimeout(() => persist(room), 2000);
  room.timer.unref();
}
// Serialize writes so a slow earlier save cannot overwrite newer edits.
function persist(room) {
  room.saving = room.saving.then(async () => {
    if (rooms.get(room.name) !== room) return;
    if (room.deleted) return retainIdleRoom(room);
    if (room.dirty) {
      const revision = room.revision;
      const state = Buffer.from(Y.encodeStateAsUpdate(room.doc));
      try {
        await db.query("UPDATE notes SET yjs_state=$1, updated_at=GREATEST(clock_timestamp()::timestamp, updated_at + interval '1 microsecond') WHERE notes_id=$2", [state, room.id]);
        if (room.revision === revision) room.dirty = false;
      } catch (error) {
        console.error('[yjs] Save failed:', error.message);
        scheduleSave(room);
        return; // Retain the document in memory for retry.
      }
    }
    retainIdleRoom(room);
  });
  return room.saving;
}
// Save every unsaved note before the process exits, retrying failures until the
// deadline. Returns the number of notes that could not be saved.
async function flushRooms(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  const unsaved = () => [...rooms.values()].filter(room => room.dirty && !room.deleted);
  while (unsaved().length && Date.now() < deadline) {
    let timer;
    const timeout = new Promise(resolve => { timer = setTimeout(resolve, deadline - Date.now()); });
    await Promise.race([Promise.all(unsaved().map(persist)), timeout]);
    clearTimeout(timer);
    if (unsaved().length) await new Promise(resolve => setTimeout(resolve, 250));
  }
  return unsaved().length;
}
function getRoom(name, id) {
  if (rooms.has(name)) {
    const room = rooms.get(name);
    activateRoom(room);
    return room;
  }
  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalState(null);
  const room = { name, id, doc, awareness, conns: new Map(), saving: Promise.resolve(), dirty: false, revision: 0, pending: 0, loaded: false };
  rooms.set(name, room);
  room.ready = (async () => {
    const result = await db.query('SELECT yjs_state, content FROM notes WHERE notes_id=$1', [id]);
    if (!result.rows.length) throw new Error('Note no longer exists');
    const note = result.rows[0];
    if (note.yjs_state) {
      Y.applyUpdate(doc, new Uint8Array(note.yjs_state));
    } else {
      // Seed once on the server, including an empty paragraph for new notes.
      // Clients never race to insert the same legacy content.
      const content = note.content?.type === 'doc' ? note.content : { type: 'doc', content: [{ type: 'paragraph' }] };
      const initial = prosemirrorJSONToYDoc(schema, content, 'default');
      Y.applyUpdate(doc, Y.encodeStateAsUpdate(initial));
      initial.destroy();
      await db.query('UPDATE notes SET yjs_state=$1 WHERE notes_id=$2', [Buffer.from(Y.encodeStateAsUpdate(doc)), id]);
    }
    doc.on('update', (update, origin) => {
      room.dirty = true;
      room.revision++;
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 0);
      sync.writeUpdate(encoder, update);
      broadcast(room, encoding.toUint8Array(encoder), origin);
      scheduleSave(room);
    });
    room.loaded = true;
    awareness.on('update', ({ added, updated, removed }, origin) => {
      const controlled = room.conns.get(origin);
      if (controlled) {
        added.forEach(id => controlled.add(id));
        removed.forEach(id => controlled.delete(id));
      }
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 1);
      encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(awareness, [...added, ...updated, ...removed]));
      broadcast(room, encoding.toUint8Array(encoder));
    });
  })().catch(error => { destroyRoom(room); throw error; });
  return room;
}

async function setupWSConnection(conn, req) {
  conn.pause();
  conn.on('error', () => conn.terminate());
  let room;
  let pending = false;
  try {
    const path = new URL(req.url, 'http://localhost').pathname.slice(1);
    const id = roomPattern.exec(path)?.[1].toLowerCase();
    if (!id || !req.user?.id) return conn.close(1008, 'Invalid note or user');
    // PostgreSQL UUIDs ignore casing; all spellings must share one live room.
    const name = `note-${id}`;
    let access = await getAccess(id, req.user.id);
    if (!access) return conn.close(1008, 'Note not found');
    if (conn.readyState !== 1) return;
    room = getRoom(name, id);
    room.pending++;
    pending = true;
    await room.ready;
    // Revalidate after room loading, including changes committed while awaiting SQL.
    let revision;
    do {
      revision = getRevision();
      access = await getAccess(id, req.user.id);
    } while (revision !== getRevision());
    if (!access || room.deleted) {
      if (!room.conns.size) await persist(room);
      return conn.close(1008, 'Note not found');
    }
    conn.userId = req.user.id;
    if (conn.readyState !== 1) {
      if (!room.conns.size) await persist(room);
      return;
    }
    room.conns.set(conn, new Set());
    let closed = false;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      clearTimeout(expiry);
      const controlled = room.conns.get(conn);
      room.conns.delete(conn);
      awarenessProtocol.removeAwarenessStates(room.awareness, [...(controlled || [])], null);
      if (!room.conns.size) { clearTimeout(room.timer); persist(room); }
    };
    let alive = true;
    const heartbeat = setInterval(() => {
      if (!alive) return conn.terminate();
      alive = false;
      conn.ping();
    }, 30000);
    heartbeat.unref();
    const expiry = req.user.exp ? setTimeout(() => {
      conn.accessRevoked = true;
      conn.close(4001, 'Session expired');
    }, Math.max(0, req.user.exp * 1000 - Date.now())) : null;
    expiry?.unref();
    conn.on('pong', () => { alive = true; });
    conn.once('close', cleanup);
    conn.on('message', message => {
      if (conn.accessRevoked || conn.readyState !== 1) return;
      try {
        const decoder = decoding.createDecoder(new Uint8Array(message));
        const type = decoding.readVarUint(decoder);
        if (type === 0) {
          if (access.role === 'viewer') {
            const position = decoder.pos;
            const syncType = decoding.readVarUint(decoder);
            decoder.pos = position;
            // A viewer answers server sync-step-1 as part of the normal protocol.
            // Ignore that state entirely; it must never be applied to the room.
            if (syncType === 1) return;
            if (syncType !== 0) return conn.close(1008, 'View-only access');
          }
          const encoder = encoding.createEncoder();
          encoding.writeVarUint(encoder, 0);
          sync.readSyncMessage(decoder, encoder, room.doc, conn);
          if (encoding.length(encoder) > 1) send(conn, encoding.toUint8Array(encoder));
        } else if (type === 1) {
          const update = decoding.createDecoder(decoding.readVarUint8Array(decoder));
          const count = decoding.readVarUint(update);
          if (count > 1000) return conn.close(1008, 'Invalid presence');
          const colors = ['#f59e0b', '#38bdf8', '#a78bfa', '#34d399', '#fb7185', '#e879f9'];
          const hash = [...req.user.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
          const accepted = [];
          for (let index = 0; index < count; index++) {
            const clientId = decoding.readVarUint(update);
            const clock = decoding.readVarUint(update);
            const state = JSON.parse(decoding.readVarString(update));
            // y-websocket echoes awareness for peers. Ignore those entries rather
            // than treating normal protocol traffic as an identity violation.
            if (conn.awarenessId === undefined && state !== null && !room.awareness.getStates().has(clientId)) conn.awarenessId = clientId;
            if (clientId !== conn.awarenessId) continue;
            room.conns.get(conn).add(clientId);
            accepted.push({ clientId, clock, state: state === null ? null : {
              cursor: state.cursor,
              user: { id: req.user.id, name: access.username, color: colors[hash % colors.length], role: access.role },
            } });
          }
          const safe = encoding.createEncoder();
          encoding.writeVarUint(safe, accepted.length);
          for (const entry of accepted) {
            encoding.writeVarUint(safe, entry.clientId);
            encoding.writeVarUint(safe, entry.clock);
            encoding.writeVarString(safe, JSON.stringify(entry.state));
          }
          awarenessProtocol.applyAwarenessUpdate(room.awareness, encoding.toUint8Array(safe), conn);
        } else {
          conn.close(1003, 'Unsupported message');
        }
      } catch {
        conn.close(1003, 'Invalid sync message');
      }
    });
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 0);
    sync.writeSyncStep1(encoder, room.doc);
    send(conn, encoding.toUint8Array(encoder));
    const states = [...room.awareness.getStates().keys()];
    if (states.length) {
      const awarenessEncoder = encoding.createEncoder();
      encoding.writeVarUint(awarenessEncoder, 1);
      encoding.writeVarUint8Array(awarenessEncoder, awarenessProtocol.encodeAwarenessUpdate(room.awareness, states));
      send(conn, encoding.toUint8Array(awarenessEncoder));
    }
  } catch (error) {
    console.error('[yjs] Connection failed:', error.message);
    conn.close(1011, 'Unable to load note');
  } finally {
    if (pending) {
      room.pending--;
      if (room.loaded && !room.pending && !room.conns.size && rooms.get(room.name) === room) persist(room);
    }
    conn.resume();
  }
}
module.exports = { setupWSConnection, flushRooms };
