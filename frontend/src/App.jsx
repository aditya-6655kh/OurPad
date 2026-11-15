import { useState, useEffect, useCallback, useRef } from "react";
import { io } from "socket.io-client";
import "./App.css";
import Editor from "./components/Editor";
import api from "./api/axios";
import { SERVER_URL } from "./api/config";
import Auth from "./components/Auth";
import Landing from "./pages/Landing";
import Dashboard_changed from "./pages/Dashboard_changed";

function App() {
  const [token, setToken] = useState(localStorage.getItem("token"));
  const [showAuth, setShowAuth] = useState(false);

  const [notes, setNotes] = useState([]);
  const [currentNoteId, setCurrentNoteId] = useState(null);

  // ── Minimal Socket.IO — sidebar refresh only ──────────────────────────────
  const socketRef = useRef(null);

  const fetchNotes = useCallback(async () => {
    try {
      const res = await api.get("/notes");
      setNotes(res.data);
    } catch (err) {
      if (err.response) {
        console.error("Server error:", err.response.status, err.response.data);
      } else {
        console.error(
          "Network/CORS error - is your backend running?",
          err.message,
        );
      }
    }
  }, []);

  useEffect(() => {
    if (!token) return;

    const initialFetch = setTimeout(fetchNotes, 0);

    // Connect Socket.IO — used ONLY for sidebar refresh events
    const newSocket = io(SERVER_URL, {
      auth: { token: token },
    });

    socketRef.current = newSocket;

    newSocket.on("refresh-sidebar", fetchNotes);

    return () => {
      clearTimeout(initialFetch);
      newSocket.disconnect();
      socketRef.current = null;
    };
  }, [token, fetchNotes]);

  const createNote = async () => {
    try {
      const res = await api.post("/notes");
      const newNote = res.data;
      setNotes((prev) => [newNote, ...prev]);
      setCurrentNoteId(newNote.notes_id);
      socketRef.current?.emit("sidebar-change");
    } catch (err) {
      console.error("Error creating note:", err);
    }
  };

  const deleteNote = async (id, e) => {
    e.stopPropagation();

    if (
      !window.confirm(
        "Are you sure you want to delete this note? This action cannot be undone.",
      )
    ) {
      return;
    }

    try {
      await api.delete(`/notes/${id}`);
      setNotes((prev) => prev.filter((note) => note.notes_id !== id));
      if (currentNoteId === id) setCurrentNoteId(null);
      socketRef.current?.emit("sidebar-change");
    } catch (err) {
      console.error("Error deleting note:", err);
    }
  };

  const renameTitle = async (id, e) => {
    e.stopPropagation();
    const newTitle = prompt("Enter new title:");
    if (!newTitle) return;
    try {
      await api.put(`/notes/${id}`, { title: newTitle });
      setNotes((prev) =>
        prev.map((note) =>
          note.notes_id === id ? { ...note, title: newTitle } : note,
        ),
      );
      socketRef.current?.emit("sidebar-change");
    } catch (err) {
      console.error("Error renaming note:", err);
    }
  };

  const handleLogOut = () => {
    localStorage.removeItem("token");
    setToken(null);
    setNotes([]);
    setCurrentNoteId(null);
    setShowAuth(false);
    socketRef.current?.disconnect();
  };

  useEffect(() => {
    const expire = () => {
      setToken(null);
      setNotes([]);
      setCurrentNoteId(null);
      setShowAuth(true);
    };
    window.addEventListener("auth-expired", expire);
    return () => window.removeEventListener("auth-expired", expire);
  }, []);

  if (!token) {
    if (showAuth) {
      return (
        <div className="relative">
          <button
            className="absolute top-4 right-4 text-gray-500 hover:text-gray-800 font-medium"
            onClick={() => setShowAuth(false)}
          >
            Back To Home
          </button>
          <Auth setToken={setToken} />
        </div>
      );
    }

    return <Landing onGetStarted={() => setShowAuth(true)} />;
  }

  if (!currentNoteId) {
    return (
      <Dashboard_changed
        notes={notes}
        onSelectNote={setCurrentNoteId}
        onCreateNote={createNote}
        onDeleteNote={deleteNote}
        handleLogOut={handleLogOut}
        renameTitle={renameTitle}
      />
    );
  }

  return (
  <div style={{
    background: "linear-gradient(135deg, #0f0f0f 0%, #161616 50%, #1a1a1a 100%)",
    minHeight: "100vh",
    fontFamily: "'DM Sans', sans-serif",
  }}>
    {/* Navbar */}
    <div style={{
      background: "rgba(255,255,255,0.03)",
      borderBottom: "0.5px solid rgba(255,255,255,0.08)",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "12px 24px",
    }}>
      <button
        onClick={() => setCurrentNoteId(null)}
        style={{
          background: "transparent",
          border: "0.5px solid rgba(255,255,255,0.1)",
          color: "#6b6662",
          fontFamily: "'DM Sans', sans-serif",
          fontSize: "13px",
          fontWeight: 500,
          padding: "7px 14px",
          borderRadius: "8px",
          cursor: "pointer",
        }}
        onMouseEnter={(e) => { e.target.style.color = "#e8e3dc"; e.target.style.borderColor = "rgba(255,255,255,0.2)"; }}
        onMouseLeave={(e) => { e.target.style.color = "#6b6662"; e.target.style.borderColor = "rgba(255,255,255,0.1)"; }}
      >
        ← Back to Dashboard
      </button>
      <button
        onClick={handleLogOut}
        style={{
          background: "transparent",
          border: "none",
          color: "#6b6662",
          fontFamily: "'DM Sans', sans-serif",
          fontSize: "13px",
          fontWeight: 500,
          padding: "7px 14px",
          borderRadius: "8px",
          cursor: "pointer",
        }}
        onMouseEnter={(e) => { e.target.style.color = "#ef4444"; }}
        onMouseLeave={(e) => { e.target.style.color = "#6b6662"; }}
      >
        Logout
      </button>
    </div>

    {/* Editor area — no socket prop needed, Yjs handles sync internally */}
    <div style={{ padding: "32px", overflowY: "auto" }}>
      <div style={{ maxWidth: "860px", margin: "0 auto" }}>
        <Editor
          key={currentNoteId}
          notesId={currentNoteId}
        />
      </div>
    </div>
  </div>
  );
}

export default App;
