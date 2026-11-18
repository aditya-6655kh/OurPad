export function getToolbarState({ editor }) {
  // React can briefly retain the previous snapshot while useEditor replaces
  // an instance. A destroyed editor no longer has a command manager.
  if (!editor || editor.isDestroyed) return null;

  return {
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    underline: editor.isActive('underline'),
    strike: editor.isActive('strike'),
    highlight: editor.isActive('highlight'),
    heading: editor.getAttributes('heading').level?.toString() ?? 'paragraph',
    fontSize: editor.getAttributes('fontSize').size?.toString() ?? '',
    bulletList: editor.isActive('bulletList'),
    orderedList: editor.isActive('orderedList'),
    taskList: editor.isActive('taskList'),
    blockquote: editor.isActive('blockquote'),
    code: editor.isActive('code'),
    codeBlock: editor.isActive('codeBlock'),
    link: editor.isActive('link'),
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
  };
}
