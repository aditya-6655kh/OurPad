import { NodeViewContent, NodeViewWrapper } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { codeLanguages, normalizeCodeLanguage } from './code-languages.js';

// Follows editor.setEditable(), which does not re-render node views by itself.
function useEditable(editor) {
  const [editable, setEditable] = useState(editor.isEditable);
  useEffect(() => {
    const sync = () => setEditable(editor.isEditable);
    sync();
    editor.on('transaction', sync);
    editor.on('update', sync);
    return () => { editor.off('transaction', sync); editor.off('update', sync); };
  }, [editor]);
  return editable;
}

export default function CodeBlockView({ node, updateAttributes, editor }) {
  const editable = useEditable(editor);
  const [copyState, setCopyState] = useState('idle');
  const resetTimer = useRef(null);
  const language = normalizeCodeLanguage(node.attrs.language);
  const label = codeLanguages.find(item => item.id === language).label;

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const copy = async () => {
    clearTimeout(resetTimer.current);
    try {
      await navigator.clipboard.writeText(node.textContent);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    resetTimer.current = setTimeout(() => setCopyState('idle'), 2000);
  };

  return (
    <NodeViewWrapper className="code-block">
      <div className="code-block-header" contentEditable={false}>
        <select className="code-block-language" aria-label="Code language" value={language} disabled={!editable}
          onChange={event => updateAttributes({ language: event.target.value })}>
          {codeLanguages.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <button type="button" className="code-block-copy" onClick={copy} aria-label={`Copy ${label} code`}>
          {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy'}
        </button>
        <span className="visually-hidden" role="status">{copyState === 'copied' ? 'Code copied to clipboard' : copyState === 'failed' ? 'Could not copy code' : ''}</span>
      </div>
      <pre spellCheck={false}><NodeViewContent as="code" className={`hljs language-${language}`} /></pre>
    </NodeViewWrapper>
  );
}
