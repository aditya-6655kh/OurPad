const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const http = require("http");
const Websocket = require('ws');
const { Server } = require("socket.io");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const morgan = require("morgan");
const db = require("./config/db");
const { events: noteEvents } = require("./services/note-access");
const { setupWSConnection } = require("./yjs-server");

const app = express();
const PORT = process.env.PORT || 5000;
const origins = (process.env.CLIENT_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173").split(",").map(value => value.trim());
const server = http.createServer(app);
const wss = new Websocket.Server({ noServer: true });

// ── Minimal Socket.IO for sidebar refresh events only ────────────────────────
const io = new Server(server, {
  cors: {
    origin: origins,
    methods: ["GET", "POST", "PUT"],
    credentials: true,
  },
});

io.use((socket, next) => {
  const token = socket.handshake.auth.token;

  if (!token) {
    return next(new Error("Authentication error"));
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return next(new Error("Authentication error"));
    }
    socket.user = user;
    next();
  });
});

io.on("connection", (socket) => {
  socket.join(`user:${socket.user.id}`);

});

noteEvents.on('changed', ({ noteId, userIds = [], note }) => {
  for (const id of new Set(userIds)) io.to(`user:${id}`).emit('refresh-sidebar', { noteId, ...(note ? { note } : {}) });
});

// ── WebSocket upgrade for Yjs (y-websocket protocol) ─────────────────────────
server.on('upgrade', (request, socket, head) => {
  // Let Socket.IO handle its own upgrade path
  if (request.url.startsWith('/socket.io')) {
    return;
  }

  let parsedURL;
  try {
    parsedURL = new URL(request.url, 'http://localhost');
  } catch {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }
  const token = parsedURL.searchParams.get('token');

  if (!token) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    request.user = user;

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });
});

wss.on('connection', (ws, req) => {
  setupWSConnection(ws, req);
});

// ── Middlewares ───────────────────────────────────────────────────────────────
app.use(morgan("dev"));
app.use(
  cors({
    origin: origins,
    credentials: true,
  }),
);
app.use(express.json());

// ── Routes ───────────────────────────────────────────────────────────────────
app.use("/api/notes", require("./routes/notes"));
app.use("/api", require("./routes/users"));

// Start only after confirming database connectivity and the Yjs migration.
async function start() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required");
  await db.query("SELECT yjs_state FROM notes LIMIT 0");
  await db.query("SELECT role FROM note_members LIMIT 0");
  server.listen(PORT, () => console.log(`Server is running on port ${PORT}`));
}
if (require.main === module) {
  start().catch(err => {
    console.error("Unable to start server:", err.message);
    process.exit(1);
  });
}
module.exports = { app, server, start };
