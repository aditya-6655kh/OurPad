import { useEffect, useState } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { WS_URL } from '../api/config';

export default function useYjs(notesId) {
  const [connection, setConnection] = useState(null);
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!notesId || !token) return;
    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider(WS_URL, `note-${notesId}`, ydoc, {
      params: { token }, connect: false, disableBc: true,
    });
    const state = { notesId, ydoc, provider, isConnected: false, isSynced: false, ready: false, error: '', people: [] };
    let active = true;
    const publish = () => { if (active) setConnection({ ...state }); };
    provider.on('status', ({ status }) => {
      state.isConnected = status === 'connected';
      if (!state.isConnected) state.isSynced = false;
      publish();
    });
    provider.on('sync', synced => {
      state.isSynced = synced;
      if (synced) state.ready = true;
      publish();
    });
    provider.on('connection-close', event => {
      if (!active) return;
      if (event && [1008, 4001].includes(event.code)) {
        const accessChanged = event.code === 1008 && ['Access changed', 'Note deleted', 'Note not found'].includes(event.reason);
        state.error = accessChanged ? '' : event.code === 4001 ? 'Your session expired. Please sign in again.' : 'Unable to connect to this note.';
        provider.shouldConnect = false;
        state.isConnected = false;
        state.isSynced = false;
        publish();
        if (accessChanged) {
          window.dispatchEvent(new CustomEvent('note-access-changed', { detail: { notesId } }));
        }
        if (event.code === 4001) {
          localStorage.removeItem('token');
          window.dispatchEvent(new Event('auth-expired'));
        }
      }
    });
    const presence = () => {
      state.people = [...new Map([...provider.awareness.getStates().values()]
        .filter(value => value.user?.id)
        .map(value => [value.user.id, value.user])).values()];
      publish();
    };
    provider.awareness.on('change', presence);
    provider.connect();
    return () => {
      active = false;
      provider.awareness.off('change', presence);
      provider.destroy();
      ydoc.destroy();
    };
  }, [notesId]);
  return connection?.notesId === notesId ? connection : null;
}
