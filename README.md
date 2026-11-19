# OurPad

Write notes together using separate accounts. OurPad combines a React/TipTap editor, an Express API, PostgreSQL persistence and Yjs live synchronization.

## Write with a friend

1. Both people register an account, including their own email address.
2. Create a note and choose **Share** from its card or editor header.
3. Enter your friend's registered email and choose **Can edit** or **Can view**.
4. Your friend opens the note under **Shared with me**. An open dashboard refreshes automatically.
5. Editors can write simultaneously. Online names, colored cursors and selections show who is present.
6. The owner can change permission or remove access from the Share dialog. Active sessions respond to these changes immediately.

| Action | Owner | Editor | Viewer |
| --- | --- | --- | --- |
| Read shared note / see live updates | Yes | Yes | Yes |
| Edit content | Yes | Yes | No |
| Rename or delete note | Yes | No | No |
| Share / change roles / remove access | Yes | No | No |

Sharing grants access immediately to an existing account. It does not send email invitations. Both people must be able to reach the same running frontend and backend; `localhost` addresses work only on the machine running them. Hosting or LAN configuration is required for separate devices.

## Local setup

Requires Node.js 20.19+ (or 22.12+) and a running PostgreSQL server with a database created for OurPad.

1. Run `npm ci --prefix backend` and `npm ci --prefix frontend`.
2. Copy `backend/.env.example` to `backend/.env` and enter your database credentials and a random JWT secret. Preserve an existing `.env`.
3. For a new database, run `npm run db:init --prefix backend`. For an existing database, run `npm run db:migrate --prefix backend`. The migration adds Yjs storage and the `note_members` table without deleting existing notes.
4. Run `npm start --prefix backend` (or `npm run dev --prefix backend` for automatic restarts).
5. In another terminal run `npm run dev --prefix frontend` and open the Vite URL.

The backend defaults to port 5000 and Vite to 5173. Set `VITE_SERVER_URL` in `frontend/.env` to change the server address; API, Socket.IO and Yjs clients use that same server. Set backend `CLIENT_ORIGINS` to a comma-separated list of allowed frontend origins. Restart development processes after changing environment variables or installing dependencies.

## Data and synchronization

- `notes.user_id` identifies the owner. `note_members` stores editor/viewer grants to other users.
- REST and WebSocket connections enforce access on the server. Viewers can synchronize and publish presence but cannot apply document updates, including updates disguised as initial sync state.
- Sharing changes invalidate active connections and recheck access on reconnect. The server also rechecks permission after asynchronous room loading. Socket.IO refreshes affected users' dashboards after note or membership changes.
- `notes.yjs_state` is the source of truth for editor content. Legacy `content` JSON is imported once when a note first opens with Yjs. REST updates rename notes; content changes go through the collaborative editor.
- Yjs merges simultaneous edits without one full-document save replacing another. Concurrent changes to the same passage can still require human cleanup.
- Saves are debounced by two seconds, serialized, and flushed when the last client disconnects. Failed saves are retried while the process remains running. The “synced” badge indicates WebSocket synchronization, not confirmation of a database commit.
- Editing pauses while disconnected. The provider reconnects and receives missed updates.
- Run one backend instance: active rooms and permission-change notifications are in memory. Multiple replicas require shared coordination.

## Checks

```sh
npm test --prefix backend
node frontend/test/editor-tools.test.js
npm run lint --prefix frontend
npm run build --prefix frontend
```

The 19 backend regression cases use isolated fixtures and cover authentication, owner-only APIs, shared editor access, viewer write rejection, membership events, active revocation, downgrade, deletion, legacy initialization, persistence, awareness, UUID casing and failures. They do not alter your database. Eight isolated editor cases cover formatting, links, text sizes, document structures, lifecycle guards and Yjs serialization.

A Chromium integration check was also completed with three separate accounts against an isolated schema in local PostgreSQL. It verified sharing through the UI, dashboard refresh, concurrent editing, presence/cursors, viewer restrictions, API authorization, reconnect, saved reloads, role changes, revocation and deletion. The temporary schema was removed afterward.

See [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md) for status and limitations. Project actions are recorded in the Git-ignored `WORK_LOG.md` according to `AGENTS.md`.
