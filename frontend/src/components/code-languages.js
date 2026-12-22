import { createLowlight } from 'lowlight';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import go from 'highlight.js/lib/languages/go';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import markdown from 'highlight.js/lib/languages/markdown';
import plaintext from 'highlight.js/lib/languages/plaintext';
import python from 'highlight.js/lib/languages/python';
import rust from 'highlight.js/lib/languages/rust';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';

export const DEFAULT_CODE_LANGUAGE = 'plaintext';

// Order is the order shown in the code block's language picker.
export const codeLanguages = [
  { id: 'plaintext', label: 'Plain text', grammar: plaintext },
  { id: 'javascript', label: 'JavaScript', grammar: javascript },
  { id: 'typescript', label: 'TypeScript', grammar: typescript },
  { id: 'python', label: 'Python', grammar: python },
  { id: 'java', label: 'Java', grammar: java },
  { id: 'c', label: 'C', grammar: c },
  { id: 'cpp', label: 'C++', grammar: cpp },
  { id: 'csharp', label: 'C#', grammar: csharp },
  { id: 'go', label: 'Go', grammar: go },
  { id: 'rust', label: 'Rust', grammar: rust },
  { id: 'sql', label: 'SQL', grammar: sql },
  { id: 'xml', label: 'HTML / XML', grammar: xml },
  { id: 'css', label: 'CSS', grammar: css },
  { id: 'json', label: 'JSON', grammar: json },
  { id: 'bash', label: 'Bash / Shell', grammar: bash },
  { id: 'markdown', label: 'Markdown', grammar: markdown },
];

const supported = new Set(codeLanguages.map(language => language.id));

// Missing or unsupported languages (for example from pasted HTML) display as plain text.
export function normalizeCodeLanguage(value) {
  return typeof value === 'string' && supported.has(value) ? value : DEFAULT_CODE_LANGUAGE;
}

export const lowlight = createLowlight(Object.fromEntries(codeLanguages.map(({ id, grammar }) => [id, grammar])));

// The highlighter falls back to auto-detection for unknown languages, which is slow
// on every keystroke and guesses inconsistently between collaborators. Use plain text.
lowlight.highlightAuto = value => lowlight.highlight(DEFAULT_CODE_LANGUAGE, value);
