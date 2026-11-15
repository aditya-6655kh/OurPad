# OurPad

A React/TipTap notes app with an Express API, PostgreSQL storage, and Yjs live editing. Notes belong to one account; open the same note in multiple tabs or devices signed into that account to edit together. Team invitations and cross-account sharing are not implemented.

## Local setup

Requires Node.js 20.19+ (or 22.12+) and a running PostgreSQL server with a database created for OurPad.

1. Run `npm ci --prefix backend` and `npm ci --prefix frontend`.
2. Copy `backend/.env.example` to `backend/.env` and enter your database credentials and a random JWT secret. Preserve your existing `.env` if already configured.
3. For a new database, run `npm run db:init --prefix backend`. For an existing database, run `npm run db:migrate --prefix backend` to add the Yjs state column without removing existing notes.
4. Run `npm start --prefix backend` (or `npm run dev --prefix backend` for automatic restarts).
5. In another terminal run `npm run dev --prefix frontend` and open the Vite URL.

The API defaults to port 5000, and Vite to port 5173. Set `frontend/.env` using its example to change `VITE_SERVER_URL`; HTTP and WebSocket clients use that same server. Set `CLIENT_ORIGINS` in the backend to a comma-separated list of allowed frontend origins. Restart development processes after changing environment variables.

## Data and synchronization

- JWT-authenticated REST routes handle registration, login, and note creation, listing, renaming, and deletion.
- Yjs WebSocket rooms enforce note ownership and synchronize edits. Socket.IO refreshes the notes list only for other sessions of the same account.
- `notes.yjs_state` is the source of truth for editor content. The old `content` JSON column is imported once when a note first opens with Yjs. Clearing a migrated note does not reimport old content.
- Saves are debounced by two seconds, serialized, and flushed on the last client disconnect. Failed saves are retried while the process remains running. The UI's “synced” badge indicates WebSocket synchronization, not confirmation of a database commit.
- The server keeps active rooms in memory. Run one backend instance; multiple replicas require a shared room coordination layer.

## Checks

```sh
npm test --prefix backend
npm run lint --prefix frontend
npm run build --prefix frontend
```

Backend regression tests use isolated in-memory database fixtures and the real Yjs protocol. They cover access checks, bidirectional updates, persisted reloads, concurrent legacy imports, awareness cleanup, malformed messages, database-load failures, failed-save retries, signup, and login. They do not require or change your database.

For a manual end-to-end check, create an account and note, open that note in two tabs, edit from both, then close and reopen the tabs and confirm content survives. Also check login, rename, and delete. Database initialization or migration must finish before starting the backend.
