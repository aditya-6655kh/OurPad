const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const db = require("./config/db");
const app = express();
const jwt = require("jsonwebtoken");
const morgan = require("morgan");

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
    methods: ["GET", "POST", "PUT"],
    credentials: true,
  },
});

//middlewares
app.use(morgan("dev"));
app.use(
  cors({
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true,
  }),
);
app.use(express.json());

//routes
app.use("/api/notes", require("./routes/notes"));
app.use("/api", require("./routes/users"));

// middleware for socket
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
  console.log(`User connected: ${socket.id}`);

  socket.on("join-note", (noteId) => {
    socket.rooms.forEach((room) => {
      if (room !== socket.id) socket.leave(room);
    });

    socket.join(noteId);
    console.log(`User ${socket.id} joined note ${noteId}`);
  });

  socket.on("send-changes", (note) => {
    socket.to(note.noteId).emit("receive-changes", note.content);
  });

  socket.on("sidebar-change", (note) => {
    socket.broadcast.emit("refresh-sidebar", note);
  });

  socket.on("disconnect", () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

db.query("select now()", (err, res) => {
  if (err) {
    console.error("Error connecting to database:", err);
    process.exit(1);
  } else {
    console.log("Database connected successfully");
  }
});

server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
