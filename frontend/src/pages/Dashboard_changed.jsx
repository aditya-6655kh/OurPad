import React from "react";

export default function Dashboard_changed({
  notes,
  onSelectNote,
  onCreateNote,
  onDeleteNote,
  handleLogOut,
  renameTitle,
}) {
  return (
  <div
    className="dash-root"
    style={{
      background: "linear-gradient(135deg, #0f0f0f 0%, #161616 50%, #1a1a1a 100%)",
      minHeight: "100vh",
      fontFamily: "'DM Sans', sans-serif",
      padding: "32px",
    }}
  >
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&display=swap');

      .note-card::before {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: 12px;
        opacity: 0;
        background: radial-gradient(circle at top left, rgba(217,119,6,0.08), transparent 70%);
        transition: opacity 0.2s;
        pointer-events: none;
      }
      .note-card:hover::before { opacity: 1; }
      .note-card:hover .card-actions { opacity: 1; }
      .card-actions { opacity: 0; transition: opacity 0.15s; }
    `}</style>

        <div className="max-w-6xl mx-auto">

          {/* Header */}
          <div className="flex justify-between items-center mb-8">
            <h1
              className="text-2xl font-semibold tracking-tight"
              style={{ color: "#f0ece6", letterSpacing: "-0.3px" }}
            >
              My{" "}
              <span style={{ color: "#d97706" }}>Notes</span>
            </h1>
            <div className="flex gap-2">
              <button
                onClick={onCreateNote}
                style={{
                  background: "#d97706",
                  color: "#0f0f0f",
                  border: "none",
                  fontFamily: "'DM Sans', sans-serif",
                  fontWeight: 600,
                  fontSize: "13px",
                  padding: "9px 18px",
                  borderRadius: "8px",
                  cursor: "pointer",
                  transition: "background 0.15s",
                }}
                onMouseEnter={(e) => (e.target.style.background = "#f59e0b")}
                onMouseLeave={(e) => (e.target.style.background = "#d97706")}
              >
                + New Note
              </button>
              <button
                onClick={handleLogOut}
                style={{
                  background: "transparent",
                  color: "#6b6662",
                  border: "0.5px solid rgba(255,255,255,0.1)",
                  fontFamily: "'DM Sans', sans-serif",
                  fontWeight: 500,
                  fontSize: "13px",
                  padding: "9px 18px",
                  borderRadius: "8px",
                  cursor: "pointer",
                  transition: "all 0.15s",
                }}
                onMouseEnter={(e) => {
                  e.target.style.color = "#e8e3dc";
                  e.target.style.borderColor = "rgba(255,255,255,0.2)";
                }}
                onMouseLeave={(e) => {
                  e.target.style.color = "#6b6662";
                  e.target.style.borderColor = "rgba(255,255,255,0.1)";
                }}
              >
                Logout
              </button>
            </div>
          </div>

          {/* Section label */}
          {notes.length > 0 && (
            <p
              style={{
                fontSize: "11px",
                fontWeight: 500,
                color: "#4a4744",
                letterSpacing: "0.8px",
                textTransform: "uppercase",
                marginBottom: "16px",
              }}
            >
              Recent — {notes.length} note{notes.length !== 1 ? "s" : ""}
            </p>
          )}

          {/* Empty state */}
          {notes.length === 0 ? (
            <div
              className="text-center py-20 rounded-xl"
              style={{
                background: "rgba(255,255,255,0.03)",
                border: "0.5px solid rgba(255,255,255,0.07)",
              }}
            >
              <p className="mb-4" style={{ color: "#4a4744", fontSize: "15px" }}>
                No notes yet.
              </p>
              <button
                onClick={onCreateNote}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#d97706",
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: "14px",
                  fontWeight: 500,
                  cursor: "pointer",
                  textDecoration: "underline",
                  textUnderlineOffset: "3px",
                }}
              >
                Create your first note
              </button>
            </div>
          ) : (
            <div
              className="grid gap-4"
              style={{
                gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                display: "grid",
              }}
            >
              {notes.map((note) => (
                <div
                  key={note.notes_id}
                  onClick={() => onSelectNote(note.notes_id)}
                  className="note-card"
                  style={{
                    background: "rgba(255,255,255,0.04)",
                    border: "0.5px solid rgba(255,255,255,0.08)",
                    borderRadius: "12px",
                    padding: "20px",
                    height: "160px",
                    display: "flex",
                    flexDirection: "column",
                    cursor: "pointer",
                    backdropFilter: "blur(12px)",
                    WebkitBackdropFilter: "blur(12px)",
                    transition: "all 0.2s ease",
                    position: "relative",
                    overflow: "hidden",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = "rgba(217,119,6,0.35)";
                    e.currentTarget.style.background = "rgba(255,255,255,0.06)";
                    e.currentTarget.style.boxShadow = "0 0 0 1px rgba(217,119,6,0.2)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)";
                    e.currentTarget.style.background = "rgba(255,255,255,0.04)";
                    e.currentTarget.style.boxShadow = "none";
                  }}
                >
                  {/* Card body */}
                  <div style={{ flex: 1 }}>
                    <h3
                      style={{
                        fontSize: "14px",
                        fontWeight: 500,
                        color: "#f0ece6",
                        marginBottom: "6px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      <span
                        style={{
                          display: "inline-block",
                          width: "6px",
                          height: "6px",
                          borderRadius: "50%",
                          background: "#d97706",
                          opacity: 0.5,
                          marginRight: "8px",
                          verticalAlign: "middle",
                        }}
                      />
                      {note.title || "Untitled Note"}
                    </h3>
                    <p
                      style={{
                        fontSize: "11px",
                        color: "#4a4744",
                        fontFamily: "monospace",
                        letterSpacing: "0.3px",
                      }}
                    >
                      {note.notes_id.substring(0, 8)}
                    </p>
                  </div>

                  {/* Card footer */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "flex-end",
                      gap: "4px",
                      paddingTop: "12px",
                      borderTop: "0.5px solid rgba(255,255,255,0.06)",
                    }}
                  >
                    <div className="card-actions" style={{ display: "flex", gap: "4px" }}>
                      <button
                        onClick={(e) => renameTitle(note.notes_id, e)}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "#6b6662",
                          fontFamily: "'DM Sans', sans-serif",
                          fontSize: "11px",
                          fontWeight: 500,
                          padding: "4px 8px",
                          borderRadius: "5px",
                          cursor: "pointer",
                          transition: "all 0.15s",
                        }}
                        onMouseEnter={(e) => {
                          e.target.style.color = "#d97706";
                          e.target.style.background = "rgba(217,119,6,0.1)";
                        }}
                        onMouseLeave={(e) => {
                          e.target.style.color = "#6b6662";
                          e.target.style.background = "transparent";
                        }}
                      >
                        Rename
                      </button>
                      <button
                        onClick={(e) => onDeleteNote(note.notes_id, e)}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "#6b6662",
                          fontFamily: "'DM Sans', sans-serif",
                          fontSize: "11px",
                          fontWeight: 500,
                          padding: "4px 8px",
                          borderRadius: "5px",
                          cursor: "pointer",
                          transition: "all 0.15s",
                        }}
                        onMouseEnter={(e) => {
                          e.target.style.color = "#ef4444";
                          e.target.style.background = "rgba(239,68,68,0.08)";
                        }}
                        onMouseLeave={(e) => {
                          e.target.style.color = "#6b6662";
                          e.target.style.background = "transparent";
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
  );
}