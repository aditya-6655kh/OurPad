const fs = require('fs');
const path = require('path');
const db = require('./db');
db.query(fs.readFileSync(path.join(__dirname, '../migrations/add_yjs_state.sql'), 'utf8'))
  .then(() => console.log('Yjs migration applied'))
  .catch(err => { console.error(err.message); process.exitCode = 1; })
  .finally(() => db.end());
