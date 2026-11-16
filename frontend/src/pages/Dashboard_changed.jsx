export default function Dashboard({ notes, onSelectNote, onCreateNote, onDeleteNote, handleLogOut, renameTitle, onShare, user, loading }) {
  const sections = [
    { title: 'My notes', items: notes.filter(note => note.role === 'owner') },
    { title: 'Shared with me', items: notes.filter(note => note.role !== 'owner') },
  ];
  return <main className="notes-dashboard">
    <header className="dashboard-heading">
      <div><h1>OurPad<span>.</span></h1><p>{user ? `Welcome, ${user.username}` : 'Your shared writing space'}</p></div>
      <div className="dashboard-actions"><button className="primary" onClick={onCreateNote}>+ New note</button><button onClick={handleLogOut}>Logout</button></div>
    </header>
    {loading ? <p role="status">Loading your notes…</p> : sections.map(section => <section key={section.title} className="notes-section">
      <h2>{section.title} <small>{section.items.length}</small></h2>
      {!section.items.length ? <p className="empty-notes">{section.title === 'My notes' ? 'Create a note and invite a friend to write with you.' : 'Notes your friends share with your registered email will appear here.'}</p> :
        <div className="notes-grid">{section.items.map(note => <article className="note-card" key={note.notes_id}>
          <button className="note-open" onClick={() => onSelectNote(note.notes_id)}><h3>{note.title}</h3><span>{note.role === 'owner' ? 'Owned by you' : `Shared by ${note.owner_name} · ${note.role === 'editor' ? 'Can edit' : 'View only'}`}</span></button>
          {note.role === 'owner' && <div className="note-actions">
            <button onClick={() => onShare(note)}>Share</button>
            <button onClick={event => renameTitle(note.notes_id, event)}>Rename</button>
            <button onClick={event => onDeleteNote(note.notes_id, event)}>Delete</button>
          </div>}
        </article>)}</div>}
    </section>)}
  </main>;
}
