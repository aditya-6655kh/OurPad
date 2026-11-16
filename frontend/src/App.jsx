import { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import './App.css';
import './sharing.css';
import Editor from './components/Editor';
import ShareDialog from './components/ShareDialog';
import api from './api/axios';
import { SERVER_URL } from './api/config';
import Auth from './components/Auth';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard_changed';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [showAuth, setShowAuth] = useState(false);
  const [user, setUser] = useState(null);
  const [notes, setNotes] = useState([]);
  const [currentNoteId, setCurrentNoteId] = useState(null);
  const [sharing, setSharing] = useState(null);
  const [notice, setNotice] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let request = 0;
    const refresh = () => {
      const current = ++request;
      api.get('/notes', { signal: controller.signal }).then(result => {
        if (current === request) { setNotes(result.data); setLoaded(true); }
      }).catch(error => {
        if (!controller.signal.aborted) { setNotice(error.response?.data?.error || 'Unable to load notes. Check your connection.'); setLoaded(true); }
      });
    };
    refresh();
    api.get('/me', { signal: controller.signal }).then(result => setUser(result.data)).catch(error => {
      if (!controller.signal.aborted) setNotice(error.response?.data?.message || 'Unable to load your account. Please sign in again.');
    });
    const socket = io(SERVER_URL, { auth: { token } });
    socket.on('refresh-sidebar', refresh);
    socket.on('connect', refresh); // Recover changes missed while disconnected.
    return () => { controller.abort(); socket.disconnect(); };
  }, [token]);

  const reset = () => {
    localStorage.removeItem('token');
    setToken(null); setUser(null); setNotes([]); setCurrentNoteId(null); setSharing(null); setNotice(''); setLoaded(false);
  };
  useEffect(() => {
    const expire = () => { reset(); setShowAuth(true); };
    window.addEventListener('auth-expired', expire);
    return () => window.removeEventListener('auth-expired', expire);
  }, []);

  const createNote = async () => {
    try {
      const { data } = await api.post('/notes');
      setNotes(prev => [data, ...prev.filter(note => note.notes_id !== data.notes_id)]);
      setCurrentNoteId(data.notes_id); setNotice('');
    } catch (error) { setNotice(error.response?.data?.error || 'Unable to create note'); }
  };
  const deleteNote = async (id, event) => {
    event.stopPropagation();
    if (!window.confirm('Delete this note for everyone? This cannot be undone.')) return;
    try {
      await api.delete(`/notes/${id}`);
      setNotes(prev => prev.filter(note => note.notes_id !== id));
      if (currentNoteId === id) setCurrentNoteId(null);
    } catch (error) { setNotice(error.response?.data?.error || 'Unable to delete note'); }
  };
  const renameTitle = async (id, event) => {
    event.stopPropagation();
    const title = window.prompt('New title:');
    if (!title?.trim()) return;
    try {
      const { data } = await api.put(`/notes/${id}`, { title });
      setNotes(prev => prev.map(note => note.notes_id === id ? { ...note, title: data.title } : note));
    } catch (error) { setNotice(error.response?.data?.error || 'Unable to rename note'); }
  };
  if (!token) return showAuth ? <div className="relative">
    <button className="absolute top-4 right-4" onClick={() => setShowAuth(false)}>Back to home</button><Auth setToken={setToken} />
  </div> : <Landing onGetStarted={() => setShowAuth(true)} />;

  const currentNote = notes.find(note => note.notes_id === currentNoteId);
  const shareNote = notes.find(note => note.notes_id === sharing && note.role === 'owner');
  return <div className="ourpad-app">
    {notice && <div className="app-notice" role="alert">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message">✕</button></div>}
    {currentNote ? <>
      <nav className="editor-nav"><button onClick={() => setCurrentNoteId(null)}>← Back to dashboard</button><strong>{currentNote.title}</strong>
        <div>{currentNote.role === 'owner' && <button className="primary" onClick={() => setSharing(currentNote.notes_id)}>Share</button>}<button onClick={() => { reset(); setShowAuth(false); }}>Logout</button></div>
      </nav>
      <main className="editor-main"><Editor key={`${currentNote.notes_id}:${currentNote.role}`} notesId={currentNote.notes_id} role={currentNote.role} user={user} /></main>
    </> : <>
      {currentNoteId && loaded && <p role="status" className="app-notice">This note was deleted or your access was removed.<button onClick={() => setCurrentNoteId(null)}>Dismiss</button></p>}
      <Dashboard notes={notes} user={user} loading={!loaded} onSelectNote={setCurrentNoteId} onCreateNote={createNote} onDeleteNote={deleteNote} renameTitle={renameTitle} onShare={note => setSharing(note.notes_id)} handleLogOut={() => { reset(); setShowAuth(false); }} />
    </>}
    {shareNote && <ShareDialog key={shareNote.notes_id} note={shareNote} onClose={() => setSharing(null)} />}
  </div>;
}
