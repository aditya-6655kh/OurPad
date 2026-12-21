import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { subscribeNoteRefresh } from '../src/api/note-refresh.js';

function fixture(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const socket = new EventEmitter();
  let requests = 0;
  const stop = subscribeNoteRefresh(socket, () => requests++);
  t.after(stop);
  return { socket, stop, count: () => requests };
}

test('normal startup fetches once; events and reconnects still refresh', t => {
  const { socket, count } = fixture(t);
  assert.equal(count(), 0);
  socket.emit('connect');
  t.mock.timers.tick(2000);
  assert.equal(count(), 1);
  socket.emit('refresh-sidebar');
  assert.equal(count(), 2);
  socket.emit('disconnect');
  socket.emit('connect');
  assert.equal(count(), 3);
});

test('slow socket falls back to HTTP, then revalidates the missed-event window', t => {
  const { socket, count } = fixture(t);
  t.mock.timers.tick(1500);
  assert.equal(count(), 1);
  socket.emit('connect_error');
  t.mock.timers.tick(10000);
  assert.equal(count(), 1);
  socket.emit('connect');
  assert.equal(count(), 2);
});

test('socket failure immediately loads HTTP once without waiting for timeout', t => {
  const { socket, count } = fixture(t);
  socket.emit('connect_error');
  socket.emit('connect_error');
  assert.equal(count(), 1);
  t.mock.timers.tick(2000);
  assert.equal(count(), 1);
});

test('cleanup cancels pending startup and removes all refresh listeners', t => {
  const { socket, stop, count } = fixture(t);
  stop();
  t.mock.timers.tick(2000);
  socket.emit('connect');
  socket.emit('connect_error');
  socket.emit('refresh-sidebar');
  assert.equal(count(), 0);
  assert.equal(socket.eventNames().length, 0);
});

test('title notifications patch locally; membership events and reconnect still fetch', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const socket = new EventEmitter();
  let requests = 0;
  const patches = [];
  const stop = subscribeNoteRefresh(socket, () => requests++, { onNoteUpdated: note => patches.push(note) });
  t.after(stop);
  socket.emit('connect');
  const note = { notes_id: 'one', title: 'New title' };
  socket.emit('refresh-sidebar', { noteId: 'one', note });
  assert.equal(requests, 1, 'rename must not refetch the list');
  assert.deepEqual(patches, [note]);
  socket.emit('refresh-sidebar', { noteId: 'one' });
  socket.emit('connect');
  assert.equal(requests, 3);
  stop();
  socket.emit('refresh-sidebar', { noteId: 'one', note });
  assert.equal(patches.length, 1);
});
