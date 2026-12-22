import { useEditor, useEditorState, EditorContent, ReactNodeViewRenderer } from "@tiptap/react";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import { useEffect, useState } from "react";
import { CodeBlock, documentExtensions, normalizeNoteLink } from './editor-extensions';
import CodeBlockView from './CodeBlockView';
import { getToolbarState } from './editor-toolbar';
import { fontSizes } from './font-size';
import useYjs from "../hooks/useYjs";
import "./Editor.css";

function ToolbarButton({ active, onClick, children, label, disabled }) {
  return <button type="button" className="format-button" aria-label={label} title={label}
    aria-pressed={active === undefined ? undefined : Boolean(active)} disabled={disabled}
    onMouseDown={event => event.preventDefault()} onClick={onClick}>{children}</button>;
}

function StatusBadge({ isConnected, isSynced }) {
  const state = !isConnected ? 'connecting' : !isSynced ? 'syncing' : 'synced';
  return <span className={`sync-status ${state}`} role="status"><span aria-hidden="true" />{state === 'synced' ? 'Synced' : `${state}…`}</span>;
}

// The browser editor adds the interactive code block header (language picker and copy).
const CodeBlockWithView = CodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
});
const browserExtensions = documentExtensions.map(extension => extension === CodeBlock ? CodeBlockWithView : extension);

// ── Main component ────────────────────────────────────────────────────────────
export default function Editor({ notesId, role, user }) {
  const connection = useYjs(notesId);
  if (connection?.error) return <p role="alert" className="note-alert">{connection.error}</p>;
  if (!connection?.ready || !user) return <p className="note-status">Connecting to your note…</p>;
  return <CollaborativeEditor connection={connection} role={role} user={user} />;
}

function CollaborativeEditor({ connection, role, user }) {
  const { ydoc, provider, isConnected, isSynced, people } = connection;
  const [linkDraft, setLinkDraft] = useState(null);
  const [linkError, setLinkError] = useState('');
  const colors = ['#f59e0b', '#38bdf8', '#a78bfa', '#34d399', '#fb7185', '#e879f9'];
  const hash = [...user.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const color = colors[hash % colors.length];

  // ── TipTap editor with Yjs Collaboration ──────────────────────────────────
  const editor = useEditor({
    extensions: [
      ...browserExtensions,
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
        class: 'editor-document',
        'aria-label': 'Note content',
      },
    },
  }, [ydoc]); // Re-create editor when ydoc changes

  useEffect(() => {
    editor?.setEditable(Boolean(ydoc && isConnected && isSynced && role !== 'viewer'));
  }, [editor, ydoc, isConnected, isSynced, role]);

  const toolbar = useEditorState({
    editor,
    selector: getToolbarState,
  });
  const canEdit = Boolean(ydoc && isConnected && isSynced && role !== 'viewer');

  if (!editor) return null;

  const applyLink = event => {
    event.preventDefault();
    if (!canEdit) return;
    const href = normalizeNoteLink(linkDraft);
    if (!href) {
      setLinkError('Enter a valid web address or mailto: link.');
      return;
    }
    const chain = editor.chain().focus().extendMarkRange('link');
    if (editor.state.selection.empty && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
    } else {
      chain.setLink({ href }).run();
    }
    setLinkDraft(null);
  };

  return (
    <>
      <div className="presence-bar" aria-label="Online collaborators">
        <span>{role === 'viewer' ? 'View only' : 'Can edit'} · {people.length} online</span>
        {people.map(person => <span key={person.id} className="presence-person" style={{ borderColor: person.color }}>
          {person.name}{person.id === user.id ? ' (you)' : ''}
        </span>)}
      </div>
      {!isConnected && <p className="note-status">Reconnecting… Editing will resume when connected.</p>}
      <div className="paper-editor">

        {/* ── Toolbar ─────────────────────────────────────────────────────── */}
        <div className="editor-toolbar">
          <div role="group" aria-label="Text formatting" className="format-controls">
            <div className="format-group" role="group" aria-label="History">
              <ToolbarButton label="Undo" disabled={!canEdit || !toolbar?.canUndo} onClick={() => editor.chain().focus().undo().run()}>↶</ToolbarButton>
              <ToolbarButton label="Redo" disabled={!canEdit || !toolbar?.canRedo} onClick={() => editor.chain().focus().redo().run()}>↷</ToolbarButton>
            </div>
            <div className="format-group" role="group" aria-label="Text style">
              <select className="format-select" aria-label="Paragraph style" value={toolbar?.heading ?? 'paragraph'} disabled={!canEdit}
                onChange={event => {
                  const chain = editor.chain().focus();
                  if (event.target.value === 'paragraph') chain.setParagraph().run();
                  else chain.setHeading({ level: Number(event.target.value) }).run();
                }}>
                <option value="paragraph">Normal text</option>
                {[1, 2, 3, 4, 5, 6].map(level => <option key={level} value={level}>Heading {level}</option>)}
              </select>
              <label className="font-size-control">
                <span>Size</span>
                <select className="format-select" aria-label="Font size" title="Font size" value={toolbar?.fontSize ?? ''} disabled={!canEdit}
                  onChange={event => {
                    const chain = editor.chain().focus();
                    if (event.target.value) chain.setFontSize(Number(event.target.value)).run();
                    else chain.unsetFontSize().run();
                  }}>
                  <option value="">Default</option>
                  {toolbar?.fontSize && !fontSizes.includes(Number(toolbar.fontSize)) && <option value={toolbar.fontSize}>{toolbar.fontSize} px</option>}
                  {fontSizes.map(size => <option key={size} value={size}>{size} px</option>)}
                </select>
              </label>
            </div>
            <div className="format-group" role="group" aria-label="Text emphasis">
              <ToolbarButton active={toolbar?.bold} label="Bold" disabled={!canEdit} onClick={() => editor.chain().focus().toggleBold().run()}><strong>B</strong></ToolbarButton>
              <ToolbarButton active={toolbar?.italic} label="Italic" disabled={!canEdit} onClick={() => editor.chain().focus().toggleItalic().run()}><em>I</em></ToolbarButton>
              <ToolbarButton active={toolbar?.underline} label="Underline" disabled={!canEdit} onClick={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></ToolbarButton>
              <ToolbarButton active={toolbar?.strike} label="Strikethrough" disabled={!canEdit} onClick={() => editor.chain().focus().toggleStrike().run()}><s>S</s></ToolbarButton>
              <ToolbarButton active={toolbar?.highlight} label="Highlight" disabled={!canEdit} onClick={() => editor.chain().focus().toggleHighlight().run()}><span className="highlight-sample">A</span></ToolbarButton>
            </div>
            <div className="format-group" role="group" aria-label="Lists">
              <ToolbarButton active={toolbar?.bulletList} label="Bullet points" disabled={!canEdit} onClick={() => editor.chain().focus().toggleBulletList().run()}>• Bullets</ToolbarButton>
              <ToolbarButton active={toolbar?.orderedList} label="Numbered list" disabled={!canEdit} onClick={() => editor.chain().focus().toggleOrderedList().run()}>1. List</ToolbarButton>
              <ToolbarButton active={toolbar?.taskList} label="Checklist" disabled={!canEdit} onClick={() => editor.chain().focus().toggleTaskList().run()}>☑ Tasks</ToolbarButton>
            </div>
            <div className="format-group" role="group" aria-label="Insert and format">
              <ToolbarButton active={toolbar?.link} label="Add or edit link" disabled={!canEdit} onClick={() => { setLinkDraft(editor.getAttributes('link').href || ''); setLinkError(''); }}>Link</ToolbarButton>
              <ToolbarButton active={toolbar?.blockquote} label="Blockquote" disabled={!canEdit} onClick={() => editor.chain().focus().toggleBlockquote().run()}>❝</ToolbarButton>
              <ToolbarButton active={toolbar?.code} label="Inline code" disabled={!canEdit} onClick={() => editor.chain().focus().toggleCode().run()}>{'</>'}</ToolbarButton>
              <ToolbarButton active={toolbar?.codeBlock} label="Code block" disabled={!canEdit} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>Code block</ToolbarButton>
              <ToolbarButton label="Insert divider" disabled={!canEdit} onClick={() => editor.chain().focus().setHorizontalRule().run()}>―</ToolbarButton>
              <ToolbarButton label="Clear formatting" disabled={!canEdit} onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}>Clear</ToolbarButton>
            </div>
          </div>

          {/* Connection / sync status */}
          <StatusBadge isConnected={isConnected} isSynced={isSynced} />
          {linkDraft !== null && canEdit && <form className="link-editor" onSubmit={applyLink} onKeyDown={event => {
            if (event.key === 'Escape') { setLinkDraft(null); editor.commands.focus(); }
          }}>
            <label htmlFor="note-link-url">Link address</label>
            <input id="note-link-url" autoFocus type="text" inputMode="url" placeholder="https://example.com" value={linkDraft}
              aria-invalid={Boolean(linkError)} aria-describedby={linkError ? 'note-link-error' : undefined}
              onChange={event => { setLinkDraft(event.target.value); setLinkError(''); }} />
            <button className="primary" type="submit">Apply</button>
            <button type="button" disabled={!toolbar?.link} onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setLinkDraft(null); }}>Remove link</button>
            <button type="button" onClick={() => { setLinkDraft(null); editor.commands.focus(); }}>Cancel</button>
            {linkError && <p id="note-link-error" role="alert">{linkError}</p>}
          </form>}
        </div>

        {/* ── Typing area ──────────────────────────────────────────────────── */}
        <div className="editor-area">
          <EditorContent editor={editor} className="editor-content" />
        </div>

      </div>
    </>
  );
}
