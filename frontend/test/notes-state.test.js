import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialNotesState, notesReducer as reduce } from '../src/api/notes-state.js';

const note = (title = 'Original', revision = '000001', role = 'owner') => ({
  notes_id: 'one', title, role,
  updated_at: '2026-11-21T00:00:00.000Z', metadata_version: `2026-11-21T00:00:00.${revision}`,
});
const snapshot = notes => ({ type: 'snapshot', notes });
const start = operation => ({ type: 'rename-start', id: 'one', title: 'Optimistic', operation });

test('rename appears immediately and a failure rolls back to the confirmed title', () => {
  const operation = {};
  let state = reduce(initialNotesState, snapshot([note()]));
  state = reduce(state, start(operation));
  assert.equal(state.notes[0].title, 'Optimistic');
  assert.ok(state.renaming.one);
  state = reduce(state, { type: 'rename-failed', id: 'one', operation });
  assert.equal(state.notes[0].title, 'Original');
  assert.deepEqual(state.renaming, {});
});

test('pending rename survives stale snapshots and failures retain newer remote titles', () => {
  const operation = {};
  let state = reduce(reduce(initialNotesState, snapshot([note()])), start(operation));
  state = reduce(state, { type: 'patch', note: note('Remote', '000003') });
  state = reduce(state, snapshot([note('Old snapshot', '000002')]));
  assert.equal(state.notes[0].title, 'Optimistic');
  state = reduce(state, { type: 'rename-failed', id: 'one', operation });
  assert.equal(state.notes[0].title, 'Remote');
});

test('late success, duplicate events and snapshots cannot overwrite newer microsecond metadata', () => {
  const operation = {};
  let state = reduce(reduce(initialNotesState, snapshot([note()])), start(operation));
  state = reduce(state, { type: 'patch', note: note('Newer tab', '000003') });
  state = reduce(state, { type: 'rename-success', id: 'one', note: note('Optimistic', '000002'), operation });
  state = reduce(state, { type: 'patch', note: note('Optimistic', '000002') });
  state = reduce(state, snapshot([note()]));
  assert.equal(state.notes[0].title, 'Newer tab');
  assert.deepEqual(state.renaming, {});
});

test('deletion, revoked access and logout prevent pending completions from restoring notes', () => {
  const operation = {};
  const pending = reduce(reduce(initialNotesState, snapshot([note()])), start(operation));
  for (const action of [{ type: 'removed', id: 'one' }, snapshot([]), { type: 'reset' }]) {
    let state = reduce(pending, action);
    state = reduce(state, { type: 'rename-success', id: 'one', note: note('late', '000002'), operation });
    state = reduce(state, { type: 'patch', note: note('late', '000002') });
    assert.equal(state.notes.length, 0);
    assert.deepEqual(state.renaming, {});
  }
});

test('metadata never grants roles and snapshots still apply permission changes', () => {
  let state = reduce(initialNotesState, snapshot([note('Original', '000001', 'viewer')]));
  state = reduce(state, { type: 'patch', note: note('Remote', '000003', 'owner') });
  assert.equal(state.notes[0].role, 'viewer');
  state = reduce(state, start({}));
  assert.deepEqual(state.renaming, {});
  state = reduce(state, snapshot([note('Old', '000002', 'editor')]));
  assert.equal(state.notes[0].role, 'editor');
  assert.equal(state.notes[0].title, 'Remote');
});

test('duplicate starts and stale completion from an earlier rename cannot replace the current operation', () => {
  const first = {}, second = {};
  let state = reduce(reduce(initialNotesState, snapshot([note()])), start(first));
  assert.equal(reduce(state, start(second)), state);
  state = reduce(state, { type: 'rename-success', id: 'one', note: note('Optimistic', '000002'), operation: first });
  state = reduce(state, { ...start(second), title: 'Next rename' });
  assert.equal(reduce(state, { type: 'rename-failed', id: 'one', operation: first }), state);
  assert.equal(state.notes[0].title, 'Next rename');
});

test('patch arriving before the initial snapshot is applied without creating an unauthorized note', () => {
  let state = reduce(initialNotesState, { type: 'patch', note: note('New', '000002') });
  assert.equal(state.notes.length, 0);
  state = reduce(state, snapshot([note()]));
  assert.equal(state.notes[0].title, 'New');
  assert.deepEqual(state.patches, {});
});
