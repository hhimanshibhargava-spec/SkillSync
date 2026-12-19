import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

/**
 * Messaging service facade.
 * Uses Supabase Realtime + RLS-protected tables when configured,
 * and exposes safe no-op/local helpers when running in unconfigured preview mode.
 */
export function isRemoteMessagingAvailable(userId) {
  return Boolean(
    isSupabaseConfigured &&
      supabase &&
      userId &&
      !String(userId).startsWith('local-')
  );
}

export async function fetchConversationsForUser(userId) {
  if (!isRemoteMessagingAvailable(userId)) {
    return null;
  }
  const { data, error } = await supabase
    .from('conversation_participants')
    .select(
      `
      conversation_id,
      last_read_at,
      conversations (
        id, type, team_id, title, created_by, last_message_at, created_at
      )
    `
    )
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message || 'Failed to load conversations.');
  }
  return data ?? [];
}

export async function fetchMessagesForConversation(conversationId) {
  if (!isSupabaseConfigured || !supabase || !conversationId) {
    return null;
  }
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(error.message || 'Failed to load messages.');
  }
  return data ?? [];
}

export async function sendRemoteMessage({ conversationId, senderId, body }) {
  if (!isRemoteMessagingAvailable(senderId)) {
    return null;
  }
  const trimmed = String(body ?? '').trim();
  if (!trimmed) {
    throw new Error('Message cannot be empty.');
  }
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      body: trimmed,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to send message.');
  }
  return data;
}

export async function createOrGetRemoteDirectConversation({
  currentUserId,
  targetUserId,
  title,
}) {
  if (!isRemoteMessagingAvailable(currentUserId)) {
    return null;
  }
  const { data: convo, error } = await supabase
    .from('conversations')
    .insert({
      type: 'direct',
      title: title || null,
      created_by: currentUserId,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to start conversation.');
  }

  const { error: partErr } = await supabase
    .from('conversation_participants')
    .insert([
      { conversation_id: convo.id, user_id: currentUserId },
      { conversation_id: convo.id, user_id: targetUserId },
    ]);

  if (partErr) {
    throw new Error(partErr.message || 'Failed to add conversation participants.');
  }
  return convo;
}

export function subscribeToConversationMessages(conversationId, onInsert) {
  if (!isSupabaseConfigured || !supabase || !conversationId) {
    return () => {};
  }
  const channel = supabase
    .channel(`messages:${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        if (payload?.new) onInsert(payload.new);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function submitUserReport({
  reporterId,
  reportedUserId,
  conversationId = null,
  reason,
  details = '',
}) {
  if (!isRemoteMessagingAvailable(reporterId)) {
    return { saved: 'local-preview', reason };
  }
  const { error } = await supabase.from('user_reports').insert({
    reporter_id: reporterId,
    reported_user_id: reportedUserId,
    conversation_id: conversationId,
    reason,
    details,
  });
  if (error) {
    throw new Error(error.message || 'Failed to submit report.');
  }
  return { saved: 'supabase', reason };
}
