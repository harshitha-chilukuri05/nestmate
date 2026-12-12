import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { SERVER_URL } from '../api.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';

const RealtimeContext = createContext({ connected: false, subscribe: () => () => {} });

// Keeps one Socket.io connection open while you're logged in.
// The server sends { topics, by, message } whenever a flatmate changes something.
export function RealtimeProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const [connected, setConnected] = useState(false);
  const listeners = useRef(new Set());

  useEffect(() => {
    const socket = io(SERVER_URL, { auth: { token: localStorage.getItem('token') } });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));

    socket.on('update', (event) => {
      // Show a popup for things flatmates did, not for your own actions
      if (event.message && event.by !== user._id) toast(event.message, 'activity');
      listeners.current.forEach((listener) => listener(event));
    });

    return () => socket.disconnect();
  }, [user._id, toast]);

  const subscribe = useCallback((listener) => {
    listeners.current.add(listener);
    return () => listeners.current.delete(listener);
  }, []);

  return <RealtimeContext.Provider value={{ connected, subscribe }}>{children}</RealtimeContext.Provider>;
}

export const useRealtime = () => useContext(RealtimeContext);

/**
 * Calls `refresh` whenever a flatmate changes one of these parts of the app.
 * Example: useLiveRefresh(['groceries'], load)
 */
export function useLiveRefresh(topics, refresh) {
  const { subscribe } = useRealtime();
  const refreshRef = useRef(refresh);
  const topicKey = topics.join(',');

  useEffect(() => {
    refreshRef.current = refresh;
  });

  useEffect(() => {
    const wanted = topicKey.split(',');
    return subscribe((event) => {
      if (event.topics.some((topic) => wanted.includes(topic))) refreshRef.current();
    });
  }, [subscribe, topicKey]);
}
