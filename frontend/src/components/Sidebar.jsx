export default function Sidebar({
  notes = [],
  currentNoteId,
  onSelectNote,
  onCreateNote,
  onDeleteNote,
}) {
  // console.log(
  //   "Rendering Sidebar with notes:",
  //   notes,
  //   "currentNoteId:",
  //   currentNoteId,
  // );

  return (
    <div className="w-64 bg-gray-50 border-r border-gray-300 h-screen p-4 flex-col shrink-0">
      <button
        onClick={onCreateNote}
        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-md mb-6 transition-colors shadow-sm"
      >
        + New Note
      </button>

      <div className="flex-1 overflow-y-auto space-y-2">
        {notes.length === 0 ? (
          <p className="text-gray-500 text-sm text-center">No notes yet.</p>
        ) : (
          notes.map((note, index) => {
            // ADDED AN EXPLICIT RETURN HERE!
            return (
              <div
                key={note?.notes_id || index}
                onClick={() => onSelectNote(note?.notes_id)}
                className={`p-3 rounded-md cursor-pointer transition-colors shadow-sm border ${
                  currentNoteId === note?.notes_id
                    ? "bg-blue-50 border-blue-400"
                    : "bg-white border-gray-200 hover:border-gray-300"
                }`}
              >
                <p className="font-bold text-black truncate text-base">
                  {note?.title ? note.title : "Untitled Note"}
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  ID: {note?.notes_id?.substring(0, 6)}...
                </p>

                {/* Delete button */}
                <button
                  onClick={(e) => onDeleteNote(note?.notes_id, e)}
                  className="text-gray-400 hover:text-gray-500 transitions-colors ml-2 p-2"
                  name="delete button"
                >
                  Delete
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
