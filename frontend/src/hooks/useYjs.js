import { useEffect, useState } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { WS_URL } from '../api/config';

export default function useYjs(notesId, { serverUrl = WS_URL } = {}) {
  const [connection, setConnection] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!notesId || !token) return;
    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider(serverUrl, `note-${notesId}`, ydoc, {
      params: { token }, connect: false, disableBc: true,
    });
    const state = { notesId, serverUrl, ydoc, provider, isConnected: false, isSynced: false };
    let active = true;
    const publish = () => { if (active) setConnection({ ...state }); };
    provider.on('status', ({ status }) => {
      state.isConnected = status === 'connected';
      if (!state.isConnected) state.isSynced = false;
      publish();
    });
    provider.on('sync', synced => { state.isSynced = synced; publish(); });
    provider.connect();
    return () => {
      active = false;
      provider.destroy();
      ydoc.destroy();
    };
  }, [notesId, serverUrl]);

  return connection?.notesId === notesId && connection?.serverUrl === serverUrl
    ? connection
    : { ydoc: null, provider: null, isConnected: false, isSynced: false };
}
