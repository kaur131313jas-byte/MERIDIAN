import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessageRecord, NotificationRecord } from '../shared/types';
import { auth } from './firebase';

export interface CallSignalPayload {
  type: 'call:offer' | 'call:answer' | 'call:ice' | 'call:hangup' | 'call:decline';
  fromUid: string;
  fromName: string;
  mode: 'audio' | 'video';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

interface UseRealtimeOptions {
  enabled: boolean;
  displayName: string;
  showOnline?: boolean;
  onMessage?: (conversationId: string, message: ChatMessageRecord) => void;
  onTyping?: (conversationId: string, userId: string, name: string, isTyping: boolean) => void;
  onReadReceipt?: (conversationId: string, userId: string, userName: string, lastReadAtMs: number) => void;
  onNotification?: (notification: NotificationRecord) => void;
  onCallSignal?: (signal: CallSignalPayload) => void;
}

export function useRealtime(options: UseRealtimeOptions) {
  const {
    enabled,
    displayName,
    showOnline = true,
    onMessage,
    onTyping,
    onReadReceipt,
    onNotification,
    onCallSignal,
  } = options;
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);

  const onMessageRef = useRef(onMessage);
  const onTypingRef = useRef(onTyping);
  const onReadReceiptRef = useRef(onReadReceipt);
  const onNotificationRef = useRef(onNotification);
  const onCallSignalRef = useRef(onCallSignal);
  const displayNameRef = useRef(displayName);
  const showOnlineRef = useRef(showOnline);

  onMessageRef.current = onMessage;
  onTypingRef.current = onTyping;
  onReadReceiptRef.current = onReadReceipt;
  onNotificationRef.current = onNotification;
  onCallSignalRef.current = onCallSignal;
  displayNameRef.current = displayName;
  showOnlineRef.current = showOnline;

  useEffect(() => {
    if (!enabled) {
      wsRef.current?.close();
      wsRef.current = null;
      setConnected(false);
      setOnlineUserIds([]);
      return;
    }

    let disposed = false;
    let reconnectTimer: number | null = null;

    const connect = async () => {
      if (disposed || !auth.currentUser) return;
      try {
        const token = await auth.currentUser.getIdToken();
        if (disposed) return;
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
        wsRef.current = ws;

        ws.addEventListener('open', () => {
          ws.send(
            JSON.stringify({
              type: 'auth',
              token,
              name: displayNameRef.current,
              showOnline: showOnlineRef.current,
            })
          );
        });

        ws.addEventListener('message', (event) => {
          try {
            const msg = JSON.parse(String(event.data));
            if (msg.type === 'auth:ok') {
              setConnected(true);
              if (Array.isArray(msg.onlineUserIds)) {
                setOnlineUserIds(msg.onlineUserIds);
              }
            } else if (msg.type === 'presence:update' && Array.isArray(msg.onlineUserIds)) {
              setOnlineUserIds(msg.onlineUserIds);
            } else if (msg.type === 'chat:message' && msg.conversationId && msg.message) {
              onMessageRef.current?.(msg.conversationId, msg.message as ChatMessageRecord);
            } else if (msg.type === 'chat:typing' && msg.conversationId) {
              onTypingRef.current?.(
                msg.conversationId,
                String(msg.userId || ''),
                String(msg.name || ''),
                Boolean(msg.isTyping)
              );
            } else if (msg.type === 'chat:read' && msg.conversationId) {
              onReadReceiptRef.current?.(
                msg.conversationId,
                String(msg.userId || ''),
                String(msg.userName || ''),
                Number(msg.lastReadAtMs || Date.now())
              );
            } else if (msg.type === 'notif:push' && msg.notification) {
              onNotificationRef.current?.(msg.notification as NotificationRecord);
            } else if (
              typeof msg.type === 'string' &&
              msg.type.startsWith('call:') &&
              msg.fromUid
            ) {
              onCallSignalRef.current?.(msg as CallSignalPayload);
            }
          } catch {
            // ignore malformed frames
          }
        });

        ws.addEventListener('close', () => {
          setConnected(false);
          if (!disposed) {
            reconnectTimer = window.setTimeout(connect, 4000);
          }
        });

        ws.addEventListener('error', () => {
          ws.close();
        });
      } catch {
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 5000);
        }
      }
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [enabled]);

  useEffect(() => {
    const ws = wsRef.current;
    if (connected && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'presence:set', showOnline }));
    }
  }, [connected, showOnline]);

  const joinRoom = useCallback((conversationId: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'room:join', conversationId }));
    }
  }, []);

  const leaveRoom = useCallback((conversationId: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'room:leave', conversationId }));
    }
  }, []);

  const emitMessage = useCallback((conversationId: string, message: ChatMessageRecord) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:message', conversationId, message }));
    }
  }, []);

  const emitTyping = useCallback((conversationId: string, isTyping: boolean) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:typing', conversationId, isTyping }));
    }
  }, []);

  const emitReadReceipt = useCallback((conversationId: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:read', conversationId }));
    }
  }, []);

  const emitNotification = useCallback((recipientId: string, notification: NotificationRecord) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'notif:push', recipientId, notification }));
    }
  }, []);

  const emitCallSignal = useCallback(
    (payload: Omit<CallSignalPayload, 'fromUid' | 'fromName'> & { targetUid: string }) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    },
    []
  );

  return {
    connected,
    onlineUserIds,
    joinRoom,
    leaveRoom,
    emitMessage,
    emitTyping,
    emitReadReceipt,
    emitNotification,
    emitCallSignal,
  };
}
