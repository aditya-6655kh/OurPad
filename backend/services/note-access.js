const db = require('../config/db');
const { EventEmitter } = require('node:events');
const events = new EventEmitter();
let revision = 0;
events.on('changed', () => { revision++; });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getAccess(noteId, userId) {
  const result = await db.query(`SELECT n.notes_id, n.user_id AS owner_id, u.username,
    CASE WHEN n.user_id=$2 THEN 'owner' ELSE m.role END AS role
    FROM notes n JOIN users u ON u.id=$2
    LEFT JOIN note_members m ON m.note_id=n.notes_id AND m.user_id=$2
    WHERE n.notes_id=$1 AND (n.user_id=$2 OR m.user_id IS NOT NULL)`, [noteId, userId]);
  return result.rows[0] || null;
}
async function audience(noteId) {
  const result = await db.query(`SELECT user_id FROM notes WHERE notes_id=$1
    UNION SELECT user_id FROM note_members WHERE note_id=$1`, [noteId]);
  return result.rows.map(row => row.user_id);
}
module.exports = { getAccess, audience, events, uuid, getRevision: () => revision };
