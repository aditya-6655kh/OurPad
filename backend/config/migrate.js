const fs = require('fs');
const path = require('path');
const db = require('./db');
db.query(['add_yjs_state.sql', 'add_note_members.sql'].map(file =>
  fs.readFileSync(path.join(__dirname, '../migrations', file), 'utf8')).join('\n'))
  .then(() => console.log('Yjs and sharing migrations applied'))
  .catch(err => { console.error(err.message); process.exitCode = 1; })
  .finally(() => db.end());
