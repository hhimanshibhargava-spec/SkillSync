import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

/**
 * Messaging service backed by Supabase PostgreSQL + Realtime + RLS.
 * Returns `null` when Supabase is unconfigured so the app can run cleanly
 * in local preview mode without throwing runtime errors.
 */
export function isRemoteMessagingAvailable(userId) {
  return Boolean(
    isSupabaseConfigured &&
      supabase &&
      userId &&
      !String(userId).startsWith('local-')
  );
}

function getInitials(name = '') {
  return (
    String(name)
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  );
}

/**
 * Fetches all conversations visible to the current user (enforced by RLS),
 * enriched with participant profiles, last message preview, and unread count.
 */
export async function fetchConversationsForUser(userId) {
  if (!isRemoteMessagingAvailable(userId)) {
    return null;
  }

  const { data: memberships, error } = await supabase
    .from('conversation_participants')
    .select(
      `
      conversation_id,
      last_read_at,
      conversations (
        id,
        type,
        team_id,
        title,
        created_by,
        last_message_at,
        created_at
      )
    `
    )
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message || 'Failed to load conversations.');
  }

  const validMemberships = (memberships ?? []).filter((m) => m.conversations?.id);
  if (validMemberships.length === 0) return [];

  const convoIds = validMemberships.map((m) => m.conversation_id);

  // Fetch participants for these conversations
  const { data: allParticipants } = await supabase
    .from('conversation_participants')
    .select(
      `
      conversation_id,
      user_id,
      profiles (
        id,
        full_name,
        preferred_role,
        college,
        avatar_url,
        experience_level,
        linkedin_url
      )
    `
    )
    .in('conversation_id', convoIds);

  // Fetch recent messages to derive previews & unread counts
  const { data: recentMessages } = await supabase
    .from('messages')
    .select('id, conversation_id, sender_id, body, created_at')
    .in('conversation_id', convoIds)
    .order('created_at', { ascending: false })
    .limit(Math.min(500, convoIds.length * 40));

  const participantsByConvo = new Map();
  for (const row of allParticipants ?? []) {
    const list = participantsByConvo.get(row.conversation_id) ?? [];
    list.push({
      id: row.user_id,
      name: row.profiles?.full_name || 'SkillSync Member',
      role: row.profiles?.preferred_role || 'Member',
      college: row.profiles?.college || '',
      avatarUrl: row.profiles?.avatar_url || '',
      experienceLevel: row.profiles?.experience_level || 'Intermediate',
      linkedinUrl: row.profiles?.linkedin_url || '',
      initials: getInitials(row.profiles?.full_name || 'SM'),
    });
    participantsByConvo.set(row.conversation_id, list);
  }

  const messagesByConvo = new Map();
  for (const msg of recentMessages ?? []) {
    const list = messagesByConvo.get(msg.conversation_id) ?? [];
    list.push(msg);
    messagesByConvo.set(msg.conversation_id, list);
  }

  const results = validMemberships.map((m) => {
    const c = m.conversations;
    const participants = participantsByConvo.get(c.id) ?? [];
    const otherParticipant =
      c.type === 'direct'
        ? participants.find((p) => p.id !== userId) ?? null
        : null;
    const msgsDesc = messagesByConvo.get(c.id) ?? [];
    const lastReadMs = m.last_read_at ? new Date(m.last_read_at).getTime() : 0;
    const unreadCount = msgsDesc.filter(
      (msg) =>
        msg.sender_id !== userId &&
        new Date(msg.created_at).getTime() > lastReadMs
    ).length;

    const lastMessage = msgsDesc[0] ?? null;

    return {
      id: c.id,
      type: c.type,
      teamId: c.team_id,
      title:
        c.type === 'direct' && otherParticipant?.name
          ? otherParticipant.name
          : c.title || (c.type === 'team' ? 'Team Chat' : 'Direct Message'),
      participantIds: participants.map((p) => p.id),
      participants,
      otherParticipant,
      createdBy: c.created_by,
      lastReadAt: m.last_read_at,
      lastMessageAt: lastMessage?.created_at || c.last_message_at || c.created_at,
      lastMessagePreview: lastMessage?.body || '',
      unreadCount,
      messages: [], // Lazy-loaded in full when conversation is opened
    };
  });

  results.sort(
    (a, b) =>
      new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
  );
  return results;
}

export async function fetchMessagesForConversation(conversationId) {
  if (!isSupabaseConfigured || !supabase || !conversationId) {
    return null;
  }

  const { data, error } = await supabase
    .from('messages')
    .select(
      `
      id,
      conversation_id,
      sender_id,
      body,
      created_at,
      profiles (
        id,
        full_name,
        avatar_url,
        preferred_role
      )
    `
    )
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(error.message || 'Failed to load messages.');
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    senderName: row.profiles?.full_name || 'SkillSync Member',
    senderInitials: getInitials(row.profiles?.full_name || 'SM'),
    senderAvatarUrl: row.profiles?.avatar_url || '',
    senderTone: 'steel',
    body: row.body,
    createdAt: row.created_at,
  }));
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
    .select(
      `
      id,
      conversation_id,
      sender_id,
      body,
      created_at
    `
    )
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to send message.');
  }
  return data;
}

export async function markConversationRead(conversationId, userId) {
  if (!isRemoteMessagingAvailable(userId) || !conversationId) {
    return;
  }
  await supabase
    .from('conversation_participants')
    .update({ last_read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('user_id', userId);
}

/**
 * Starts or reuses a 1-on-1 direct conversation atomically via RPC.
 * Falls back to standard inserts if the RPC has not yet been deployed.
 */
export async function createOrGetRemoteDirectConversation({
  currentUserId,
  targetUserId,
  title,
}) {
  if (!isRemoteMessagingAvailable(currentUserId)) {
    return null;
  }

  // Prefer atomic RPC (prevents duplicates & handles RLS cleanly)
  const { data: rpcConvo, error: rpcError } = await supabase.rpc(
    'start_direct_conversation',
    { p_target_user_id: targetUserId }
  );

  if (!rpcError && rpcConvo?.id) {
    return rpcConvo;
  }

  // Fallback if RPC isn't created yet in Supabase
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
    throw new Error(
      rpcError?.message || error.message || 'Failed to start conversation.'
    );
  }

  const { error: partErr } = await supabase
    .from('conversation_participants')
    .insert([
      { conversation_id: convo.id, user_id: currentUserId },
      { conversation_id: convo.id, user_id: targetUserId },
    ]);

  if (partErr) {
    throw new Error(
      partErr.message || 'Failed to add conversation participants.'
    );
  }
  return convo;
}

/**
 * Ensures a team group conversation exists and caller is authorized to access it.
 */
export async function ensureRemoteTeamConversation({
  teamId,
  teamName,
  currentUserId,
}) {
  if (!isRemoteMessagingAvailable(currentUserId)) {
    return null;
  }

  const { data: rpcConvo, error: rpcError } = await supabase.rpc(
    'ensure_team_conversation',
    { p_team_id: teamId }
  );

  if (!rpcError && rpcConvo?.id) {
    return rpcConvo;
  }

  throw new Error(
    rpcError?.message ||
      `Unable to open team chat for ${teamName || 'this team'}. Ensure you are a team member and the latest SQL migration is applied.`
  );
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

/**
 * Subscribes to incoming messages across all user conversations for live unread indicators.
 */
export function subscribeToAllMessages(onInsert) {
  if (!isSupabaseConfigured || !supabase) {
    return () => {};
  }
  const channel = supabase
    .channel('skillsync-messages-global')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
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
