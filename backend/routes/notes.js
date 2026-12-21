const router = require('express').Router();
const db = require('../config/db');
const auth = require('../middleware/auth');
const { getAccess, audience, events, uuid } = require('../services/note-access');

router.use(auth);
router.param('id', (req, res, next, id) => {
  if (!uuid.test(id)) return res.status(400).json({ error: 'Invalid note ID' });
  next();
});
async function owner(req, res, next) {
  try {
    const access = await getAccess(req.params.id, req.user.id);
    if (!access) return res.status(404).json({ error: 'Note not found' });
    if (access.role !== 'owner') return res.status(403).json({ error: 'Only the owner can manage this note' });
    next();
  } catch (error) { next(error); }
}
async function changed(noteId, extra = {}) {
  events.emit('changed', { noteId, userIds: await audience(noteId), ...extra });
}
router.post('/', async (req, res, next) => {
  try {
    const result = await db.query(`INSERT INTO notes (user_id, title, content) VALUES ($1, $2, $3)
      RETURNING notes_id, user_id, title, created_at, updated_at`, [req.user.id, 'Untitled Note', {}]);
    await changed(result.rows[0].notes_id);
    res.status(201).json({ ...result.rows[0], role: 'owner' });
  } catch (error) { next(error); }
});
router.get('/', async (req, res, next) => {
  try {
    const result = await db.query(`SELECT n.notes_id, n.user_id, n.title, n.created_at, n.updated_at,
      to_char(n.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.US') AS metadata_version,
      u.username AS owner_name, CASE WHEN n.user_id=$1 THEN 'owner' ELSE m.role END AS role
      FROM notes n JOIN users u ON u.id=n.user_id
      LEFT JOIN note_members m ON m.note_id=n.notes_id AND m.user_id=$1
      WHERE n.user_id=$1 OR m.user_id IS NOT NULL ORDER BY n.updated_at DESC`, [req.user.id]);
    res.json(result.rows);
  } catch (error) { next(error); }
});
router.get('/:id', async (req, res, next) => {
  try {
    const access = await getAccess(req.params.id, req.user.id);
    if (!access) return res.status(404).json({ error: 'Note not found' });
    const result = await db.query('SELECT notes_id, user_id, title, created_at, updated_at FROM notes WHERE notes_id=$1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Note not found' });
    res.json({ ...result.rows[0], role: access.role });
  } catch (error) { next(error); }
});
router.put('/:id', async (req, res, next) => {
  try {
    const { title, content } = req.body || {};
    if (content !== undefined) return res.status(400).json({ error: 'Edit note content through the collaborative editor' });
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 255) {
      return res.status(400).json({ error: 'Title must contain 1–255 characters' });
    }
    // Ownership is enforced by the write itself. Return recipients in the same
    // round trip so a committed rename never depends on a later audience query.
    const result = await db.query(`WITH renamed AS (
      UPDATE notes SET title=$1,
        updated_at=GREATEST(clock_timestamp()::timestamp, updated_at + interval '1 microsecond')
      WHERE notes_id=$2 AND user_id=$3 RETURNING notes_id, user_id, title, updated_at
    ) SELECT notes_id, title, updated_at,
      to_char(updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.US') AS metadata_version,
      ARRAY[user_id] || ARRAY(SELECT m.user_id FROM note_members m WHERE m.note_id=renamed.notes_id) AS user_ids
      FROM renamed`, [title.trim(), req.params.id, req.user.id]);
    if (!result.rows.length) {
      const access = await getAccess(req.params.id, req.user.id);
      return res.status(access ? 403 : 404).json({ error: access ? 'Only the owner can manage this note' : 'Note not found' });
    }
    const { user_ids: userIds, ...note } = result.rows[0];
    events.emit('changed', { noteId: note.notes_id, userIds, note });
    res.json(note);
  } catch (error) { next(error); }
});
router.delete('/:id', owner, async (req, res, next) => {
  try {
    const userIds = await audience(req.params.id);
    await db.query('DELETE FROM notes WHERE notes_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    events.emit('changed', { noteId: req.params.id, userIds, deleted: true });
    res.json({ message: 'Note deleted' });
  } catch (error) { next(error); }
});
router.get('/:id/members', owner, async (req, res, next) => {
  try {
    const result = await db.query(`SELECT m.user_id, m.role, u.username, u.email FROM note_members m
      JOIN users u ON u.id=m.user_id WHERE m.note_id=$1 ORDER BY u.username`, [req.params.id]);
    res.json(result.rows);
  } catch (error) { next(error); }
});
router.post('/:id/members', owner, async (req, res, next) => {
  try {
    const { email, role } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || !['editor', 'viewer'].includes(role)) {
      return res.status(400).json({ error: 'Enter a registered email and choose editor or viewer' });
    }
    const users = await db.query('SELECT id, username, email FROM users WHERE lower(email)=lower($1)', [email.trim()]);
    if (!users.rows.length) return res.status(404).json({ error: 'No account with that email. Ask your friend to register first.' });
    if (users.rows.length > 1) return res.status(409).json({ error: 'That email matches multiple accounts. Use a unique account email.' });
    const user = users.rows[0];
    if (user.id === req.user.id) return res.status(400).json({ error: 'You already own this note' });
    const previous = await getAccess(req.params.id, user.id);
    await db.query(`INSERT INTO note_members (note_id, user_id, role) VALUES ($1, $2, $3)
      ON CONFLICT (note_id, user_id) DO UPDATE SET role=EXCLUDED.role`, [req.params.id, user.id, role]);
    // Invalidate active sockets immediately after the membership commit.
    events.emit('changed', { noteId: req.params.id, accessUserId: previous?.role === role ? undefined : user.id, userIds: [req.user.id, user.id] });
    res.json({ user_id: user.id, username: user.username, email: user.email, role });
  } catch (error) { next(error); }
});
router.delete('/:id/members/:userId', owner, async (req, res, next) => {
  try {
    if (!uuid.test(req.params.userId)) return res.status(400).json({ error: 'Invalid user ID' });
    await db.query('DELETE FROM note_members WHERE note_id=$1 AND user_id=$2', [req.params.id, req.params.userId]);
    events.emit('changed', { noteId: req.params.id, accessUserId: req.params.userId, userIds: [req.user.id, req.params.userId] });
    res.json({ message: 'Access removed' });
  } catch (error) { next(error); }
});
router.use((error, req, res, next) => {
  console.error('Notes request failed:', error.message);
  res.status(500).json({ error: 'Unable to update notes. Please try again.' });
});
module.exports = router;
