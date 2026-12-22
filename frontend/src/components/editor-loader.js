// The editor is most of the app's JavaScript, so it is a separate file loaded on demand.
export const loadEditor = () => import('./Editor');

// Fetch the editor while the browser is idle so opening a note feels instant.
// Returns a cancel function. A failed preload is ignored: opening a note tries again.
export function preloadEditor(load = loadEditor, scope = globalThis) {
  const start = () => { load().catch(() => {}); };
  if (scope.requestIdleCallback) {
    const id = scope.requestIdleCallback(start, { timeout: 3000 });
    return () => scope.cancelIdleCallback(id);
  }
  // Safari has no requestIdleCallback.
  const id = scope.setTimeout(start, 500);
  return () => scope.clearTimeout(id);
}
