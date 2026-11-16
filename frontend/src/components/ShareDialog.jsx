import { useEffect, useRef, useState } from 'react';
import api from '../api/axios';

export default function ShareDialog({ note, onClose }) {
  const dialog = useRef(null);
  const [members, setMembers] = useState([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('editor');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    dialog.current.showModal();
    const controller = new AbortController();
    api.get(`/notes/${note.notes_id}/members`, { signal: controller.signal })
      .then(result => setMembers(result.data))
      .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.error || 'Unable to load sharing settings'); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [note.notes_id]);

  const save = async (memberEmail, memberRole) => {
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await api.post(`/notes/${note.notes_id}/members`, { email: memberEmail, role: memberRole });
      setMembers(prev => [...prev.filter(member => member.user_id !== result.data.user_id), result.data]);
      setEmail('');
      setMessage(`Access saved for ${result.data.username}.`);
    } catch (err) { setError(err.response?.data?.error || 'Unable to share note'); }
    finally { setBusy(false); }
  };
  const remove = async member => {
    setBusy(true); setError(''); setMessage('');
    try {
      await api.delete(`/notes/${note.notes_id}/members/${member.user_id}`);
      setMembers(prev => prev.filter(item => item.user_id !== member.user_id));
      setMessage(`Access removed for ${member.username}.`);
    } catch (err) { setError(err.response?.data?.error || 'Unable to remove access'); }
    finally { setBusy(false); }
  };
  return <dialog ref={dialog} className="share-dialog" aria-labelledby="share-title" onCancel={onClose}>
    <div className="share-heading"><h2 id="share-title">Share “{note.title}”</h2><button onClick={onClose} aria-label="Close sharing">✕</button></div>
    <p>Your friend needs an OurPad account. Editors can write together; viewers can only read. You control renaming, deletion and sharing.</p>
    <form onSubmit={event => { event.preventDefault(); save(email, role); }} className="share-form">
      <label htmlFor="share-email">Friend’s registered email</label>
      <input id="share-email" type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="friend@example.com" />
      <div className="share-controls">
        <select aria-label="Permission" value={role} onChange={event => setRole(event.target.value)}><option value="editor">Can edit</option><option value="viewer">Can view</option></select>
        <button className="primary" disabled={busy}>Share note</button>
      </div>
    </form>
    {error && <p role="alert" className="share-error">{error}</p>}
    {message && <p role="status">{message}</p>}
    <h3>People with access</h3>
    {busy && <p role="status">Updating sharing…</p>}
    {!busy && !members.length && <p>Only you have access.</p>}
    <ul className="member-list">{members.map(member => <li key={member.user_id}>
      <div><strong>{member.username}</strong><small>{member.email}</small></div>
      <select aria-label={`Permission for ${member.username}`} disabled={busy} value={member.role} onChange={event => save(member.email, event.target.value)}>
        <option value="editor">Can edit</option><option value="viewer">Can view</option>
      </select>
      <button disabled={busy} onClick={() => remove(member)} aria-label={`Remove ${member.username}`}>Remove</button>
    </li>)}</ul>
  </dialog>;
}
