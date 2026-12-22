import { useState, useEffect, useRef, useReducer } from 'react';
import { io } from 'socket.io-client';
import './App.css';
import './sharing.css';
import LazyEditor from './components/LazyEditor';
import { preloadEditor } from './components/editor-loader';
import ShareDialog from './components/ShareDialog';
import api from './api/axios';
import { subscribeNoteRefresh } from './api/note-refresh';
import { initialNotesState, notesReducer } from './api/notes-state';
import { SERVER_URL } from './api/config';
import Auth from './components/Auth';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard_changed';
import Brand from './components/Brand';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [showAuth, setShowAuth] = useState(false);
  const [user, setUser] = useState(null);
  const [{ notes, renaming }, dispatchNotes] = useReducer(notesReducer, initialNotesState);
  const pendingRenames = useRef(new Map());
  const [currentNoteId, setCurrentNoteId] = useState(null);
  const [sharing, setSharing] = useState(null);
  const [notice, setNotice] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [editorVersion, setEditorVersion] = useState(0);
  const [permissionNotice, setPermissionNotice] = useState(null);
  const currentNote = notes.find(note => note.notes_id === currentNoteId);
  const openNote = useRef(null);

  useEffect(() => { openNote.current = currentNote; }, [currentNote]);
  useEffect(() => {
    if (token && loaded) return preloadEditor();
  }, [token, loaded]);
  useEffect(() => {
    if (!permissionNotice) return;
    const timer = setTimeout(() => setPermissionNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [permissionNotice]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const sessionRenames = pendingRenames.current;
    let request = 0;
    let retryTimer;
    const pendingAccessChanges = new Set();
    const refresh = () => {
      clearTimeout(retryTimer);
      const current = ++request;
      api.get('/notes', { signal: controller.signal }).then(result => {
        if (controller.signal.aborted || current !== request) return;
        const previous = openNote.current;
        const updated = result.data.find(note => note.notes_id === previous?.notes_id);
        if (updated && (updated.role !== previous.role || pendingAccessChanges.has(updated.notes_id))) {
          // Recreate the provider even if a sidebar refresh already updated the role.
          setEditorVersion(version => version + 1);
          setPermissionNotice({ message: updated.role === 'viewer' ? 'Permission updated. You can now view this note.' : 'Permission updated. You can now edit this note.' });
        } else if (previous && !updated) {
          setPermissionNotice(null);
        }
        pendingAccessChanges.clear();
        dispatchNotes({ type: 'snapshot', notes: result.data }); setLoaded(true);
      }).catch(error => {
        if (controller.signal.aborted || current !== request) return;
        if (pendingAccessChanges.size) {
          // Keep editing paused and retry without requiring dashboard navigation.
          retryTimer = setTimeout(refresh, 2000);
        } else {
          setNotice(error.response?.data?.error || 'Unable to load notes. Check your connection.'); setLoaded(true);
        }
      });
    };
    const refreshAccess = event => {
      pendingAccessChanges.add(event.detail.notesId);
      refresh();
    };
    window.addEventListener('note-access-changed', refreshAccess);
    api.get('/me', { signal: controller.signal }).then(result => setUser(result.data)).catch(error => {
      if (!controller.signal.aborted) setNotice(error.response?.data?.message || 'Unable to load your account. Please sign in again.');
    });
    const socket = io(SERVER_URL, { auth: { token }, autoConnect: false });
    const stopRefresh = subscribeNoteRefresh(socket, refresh, {
      onNoteUpdated: note => dispatchNotes({ type: 'patch', note }),
    });
    socket.connect();
    return () => {
      stopRefresh();
      sessionRenames.clear();
      controller.abort(); socket.disconnect(); clearTimeout(retryTimer);
      window.removeEventListener('note-access-changed', refreshAccess);
    };
  }, [token]);

  const reset = () => {
    localStorage.removeItem('token');
    pendingRenames.current.clear();
    dispatchNotes({ type: 'reset' });
    setToken(null); setUser(null); setCurrentNoteId(null); setSharing(null); setNotice(''); setLoaded(false);
    setPermissionNotice(null);
  };
  useEffect(() => {
    const expire = () => { reset(); setShowAuth(true); };
    window.addEventListener('auth-expired', expire);
    return () => window.removeEventListener('auth-expired', expire);
  }, []);

  const createNote = async () => {
    try {
      const { data } = await api.post('/notes');
      dispatchNotes({ type: 'created', note: data });
      setCurrentNoteId(data.notes_id); setNotice('');
    } catch (error) { setNotice(error.response?.data?.error || 'Unable to create note'); }
  };
  const deleteNote = async (id, event) => {
    event.stopPropagation();
    if (!window.confirm('Delete this note for everyone? This cannot be undone.')) return;
    try {
      await api.delete(`/notes/${id}`);
      dispatchNotes({ type: 'removed', id });
      if (currentNoteId === id) setCurrentNoteId(null);
    } catch (error) { setNotice(error.response?.data?.error || 'Unable to delete note'); }
  };
  const renameTitle = async (id, event) => {
    event.stopPropagation();
    if (pendingRenames.current.has(id)) return;
    const current = notes.find(note => note.notes_id === id);
    if (current?.role !== 'owner') return;
    const title = window.prompt('New title:', current.title)?.trim();
    if (!title || title === current.title) return;
    if (title.length > 255) return setNotice('Title must contain 1–255 characters');
    const operation = {};
    pendingRenames.current.set(id, operation);
    dispatchNotes({ type: 'rename-start', id, title, operation });
    setNotice('');
    try {
      const { data } = await api.put(`/notes/${id}`, { title });
      if (pendingRenames.current.get(id) !== operation) return;
      dispatchNotes({ type: 'rename-success', id, note: data, operation });
    } catch (error) {
      if (pendingRenames.current.get(id) !== operation) return;
      dispatchNotes({ type: 'rename-failed', id, operation });
      setNotice(error.response?.data?.error || 'Unable to confirm the rename. Please check your connection.');
    } finally {
      if (pendingRenames.current.get(id) === operation) pendingRenames.current.delete(id);
    }
  };
  if (!token) return showAuth ? <Auth setToken={setToken} onBack={() => setShowAuth(false)} /> : <Landing onGetStarted={() => setShowAuth(true)} />;

  const shareNote = notes.find(note => note.notes_id === sharing && note.role === 'owner');
  return <div className={`ourpad-app${currentNote ? ' editor-page' : ''}`}>
    {permissionNotice && <div className="permission-toast" role="status">{permissionNotice.message}<button onClick={() => setPermissionNotice(null)} aria-label="Dismiss permission notification">✕</button></div>}
    {notice && <div className="app-notice" role="alert">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message">✕</button></div>}
    {currentNote ? <>
      <nav className="editor-nav" aria-label="Editor navigation"><div className="editor-identity"><Brand /><div className="document-heading"><h1>{currentNote.title}</h1><button className="quiet-button" onClick={() => setCurrentNoteId(null)}>← All notes</button></div></div>
        <div>{currentNote.role === 'owner' && <button className="primary" onClick={() => setSharing(currentNote.notes_id)}>Share page ↗</button>}<button onClick={() => { reset(); setShowAuth(false); }}>Log out</button></div>
      </nav>
      <main className="editor-main"><LazyEditor key={`${currentNote.notes_id}:${currentNote.role}:${editorVersion}`} notesId={currentNote.notes_id} role={currentNote.role} user={user} /></main>
    </> : <>
      {currentNoteId && loaded && <p role="status" className="app-notice">This note was deleted or your access was removed.<button onClick={() => setCurrentNoteId(null)}>Dismiss</button></p>}
      <Dashboard notes={notes} renaming={renaming} user={user} loading={!loaded} onSelectNote={setCurrentNoteId} onCreateNote={createNote} onDeleteNote={deleteNote} renameTitle={renameTitle} onShare={note => setSharing(note.notes_id)} handleLogOut={() => { reset(); setShowAuth(false); }} />
    </>}
    {shareNote && <ShareDialog key={shareNote.notes_id} note={shareNote} onClose={() => setSharing(null)} />}
  </div>;
}
