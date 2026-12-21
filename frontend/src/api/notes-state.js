export const initialNotesState = { notes: [], renaming: {}, patches: {} };

// Keep database microseconds as a string: JS Date would collapse fast updates
// into the same millisecond. Only metadata is merged; roles come from snapshots.
function metadata(note) {
  return { title: note.title, updated_at: note.updated_at, metadata_version: note.metadata_version };
}
function newest(current, incoming) {
  if (current?.metadata_version && (!incoming.metadata_version || current.metadata_version > incoming.metadata_version)) return metadata(current);
  return metadata(incoming);
}
function ordered(notes) {
  return [...notes].sort((a, b) => (b.metadata_version || b.updated_at || '').localeCompare(a.metadata_version || a.updated_at || ''));
}

export function notesReducer(state, action) {
  if (action.type === 'reset') return initialNotesState;
  if (action.type === 'created') return { ...state, notes: [action.note, ...state.notes.filter(note => note.notes_id !== action.note.notes_id)] };
  if (action.type === 'removed') {
    const renaming = { ...state.renaming };
    const patches = { ...state.patches };
    delete renaming[action.id];
    delete patches[action.id];
    return { notes: state.notes.filter(note => note.notes_id !== action.id), renaming, patches };
  }
  if (action.type === 'snapshot') {
    const renaming = {};
    const current = new Map(state.notes.map(note => [note.notes_id, note]));
    const notes = action.notes.map(note => {
      const pending = state.renaming[note.notes_id];
      const confirmed = newest(state.patches[note.notes_id], newest(pending?.confirmed || current.get(note.notes_id), note));
      if (pending && note.role === 'owner') {
        renaming[note.notes_id] = { ...pending, confirmed };
        return { ...note, ...confirmed, title: pending.title };
      }
      return { ...note, ...confirmed };
    });
    return { notes: ordered(notes), renaming, patches: {} };
  }
  const id = action.id || action.note?.notes_id;
  const note = state.notes.find(item => item.notes_id === id);
  if (!note) {
    // Buffer metadata received before a list snapshot. It never creates a note
    // or grants access; only a subsequent authorized snapshot can do that.
    if (action.type === 'patch') return { ...state, patches: { ...state.patches, [id]: newest(state.patches[id], action.note) } };
    return state;
  }
  const pending = state.renaming[id];
  const renaming = { ...state.renaming };
  let updated = note;
  if (action.type === 'rename-start') {
    if (pending || note.role !== 'owner') return state;
    renaming[id] = { operation: action.operation, title: action.title, confirmed: metadata(note) };
    updated = { ...note, title: action.title };
  } else if (action.type === 'patch') {
    const confirmed = newest(pending?.confirmed || note, action.note);
    if (pending) renaming[id] = { ...pending, confirmed };
    updated = { ...note, ...confirmed, ...(pending ? { title: pending.title } : {}) };
  } else if (action.type === 'rename-success' || action.type === 'rename-failed') {
    if (!pending || pending.operation !== action.operation) return state;
    updated = { ...note, ...(action.note ? newest(pending.confirmed, action.note) : pending.confirmed) };
    delete renaming[id];
  } else return state;
  return { ...state, notes: ordered(state.notes.map(item => item.notes_id === id ? updated : item)), renaming };
}
