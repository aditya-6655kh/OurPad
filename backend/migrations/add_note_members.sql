CREATE TABLE IF NOT EXISTS note_members (
  note_id UUID NOT NULL REFERENCES notes(notes_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (note_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_note_members_user_id ON note_members(user_id);
