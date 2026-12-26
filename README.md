# OurPad

Write notes together using separate accounts. OurPad combines a React/TipTap editor, an Express API, PostgreSQL persistence and Yjs live synchronization.

## Write with a friend

1. Both people register an account, including their own email address.
2. Create a note and choose **Share** from its card or editor header.
3. Enter your friend's registered email and choose **Can edit** or **Can view**.
4. Your friend opens the note under **Shared with me**. An open dashboard refreshes automatically.
5. Editors can write simultaneously. Online names, colored cursors and selections show who is present.
   - **Code blocks** (toolbar → **Code block**) highlight syntax for 15 languages plus plain text. Everyone sees the language chosen in the block's header, Tab indents inside the block, and **Copy** puts the code on the clipboard (viewers can copy too). Code is not run.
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

Ten failed sign-ins for the same username from the same address block further attempts for 15 minutes. Counts are kept in memory and reset on restart. Behind a reverse proxy, set backend `TRUST_PROXY` to the number of proxies so real client addresses are used; without it the proxy's address is used, so one person's failures can block that username for others.

## Data and synchronization

- `notes.user_id` identifies the owner. `note_members` stores editor/viewer grants to other users.
- REST and WebSocket connections enforce access on the server. Viewers can synchronize and publish presence but cannot apply document updates, including updates disguised as initial sync state.
- Renames show the new title immediately with a Saving indicator. Failed requests restore the latest confirmed title and show an error. The owner-only save returns metadata and notification recipients in one database round trip; connected dashboards apply title patches without refetching their notes lists. Metadata versions preserve newer titles when responses/events arrive out of order.
- Sharing changes invalidate active connections and recheck access on reconnect. The server also rechecks permission after asynchronous room loading. Socket.IO refreshes affected users' dashboards after note or membership changes.
- `notes.yjs_state` is the source of truth for editor content. Legacy `content` JSON is imported once when a note first opens with Yjs. REST updates rename notes; content changes go through the collaborative editor.
- Yjs merges simultaneous edits without one full-document save replacing another. Concurrent changes to the same passage can still require human cleanup.
- Saves are debounced by two seconds, serialized, and flushed when the last client disconnects. Failed saves are retried while the process remains running. On `SIGTERM` or `SIGINT` (a deploy or Ctrl+C) the server disconnects clients and saves pending edits, retrying for up to 8 seconds; a crash or forced kill can still lose the last moments of unsaved edits. The “synced” badge indicates WebSocket synchronization, not confirmation of a database commit.
- After saving, closed documents stay in server memory for up to 60 seconds, with at most 20 clean idle rooms retained. Reopening reuses content but still checks current access. Deleted notes are purged, and the oldest idle room is evicted when capacity is reached. Active rooms and unsaved edits awaiting retry are excluded from this limit; the limit counts documents, not bytes.
- Optional backend settings `YJS_IDLE_ROOM_TTL_MS` and `YJS_MAX_IDLE_ROOMS` adjust retention; setting either to `0` disables it. Defaults work without configuration changes or a migration. Restart the backend after changing them. This cache is lost on process restart and does not eliminate hosting/database cold starts.
- The dashboard fetches its initial notes list after Socket.IO connects, then refreshes on change events and reconnects. If connection fails or takes over 1.5 seconds, HTTP loads the list independently; a later connection revalidates changes potentially missed during the gap.
- Editing pauses while disconnected. The provider reconnects and receives missed updates.
- Run one backend instance: active rooms and permission-change notifications are in memory. Multiple replicas require shared coordination.

## Checks

```sh
npm test --prefix backend
npm test --prefix frontend
npm run lint --prefix frontend
npm run build --prefix frontend
npm run check:size --prefix frontend   # builds, then fails if first-load JS exceeds its budget
```

The 31 backend regression cases use isolated fixtures and cover authentication, sign-in limits, JSON error responses, saving on shutdown, owner-only APIs, shared editor access, viewer write rejection, membership events, active revocation, downgrade, deletion, legacy initialization, persistence, awareness, UUID casing, idle-room reuse/expiry/capacity, pending admission, one-query renames, rename authorization/notifications and failures. They do not alter your database. Eight isolated editor cases cover formatting, links, text sizes, document structures, lifecycle guards and Yjs serialization. Five refresh checks cover startup request counts, reconnects/events, HTTP fallback, direct title patches and cleanup. Seven note-state checks cover optimistic updates/rollback, stale responses, permissions, deletion/logout and updates arriving before the initial snapshot.

A Chromium integration check was also completed with three separate accounts against an isolated schema in local PostgreSQL. It verified sharing through the UI, dashboard refresh, concurrent editing, presence/cursors, viewer restrictions, API authorization, reconnect, saved reloads, role changes, revocation and deletion. The temporary schema was removed afterward.

See [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md) for status and limitations. Project actions are recorded in the Git-ignored `WORK_LOG.md` according to `AGENTS.md`.
