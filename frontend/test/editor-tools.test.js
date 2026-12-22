import assert from 'node:assert/strict';
import test from 'node:test';
import { Editor, getExtensionField, getSchema } from '@tiptap/core';
import { prosemirrorJSONToYDoc, yDocToProsemirrorJSON } from '@tiptap/y-tiptap';
import * as Y from 'yjs';
import Collaboration from '@tiptap/extension-collaboration';
import StarterKit from '@tiptap/starter-kit';
import { documentExtensions, normalizeNoteLink } from '../src/components/editor-extensions.js';
import { codeLanguages, DEFAULT_CODE_LANGUAGE, lowlight, normalizeCodeLanguage } from '../src/components/code-languages.js';
import { getToolbarState } from '../src/components/editor-toolbar.js';

const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Example text' }] }] };
function createEditor(t) {
  const editor = new Editor({ element: null, extensions: documentExtensions, content });
  t.after(() => editor.destroy());
  editor.commands.selectAll();
  return editor;
}

test('toolbar ignores absent, unmounted and destroyed collaborative editor snapshots', t => {
  assert.equal(getToolbarState({ editor: null }), null);
  const document = new Y.Doc();
  const editor = new Editor({ element: null, extensions: [...documentExtensions, Collaboration.configure({ document })], content });
  t.after(() => { editor.destroy(); document.destroy(); });
  assert.equal(getToolbarState({ editor }), null);
  editor.destroy();
  assert.equal(getToolbarState({ editor }), null);
});

test('emphasis and clear formatting preserve the selected text', t => {
  const editor = createEditor(t);
  for (const [command, mark] of [['toggleBold', 'bold'], ['toggleItalic', 'italic'], ['toggleUnderline', 'underline'], ['toggleStrike', 'strike'], ['toggleHighlight', 'highlight']]) {
    assert.equal(editor.commands[command](), true);
    assert.equal(editor.isActive(mark), true);
  }
  editor.commands.setHeading({ level: 3 });
  editor.chain().unsetAllMarks().clearNodes().run();
  assert.deepEqual(editor.getJSON(), content);
});

test('list tools, headings, code blocks and dividers produce the expected document structure', t => {
  const editor = createEditor(t);
  for (const [command, node] of [['toggleBulletList', 'bulletList'], ['toggleOrderedList', 'orderedList'], ['toggleTaskList', 'taskList']]) {
    assert.equal(editor.commands[command](), true);
    assert.equal(editor.getJSON().content[0].type, node);
    assert.equal(editor.state.doc.textContent, 'Example text');
    editor.commands[command]();
  }
  for (let level = 1; level <= 6; level++) {
    editor.commands.setHeading({ level });
    assert.equal(editor.getJSON().content[0].attrs.level, level);
  }
  editor.commands.setParagraph();
  editor.commands.toggleCodeBlock();
  assert.equal(editor.getJSON().content[0].type, 'codeBlock');
  editor.commands.toggleCodeBlock();
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  editor.commands.setHorizontalRule();
  assert.equal(editor.getJSON().content.some(node => node.type === 'horizontalRule'), true);
  assert.equal(editor.getText().includes('Example text'), true);
});

test('link addresses are normalized and unsafe or invalid addresses rejected', () => {
  assert.equal(normalizeNoteLink(' example.com/path '), 'https://example.com/path');
  assert.equal(normalizeNoteLink('https://example.com'), 'https://example.com/');
  assert.equal(normalizeNoteLink('mailto:person@example.com'), 'mailto:person@example.com');
  for (const value of ['', 'not a url', 'https://', 'javascript:alert(1)', 'data:text/html,test', 'file:///tmp/example']) {
    assert.equal(normalizeNoteLink(value), null, value);
  }
});

test('setting and removing links retains text', t => {
  const editor = createEditor(t);
  editor.commands.setLink({ href: normalizeNoteLink('example.com') });
  assert.equal(editor.getAttributes('link').href, 'https://example.com/');
  editor.chain().extendMarkRange('link').unsetLink().run();
  assert.deepEqual(editor.getJSON(), content);
});

test('text size applies only to selected text and resets without losing other marks', t => {
  const editor = createEditor(t);
  editor.commands.toggleBold();
  editor.commands.setTextSelection({ from: 1, to: 8 });
  assert.equal(editor.commands.setFontSize(24), true);
  const spans = editor.getJSON().content[0].content;
  assert.equal(spans[0].text, 'Example');
  assert.equal(spans[0].marks.find(mark => mark.type === 'fontSize').attrs.size, 24);
  assert.equal(spans[1].marks.some(mark => mark.type === 'fontSize'), false);
  editor.commands.unsetFontSize();
  assert.equal(editor.isActive('bold'), true);
  assert.equal(editor.state.doc.textContent, 'Example text');
  for (const size of [0, -1, 97, NaN, '24px']) assert.equal(editor.commands.setFontSize(size), false);
});

test('chosen size carries into typed text and bullet points, and Clear removes it', t => {
  const editor = createEditor(t);
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  editor.commands.setFontSize(32);
  editor.commands.insertContent({ type: 'text', text: ' added' });
  assert.equal(editor.getJSON().content[0].content.at(-1).marks.find(mark => mark.type === 'fontSize').attrs.size, 32);
  editor.commands.toggleBulletList();
  assert.equal(editor.isActive('bulletList'), true);
  assert.equal(editor.getAttributes('fontSize').size, 32);
  editor.commands.selectAll();
  editor.chain().unsetAllMarks().clearNodes().run();
  assert.equal(editor.getJSON().content[0].type, 'paragraph');
  assert.equal(editor.getJSON().content[0].content[0].marks, undefined);
  assert.equal(editor.state.doc.textContent, 'Example text added');
});

test('checklists, font sizes and highlighted links survive a binary Yjs save/reload round trip', t => {
  const editor = createEditor(t);
  editor.commands.setFontSize(24);
  editor.commands.toggleHighlight();
  editor.commands.setLink({ href: 'https://example.com/' });
  editor.commands.toggleTaskList();
  editor.commands.updateAttributes('taskItem', { checked: true });
  const expected = editor.getJSON();
  const schema = getSchema(documentExtensions);
  const original = prosemirrorJSONToYDoc(schema, expected, 'default');
  const restored = new Y.Doc();
  t.after(() => { original.destroy(); restored.destroy(); });
  Y.applyUpdate(restored, Y.encodeStateAsUpdate(original));
  assert.deepEqual(schema.nodeFromJSON(yDocToProsemirrorJSON(restored, 'default')).toJSON(), expected);
});

const codeDoc = language => ({ type: 'doc', content: [{ type: 'codeBlock', attrs: { language }, content: [{ type: 'text', text: 'def add(a, b):\n\treturn a + b' }] }] });

test('code blocks default to plain text and keep a chosen language', t => {
  const editor = createEditor(t);
  assert.equal(editor.commands.toggleCodeBlock(), true);
  // The toolbar's active state reads this same check (editor-toolbar.js).
  assert.equal(editor.isActive('codeBlock'), true);
  assert.equal(editor.getJSON().content[0].attrs.language, DEFAULT_CODE_LANGUAGE);
  assert.equal(editor.commands.updateAttributes('codeBlock', { language: 'python' }), true);
  assert.equal(editor.getJSON().content[0].attrs.language, 'python');
  assert.equal(editor.state.doc.textContent, 'Example text');
  editor.commands.toggleCodeBlock();
  assert.equal(editor.getJSON().content[0].type, 'paragraph');
});

test('Tab indents inside code blocks instead of leaving the editor', t => {
  const editor = new Editor({ element: null, extensions: documentExtensions, content: codeDoc('python') });
  t.after(() => editor.destroy());
  // A headless editor has no view to dispatch key events, so call the block's own Tab handler.
  const extension = editor.extensionManager.extensions.find(item => item.name === 'codeBlock');
  const shortcuts = getExtensionField(extension, 'addKeyboardShortcuts', {
    name: extension.name, options: extension.options, storage: extension.storage, editor, type: editor.schema.nodes.codeBlock,
  }).call();
  // Indent a selected range (a bare cursor uses insertContent, which needs a browser window).
  editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
  assert.equal(shortcuts.Tab({ editor }), true);
  assert.equal(editor.state.doc.textContent, '  def add(a, b):\n  \treturn a + b');
  editor.commands.setTextSelection(3);
  assert.equal(shortcuts['Shift-Tab']({ editor }), true);
  assert.equal(editor.state.doc.textContent.startsWith('def add'), true);
  // Outside a code block Tab is left alone (normal focus movement / list indent).
  editor.commands.setContent(content);
  editor.commands.setTextSelection(1);
  assert.equal(shortcuts.Tab({ editor }), false);
});

test('language names are normalized and unknown languages render as plain text', () => {
  assert.equal(normalizeCodeLanguage('python'), 'python');
  for (const value of [null, undefined, '', 'ruby', 'PYTHON', 42, '__proto__']) assert.equal(normalizeCodeLanguage(value), DEFAULT_CODE_LANGUAGE, String(value));
  for (const { id } of codeLanguages) assert.equal(lowlight.registered(id), true, id);
  const highlighted = JSON.stringify(lowlight.highlight('python', 'def add(a, b):\n    return a + b'));
  assert.match(highlighted, /hljs-keyword/);
  // Auto-detection is replaced with plain text: no token spans, same text.
  const auto = lowlight.highlightAuto('def add(a, b): return a + b');
  assert.equal(auto.children.every(child => child.type === 'text'), true);
});

test('code block languages survive a binary Yjs save/reload round trip', t => {
  const schema = getSchema(documentExtensions);
  const expected = schema.nodeFromJSON(codeDoc('rust')).toJSON();
  const original = prosemirrorJSONToYDoc(schema, expected, 'default');
  const restored = new Y.Doc();
  t.after(() => { original.destroy(); restored.destroy(); });
  Y.applyUpdate(restored, Y.encodeStateAsUpdate(original));
  assert.deepEqual(schema.nodeFromJSON(yDocToProsemirrorJSON(restored, 'default')).toJSON(), expected);
});

test('code blocks stay compatible with the server schema and older notes', () => {
  const editorSchema = getSchema(documentExtensions);
  // Mirrors backend/yjs-server.js, which converts legacy note content.
  const serverSchema = getSchema([StarterKit.configure({ undoRedo: false })]);
  const doc = codeDoc('python');
  const throughServer = serverSchema.nodeFromJSON(editorSchema.nodeFromJSON(doc).toJSON()).toJSON();
  assert.deepEqual(JSON.parse(JSON.stringify(throughServer)), doc);
  // A block saved before languages were chosen (language: null) still loads.
  const old = editorSchema.nodeFromJSON(codeDoc(null)).toJSON();
  assert.equal(old.content[0].type, 'codeBlock');
  assert.equal(normalizeCodeLanguage(old.content[0].attrs.language), DEFAULT_CODE_LANGUAGE);
});
