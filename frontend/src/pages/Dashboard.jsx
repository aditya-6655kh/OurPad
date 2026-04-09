import React from "react";
import api from "../api/axios";

export default function Dashboard({
  notes,
  onSelectNote,
  onCreateNote,
  onDeleteNote,
  handleLogOut,
  renameTitle,
}) {
  return (
    <div className="min-h-screen bg-gray-100 font-sans p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800">My Notes</h1>
          <div className="flex gap-4">
            <button
              onClick={onCreateNote}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-md transition-colors shadow-sm"
            >
              + New Note
            </button>
            <button
              onClick={handleLogOut}
              className="bg-white border border-gray-300 hover:bg-gray-50 text-red-600 font-bold py-2 px-6 rounded-md transition-colors shadow-sm"
            >
              Logout
            </button>
          </div>
        </div>

        {notes.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-lg border border-gray-200 shadow-sm">
            <h2 className="text-xl text-gray-500 mb-4">No notes yet.</h2>
            <button
              onClick={onCreateNote}
              className="text-blue-600 hover:underline font-medium"
            >
              Create your first note
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {notes.map((note) => (
              <div
                key={note.notes_id}
                onClick={() => onSelectNote(note.notes_id)}
                className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer flex flex-col h-48 group"
              >
                <div className="flex-1">
                  <h3 className="font-bold text-gray-900 text-lg mb-2 truncate">
                    {note.title || "Untitled Note"}
                  </h3>
                  <p className="text-xs text-gray-400 mb-4">
                    ID: {note.notes_id.substring(0, 8)}
                  </p>
                  {/* You could add a small preview of the note content here later */}
                </div>
                <div className="flex justify-end pt-4 border-t border-gray-100">
                  <button
                    onClick={(e) => renameTitle(note.notes_id, e)}
                    className="text-gray-400 hover:text-blue-500 transition-colors text-sm font-medium px-2 py-1 rounded hover:bg-blue-50 opacity-0 group-hover:opacity-100"
                  >
                    Rename title
                  </button>
                  <button
                    onClick={(e) => onDeleteNote(note.notes_id, e)}
                    className="text-gray-400 hover:text-red-500 transition-colors text-sm font-medium px-2 py-1 rounded hover:bg-red-50 opacity-0 group-hover:opacity-100"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
