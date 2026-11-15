-- Add a BYTEA column to store the Yjs binary document state.
-- This is used by the Yjs WebSocket server for persistence.
-- Run this once against your PostgreSQL database:
--   psql -d <your_database> -f backend/migrations/add_yjs_state.sql

ALTER TABLE notes ADD COLUMN IF NOT EXISTS yjs_state BYTEA;
