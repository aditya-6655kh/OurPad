import StarterKit from '@tiptap/starter-kit';
import Highlight from '@tiptap/extension-highlight';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { FontSize } from './font-size.js';
import { DEFAULT_CODE_LANGUAGE, lowlight } from './code-languages.js';

// Same node name ("codeBlock") and "language" attribute as StarterKit's code block,
// so existing notes and the server's schema stay compatible.
export const CodeBlock = CodeBlockLowlight.configure({
  lowlight,
  defaultLanguage: DEFAULT_CODE_LANGUAGE,
  enableTabIndentation: true,
  tabSize: 2,
});

export const documentExtensions = [
  StarterKit.configure({
    // Collaboration supplies per-user undo/redo.
    undoRedo: false,
    codeBlock: false,
    link: { openOnClick: false, defaultProtocol: 'https' },
    bulletList: { keepMarks: true },
    orderedList: { keepMarks: true },
  }),
  CodeBlock,
  Highlight,
  FontSize,
  TaskList,
  TaskItem.configure({ nested: true }),
];

export function normalizeNoteLink(value) {
  const input = value.trim();
  if (!input || /\s/.test(input)) return null;
  const href = /^[a-z][a-z\d+.-]*:/i.test(input) ? input : `https://${input}`;
  try {
    const url = new URL(href);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
