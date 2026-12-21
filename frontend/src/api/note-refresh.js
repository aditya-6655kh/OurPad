// Subscribe before loading the snapshot so changes during startup aren't missed.
// HTTP remains usable when the socket is unavailable or slow to connect.
export function subscribeNoteRefresh(socket, refresh, { fallbackMs = 1500, onNoteUpdated } = {}) {
  let started = false;
  const fallback = () => {
    if (started) return;
    started = true;
    clearTimeout(timer);
    refresh();
  };
  const timer = setTimeout(fallback, fallbackMs);
  const connected = () => {
    started = true;
    clearTimeout(timer);
    // Also revalidate on a late first connection after HTTP fallback: changes
    // between that snapshot and joining the socket room could have been missed.
    refresh();
  };
  socket.on('connect', connected);
  socket.on('connect_error', fallback);
  const changed = event => {
    if (event?.note && onNoteUpdated) onNoteUpdated(event.note);
    else refresh();
  };
  socket.on('refresh-sidebar', changed);
  return () => {
    clearTimeout(timer);
    socket.off('connect', connected);
    socket.off('connect_error', fallback);
    socket.off('refresh-sidebar', changed);
  };
}
