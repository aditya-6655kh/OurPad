import { useEditor, useEditorState, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import { useEffect, useState } from "react";
import useYjs from "../hooks/useYjs";
import "./Editor.css";

// ── Ember Dark design tokens ──────────────────────────────────────────────────
const theme = {
  surface:      'rgba(255,255,255,0.04)',
  border:       '0.5px solid rgba(255,255,255,0.08)',
  borderHover:  '0.5px solid rgba(217,119,6,0.5)',
  accent:       '#d97706',
  accentSoft:   'rgba(217,119,6,0.12)',
  accentText:   '#f59e0b',
  textPrimary:  '#f0ece6',
  textMuted:    '#6b6662',
  font:         "'DM Sans', sans-serif",
  toolbar:      'rgba(255,255,255,0.03)',
  divider:      'rgba(255,255,255,0.06)',
};

// ── Small helper: toolbar button ─────────────────────────────────────────────
function ToolbarButton({ active, onClick, children, label, disabled }) {
  const [hovered, setHovered] = useState(false);

  const style = {
    padding:        '4px 12px',
    borderRadius:   6,
    fontSize:       13,
    fontWeight:     500,
    fontFamily:     theme.font,
    cursor:         'pointer',
    transition:     'all 0.15s ease',
    border:         active
                      ? `0.5px solid ${theme.accent}`
                      : `0.5px solid rgba(255,255,255,0.1)`,
    background:     active
                      ? theme.accentSoft
                      : hovered
                        ? 'rgba(255,255,255,0.06)'
                        : 'transparent',
    color:          active ? theme.accentText : theme.textPrimary,
  };

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={Boolean(active)}
      disabled={disabled}
      style={{ ...style, opacity: disabled ? 0.45 : 1, cursor: disabled ? 'not-allowed' : 'pointer' }}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {children}
    </button>
  );
}

// ── Connection status badge ───────────────────────────────────────────────────
function StatusBadge({ isConnected, isSynced }) {
  let label, color, dot;

  if (!isConnected) {
    label = 'connecting…';
    color = theme.textMuted;
    dot   = theme.textMuted;
  } else if (!isSynced) {
    label = 'syncing…';
    color = theme.accentText;
    dot   = theme.accent;
  } else {
    label = 'synced';
    color = '#4ade80';
    dot   = '#4ade80';
  }

  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontFamily: theme.font, color }}>
      <span style={{
        width: 6, height: 6, borderRadius: '50%',
        background: dot,
        boxShadow: `0 0 6px ${dot}`,
        display: 'inline-block',
        animation: !isSynced ? 'pulse 1s infinite' : 'none',
      }} />
      {label}
    </span>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function Editor({ notesId, role, user }) {
  const connection = useYjs(notesId);
  if (connection?.error) return <p role="alert" className="note-alert">{connection.error}</p>;
  if (!connection?.ready || !user) return <p className="note-status">Connecting to your note…</p>;
  return <CollaborativeEditor connection={connection} role={role} user={user} />;
}

function CollaborativeEditor({ connection, role, user }) {
  const { ydoc, provider, isConnected, isSynced, people } = connection;
  const colors = ['#f59e0b', '#38bdf8', '#a78bfa', '#34d399', '#fb7185', '#e879f9'];
  const hash = [...user.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const color = colors[hash % colors.length];

  // ── TipTap editor with Yjs Collaboration ──────────────────────────────────
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // Disable built-in history — Yjs handles undo/redo via CRDT
        undoRedo: false,
      }),
      ...(ydoc
        ? [
            Collaboration.configure({
              document: ydoc,
            }),
            CollaborationCaret.configure({ provider, user: { id: user.id, name: user.username, color, role } }),
          ]
        : []),
    ],
    editable: false,
    editorProps: {
      attributes: {
        class: 'editor-document focus:outline-none',
      },
    },
  }, [ydoc]); // Re-create editor when ydoc changes

  useEffect(() => {
    editor?.setEditable(Boolean(ydoc && isSynced && role !== 'viewer'));
  }, [editor, ydoc, isSynced, role]);

  const toolbar = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive('bold') ?? false,
      italic: editor?.isActive('italic') ?? false,
      h1: editor?.isActive('heading', { level: 1 }) ?? false,
      h2: editor?.isActive('heading', { level: 2 }) ?? false,
      bulletList: editor?.isActive('bulletList') ?? false,
      blockquote: editor?.isActive('blockquote') ?? false,
      code: editor?.isActive('code') ?? false,
    }),
  });
  const canEdit = Boolean(ydoc && isSynced && role !== 'viewer');

  if (!editor) return null;

  // ── Styles ──────────────────────────────────────────────────────────────────
  const wrapperStyle = {
    border:           theme.border,
    borderRadius:     12,
    overflow:         'hidden',
    background:       theme.surface,
    backdropFilter:   'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    boxShadow:        '0 4px 24px rgba(0,0,0,0.4)',
    fontFamily:       theme.font,
  };

  const toolbarStyle = {
    background:     theme.toolbar,
    borderBottom:   `0.5px solid ${theme.divider}`,
    padding:        '8px 12px',
    display:        'flex',
    justifyContent: 'space-between',
    alignItems:     'center',
    gap:            8,
    flexWrap:       'wrap',
  };

  const editorAreaStyle = {
    '--tw-prose-body':        theme.textPrimary,
    '--tw-prose-headings':    '#ffffff',
    '--tw-prose-bold':        '#ffffff',
    '--tw-prose-links':       theme.accentText,
    '--tw-prose-code':        theme.accentText,
    '--tw-prose-quotes':      theme.textMuted,
    '--tw-prose-counters':    theme.textMuted,
    '--tw-prose-bullets':     theme.accent,
    '--tw-prose-hr':          theme.divider,
    color:                    theme.textPrimary,
    caretColor:               theme.accent,
    minHeight:                320,
    padding:                  '4px 0',
  };

  return (
    <>
      {/* Inject keyframe for pulsing dot + override prose colours */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&display=swap');

        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.3; }
        }

        /* Force TipTap content to use dark-theme colours */
        .ember-editor .ProseMirror {
          color: ${theme.textPrimary};
          font-family: ${theme.font};
          caret-color: ${theme.accent};
        }
        .ember-editor .ProseMirror p       { color: ${theme.textPrimary}; }
        .ember-editor .ProseMirror h1,
        .ember-editor .ProseMirror h2,
        .ember-editor .ProseMirror h3      { color: #ffffff; }
        .ember-editor .ProseMirror strong  { color: #ffffff; }
        .ember-editor .ProseMirror em      { color: #d4cfc8; }
        .ember-editor .ProseMirror a       { color: ${theme.accentText}; }
        .ember-editor .ProseMirror code    { color: ${theme.accentText}; background: rgba(217,119,6,0.1); border-radius: 4px; padding: 1px 5px; }
        .ember-editor .ProseMirror blockquote {
          border-left: 3px solid ${theme.accent};
          color: ${theme.textMuted};
          padding-left: 14px;
          font-style: italic;
        }
        .ember-editor .ProseMirror ul li::marker,
        .ember-editor .ProseMirror ol li::marker {
          color: ${theme.accent};
        }
        .ember-editor .ProseMirror hr {
          border-color: ${theme.divider};
        }
        /* Selection highlight */
        .ember-editor .ProseMirror ::selection {
          background: rgba(217,119,6,0.25);
        }
        /* Placeholder shimmer when empty */
        .ember-editor .ProseMirror p.is-editor-empty:first-child::before {
          content: attr(data-placeholder);
          color: ${theme.textMuted};
          pointer-events: none;
          float: left;
          height: 0;
        }
      `}</style>

      <div className="presence-bar" aria-label="Online collaborators">
        <span>{role === 'viewer' ? 'View only' : 'Can edit'} · {people.length} online</span>
        {people.map(person => <span key={person.id} className="presence-person" style={{ borderColor: person.color }}>
          {person.name}{person.id === user.id ? ' (you)' : ''}
        </span>)}
      </div>
      {!isConnected && <p className="note-status">Reconnecting… Editing will resume when connected.</p>}
      <div style={wrapperStyle} className="ember-editor">

        {/* ── Toolbar ─────────────────────────────────────────────────────── */}
        <div style={toolbarStyle}>
          <div role="group" aria-label="Text formatting" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <ToolbarButton
              active={toolbar?.bold}
              label="Bold"
              disabled={!canEdit}
              onClick={() => editor.chain().focus().toggleBold().run()}
            >
              <strong>B</strong>
            </ToolbarButton>

            <ToolbarButton
              active={toolbar?.italic}
              label="Italic"
              disabled={!canEdit}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            >
              <em>I</em>
            </ToolbarButton>

            <ToolbarButton
              active={toolbar?.h1}
              label="Heading 1"
              disabled={!canEdit}
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            >
              H1
            </ToolbarButton>

            <ToolbarButton
              active={toolbar?.h2}
              label="Heading 2"
              disabled={!canEdit}
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            >
              H2
            </ToolbarButton>

            <ToolbarButton
              active={toolbar?.bulletList}
              label="Bullet list"
              disabled={!canEdit}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
            >
              • List
            </ToolbarButton>

            <ToolbarButton
              active={toolbar?.blockquote}
              label="Blockquote"
              disabled={!canEdit}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
            >
              ❝
            </ToolbarButton>

            <ToolbarButton
              active={toolbar?.code}
              label="Inline code"
              disabled={!canEdit}
              onClick={() => editor.chain().focus().toggleCode().run()}
            >
              {'</>'}
            </ToolbarButton>
          </div>

          {/* Connection / sync status */}
          <StatusBadge isConnected={isConnected} isSynced={isSynced} />
        </div>

        {/* ── Typing area ──────────────────────────────────────────────────── */}
        <div style={editorAreaStyle}>
          <EditorContent editor={editor} />
        </div>

      </div>
    </>
  );
}