import { Component, Suspense, lazy } from 'react';
import { loadEditor } from './editor-loader';

const Editor = lazy(loadEditor);

// Loading fails when offline, or when a tab left open during a deploy asks for a file
// that no longer exists. React remembers the failure, so recovering needs a page reload.
class EditorErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="note-alert" role="alert">
      <p>The editor could not be opened. Check your connection, reload the page, then open the note again.</p>
      <button onClick={() => window.location.reload()}>Reload page</button>
    </div>;
  }
}

export default function LazyEditor(props) {
  return <EditorErrorBoundary>
    <Suspense fallback={<p className="note-status" role="status">Loading editor…</p>}>
      <Editor {...props} />
    </Suspense>
  </EditorErrorBoundary>;
}
