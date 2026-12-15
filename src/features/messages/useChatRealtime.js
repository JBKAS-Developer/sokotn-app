import { useCallback, useEffect, useRef, useState } from 'react';

// Présence (qui est en ligne) et activité (« Écrit… », « Enregistrement… ») via Supabase Realtime.
// Chaque utilisateur écoute sa propre « boîte » inbox:<id> ; l'expéditeur y diffuse son activité.
const ACTIVITY_TTL = 4500;
const ACTIVITY_REPEAT = 2500;

export function useChatRealtime(supabase, userId) {
  const [onlineIds, setOnlineIds] = useState(() => new Set());
  const [activity, setActivity] = useState({});
  const timersRef = useRef({});
  const outboundRef = useRef(new Map());
  const lastSentRef = useRef({});

  useEffect(() => {
    if (!supabase || !userId) return undefined;
    const presence = supabase.channel('sokotn-online', { config: { presence: { key: userId } } });
    const syncOnline = () => setOnlineIds(new Set(Object.keys(presence.presenceState())));
    presence
      .on('presence', { event: 'sync' }, syncOnline)
      .on('presence', { event: 'join' }, syncOnline)
      .on('presence', { event: 'leave' }, syncOnline)
      .subscribe(status => {
        if (status === 'SUBSCRIBED') void presence.track({ online_at: new Date().toISOString() });
      });

    const inbox = supabase.channel(`inbox:${userId}`, { config: { broadcast: { self: false } } });
    inbox
      .on('broadcast', { event: 'activity' }, ({ payload }) => {
        if (!payload?.conversationId || payload.from === userId) return;
        const key = payload.conversationId;
        window.clearTimeout(timersRef.current[key]);
        if (payload.kind === 'stop') {
          setActivity(current => { const next = { ...current }; delete next[key]; return next; });
          return;
        }
        setActivity(current => ({ ...current, [key]: payload.kind === 'recording' ? 'recording' : 'typing' }));
        timersRef.current[key] = window.setTimeout(() => {
          setActivity(current => { const next = { ...current }; delete next[key]; return next; });
        }, ACTIVITY_TTL);
      })
      .subscribe();

    const timers = timersRef.current;
    const outbound = outboundRef.current;
    return () => {
      Object.values(timers).forEach(timer => window.clearTimeout(timer));
      outbound.forEach(channel => { void supabase.removeChannel(channel); });
      outbound.clear();
      void supabase.removeChannel(presence);
      void supabase.removeChannel(inbox);
      setOnlineIds(new Set());
      setActivity({});
    };
  }, [supabase, userId]);

  const outboundChannel = useCallback(recipientId => {
    let channel = outboundRef.current.get(recipientId);
    if (!channel) {
      channel = supabase.channel(`inbox:${recipientId}`, { config: { broadcast: { self: false } } });
      channel.subscribe();
      outboundRef.current.set(recipientId, channel);
    }
    return channel;
  }, [supabase]);

  // kind : 'typing' | 'recording' | 'stop'. Les envois répétés sont limités.
  const sendActivity = useCallback((recipientId, conversationId, kind) => {
    if (!supabase || !userId || !recipientId || !conversationId) return;
    const key = `${conversationId}:${kind}`;
    const now = Date.now();
    if (kind !== 'stop' && now - (lastSentRef.current[key] || 0) < ACTIVITY_REPEAT) return;
    lastSentRef.current[key] = now;
    if (kind === 'stop') lastSentRef.current = {};
    void outboundChannel(recipientId).send({ type: 'broadcast', event: 'activity', payload: { conversationId, kind, from: userId } });
  }, [supabase, userId, outboundChannel]);

  return { onlineIds, activity, sendActivity };
}
