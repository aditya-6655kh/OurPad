import { useState, useEffect, useCallback } from "react";
import { io } from "socket.io-client";
import "./App.css";
import Editor from "./components/Editor";
import Sidebar from "./components/Sidebar";
import api from "./api/axios";
import Auth from "./components/Auth";
4;
import Landing from "./pages/Landing";

function App() {
  // 1. FIX: Check localStorage immediately on load so we survive refreshes!
  const [token, setToken] = useState(localStorage.getItem("token"));
  const [showAuth, setShowAuth] = useState(false);

  // 2. FIX: Move socket into state so we can control exactly WHEN it connects
  const [socket, setSocket] = useState(null);

  const [notes, setNotes] = useState([]);
  const [currentNoteId, setCurrentNoteId] = useState(null);

  // Wrap fetchNotes in useCallback so we can safely use it inside useEffect
  const fetchNotes = useCallback(async () => {
    try {
      const res = await api.get("/notes");
      setNotes(res.data);
      if (res.data.length > 0 && !currentNoteId) {
        setCurrentNoteId(res.data[0].notes_id);
      }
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
  }, [currentNoteId]);

  // 3. FIX: Only connect WebSockets and fetch notes IF we have a token
  useEffect(() => {
    if (!token) return; // Stop here if not logged in

    // Fetch notes once we know we are logged in
    fetchNotes();

    // Connect socket WITH the VIP token!
    const newSocket = io("http://localhost:5000", {
      auth: { token: token },
    });

    setSocket(newSocket);

    newSocket.on("connect", () => {
      console.log("Connected to server with ID:", newSocket.id);
    });

    newSocket.on("refresh-sidebar", () => {
      console.log("another user changed the sidebar, refreshing notes list...");
      fetchNotes();
    });

    // Cleanup when component unmounts or token changes
    return () => {
      newSocket.disconnect();
    };
  }, [token, fetchNotes]);

  const createNote = async () => {
    try {
      const res = await api.post("/notes");
      const newNote = res.data;
      setNotes((prev) => [newNote, ...prev]);
      setCurrentNoteId(newNote.notes_id);
      if (socket) socket.emit("sidebar-change");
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

      if (socket) socket.emit("sidebar-change");
    } catch (err) {
      console.error("Error deleting note:", err);
      alert("Failed to delete the note. Please try again.");
    }
  };

  const handleLogOut = () => {
    // 4. FIX: Use the string 'token', not the variable!
    localStorage.removeItem("token");
    setToken(null);
    setNotes([]);
    setCurrentNoteId(null);
    setShowAuth(false);
    if (socket) socket.disconnect(); // Kill the socket connection
  };

  // if (!token) {
  //   return <Auth setToken={setToken} />;
  // }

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

  return (
    <div className="flex h-screen bg-gray-100 font-sans">
      <div className="flex flex-col h-full border-r border-gray-300 shrink-0">
        <div className="bg-gray-50 p-2 border-b border-gray-300 text-right">
          <button
            onClick={handleLogOut}
            className="text-sm text-red-600 hover:underline font-bold px-2"
          >
            Logout
          </button>
        </div>
        <Sidebar
          notes={notes}
          currentNoteId={currentNoteId}
          onSelectNote={setCurrentNoteId}
          onCreateNote={createNote}
          onDeleteNote={deleteNote}
        />
      </div>

      <div className="flex-1 p-8 overflow-y-auto">
        <div className="max-w-4xl mx-auto">
          {currentNoteId && socket ? (
            <Editor
              key={currentNoteId}
              socket={socket}
              notesId={currentNoteId}
            />
          ) : (
            <div className="text-center text-gray-500 mt-20">
              Select a note or create a new one to start writing!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
