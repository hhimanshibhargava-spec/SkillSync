import { useEffect, useMemo, useRef, useState } from 'react';
import {
  isRemoteMessagingAvailable,
} from '../services/messagingService';
import { searchRegisteredProfiles } from '../services/profileService';
import {
  AlertCircleIcon,
  CloseIcon,
  MessageSquareIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  UsersIcon,
} from './Icons';
import './MessagesView.css';
import './Modal.css';

function formatMessageTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  if (isToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function getInitials(name = '') {
  return (
    String(name)
      .split(' ')
      .filter(Boolean)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  );
}

export default function MessagesView({
  currentUser,
  teams = [],
  conversations = [],
  activeConversationId,
  directoryUsers = [],
  loading = false,
  messagesLoading = false,
  error = '',
  onRetryLoad,
  onSelectConversation,
  onSendMessage,
  onStartDirectChat,
  onOpenTeamChat,
  onViewTeam,
  onOpenAuth,
  onBackHome,
}) {
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'direct' | 'team'
  const [searchQuery, setSearchQuery] = useState('');
  const [draftMessage, setDraftMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [mobileShowChat, setMobileShowChat] = useState(Boolean(activeConversationId));

  // New Direct Message Picker state
  const [showNewDmModal, setShowNewDmModal] = useState(false);
  const [dmSearch, setDmSearch] = useState('');
  const [remoteUsers, setRemoteUsers] = useState([]);
  const [dmLoading, setDmLoading] = useState(false);
  const [dmError, setDmError] = useState('');

  const bottomRef = useRef(null);
  const isRemote = isRemoteMessagingAvailable(currentUser?.id);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.id, activeConversation?.messages?.length]);

  // Search Supabase profiles when New Message modal is open
  useEffect(() => {
    if (!showNewDmModal || !isRemote) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setDmLoading(true);
      setDmError('');
      searchRegisteredProfiles(dmSearch, currentUser?.id)
        .then((users) => {
          if (!cancelled) setRemoteUsers(users ?? []);
        })
        .catch((err) => {
          if (!cancelled) {
            setDmError(err?.message || 'Unable to load users.');
          }
        })
        .finally(() => {
          if (!cancelled) setDmLoading(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showNewDmModal, dmSearch, isRemote, currentUser?.id]);

  const pickerCandidates = useMemo(() => {
    if (isRemote) return remoteUsers;
    const q = dmSearch.trim().toLowerCase();
    return directoryUsers.filter((u) => {
      if (currentUser && u.id === currentUser.id) return false;
      if (!q) return true;
      return `${u.name} ${u.role || ''} ${u.college || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [isRemote, remoteUsers, directoryUsers, dmSearch, currentUser]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filterTab === 'direct' && c.type !== 'direct') return false;
      if (filterTab === 'team' && c.type !== 'team') return false;
      if (!q) return true;
      const preview =
        c.lastMessagePreview ||
        c.messages?.[c.messages.length - 1]?.body ||
        '';
      return `${c.title || ''} ${preview}`.toLowerCase().includes(q);
    });
  }, [conversations, filterTab, searchQuery]);

  const myTeamsWithoutChat = useMemo(() => {
    if (!currentUser) return [];
    return teams.filter((team) => {
      const isMember =
        team.leadId === currentUser.id ||
        team.lead === currentUser.name ||
        (team.members ?? []).some(
          (m) => m.id === currentUser.id || m.userId === currentUser.id
        );
      if (!isMember) return false;
      return !conversations.some(
        (c) => c.type === 'team' && c.teamId === team.id
      );
    });
  }, [teams, conversations, currentUser]);

  const handleSendSubmit = async (e) => {
    e.preventDefault();
    const trimmed = draftMessage.trim();
    if (!trimmed || !activeConversation || sending) return;
    setSending(true);
    setSendError('');
    try {
      await onSendMessage(activeConversation.id, trimmed);
      setDraftMessage('');
    } catch (err) {
      setSendError(err?.message || 'Failed to send message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handlePickUser = async (user) => {
    setDmError('');
    try {
      await onStartDirectChat(user);
      setShowNewDmModal(false);
      setDmSearch('');
      setMobileShowChat(true);
    } catch (err) {
      setDmError(err?.message || 'Could not start conversation.');
    }
  };

  const linkedTeam = activeConversation?.teamId
    ? teams.find((t) => t.id === activeConversation.teamId) ?? null
    : null;

  return (
    <section className="messages-section">
      <div className="container">
        <div className="messages-header">
          <div>
            <button
              type="button"
              className="back-home-link"
              onClick={onBackHome}
            >
              ← Back to Home
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 className="messages-title">Messages</h1>
              <span
                className={`realtime-status-pill ${isRemote ? '' : 'is-preview'}`}
              >
                {isRemote && <span className="realtime-dot" aria-hidden="true" />}
                <span>{isRemote ? 'Supabase Realtime Live' : 'Preview Mode'}</span>
              </span>
            </div>
            <p className="messages-subtitle">
              Coordinate 1-on-1 with hackers or chat securely inside your team
              conversations.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!currentUser && onOpenAuth && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOpenAuth}
              >
                Sign in to sync chats
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!currentUser && isRemote}
              onClick={() => setShowNewDmModal(true)}
            >
              <PlusIcon size={15} />
              <span>New Message</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="dashboard-error-state" role="alert">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <AlertCircleIcon size={20} />
              <div>
                <h3>Messaging error</h3>
                <p>{error}</p>
              </div>
            </div>
            {onRetryLoad && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onRetryLoad}
              >
                Retry
              </button>
            )}
          </div>
        )}

        <div
          className={`messages-shell ${
            mobileShowChat && activeConversation ? 'has-active-mobile' : ''
          }`}
        >
          {/* Left Conversation Sidebar */}
          <aside className="messages-sidebar" aria-label="Conversations list">
            <div className="messages-sidebar-top">
              <div className="messages-search-wrap">
                <SearchIcon size={15} />
                <input
                  type="search"
                  className="messages-search-input"
                  placeholder="Search conversations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search conversations"
                />
              </div>

              <div className="messages-filter-tabs" role="tablist">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'direct', label: 'Direct' },
                  { id: 'team', label: 'Teams' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={filterTab === tab.id}
                    className={`messages-filter-tab ${
                      filterTab === tab.id ? 'is-active' : ''
                    }`}
                    onClick={() => setFilterTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="conversation-list">
              {loading ? (
                <div className="messages-empty-state">
                  <p>Loading conversations...</p>
                </div>
              ) : (
                <>
                  {myTeamsWithoutChat.map((team) => (
                    <button
                      key={`start-${team.id}`}
                      type="button"
                      className="conversation-item"
                      onClick={() => onOpenTeamChat?.(team)}
                    >
                      <span className="convo-avatar is-team" aria-hidden="true">
                        <UsersIcon size={17} />
                      </span>
                      <div className="convo-meta">
                        <span className="convo-title">{team.name}</span>
                        <span className="convo-preview">
                          Start team group chat
                        </span>
                      </div>
                    </button>
                  ))}

                  {filteredConversations.length === 0 &&
                  myTeamsWithoutChat.length === 0 ? (
                    <div className="messages-empty-state">
                      <span className="messages-empty-icon">
                        <MessageSquareIcon size={20} />
                      </span>
                      <h3>No conversations yet</h3>
                      <p>
                        Start a direct chat with a member or join a team to
                        unlock group messaging.
                      </p>
                    </div>
                  ) : (
                    filteredConversations.map((convo) => {
                      const isActive = convo.id === activeConversation?.id;
                      const lastMsg = convo.messages?.[convo.messages.length - 1];
                      const previewText =
                        lastMsg?.body ||
                        convo.lastMessagePreview ||
                        (convo.type === 'team'
                          ? 'Team group chat ready'
                          : 'Say hello!');
                      const timestamp =
                        lastMsg?.createdAt || convo.lastMessageAt || '';

                      return (
                        <button
                          key={convo.id}
                          type="button"
                          className={`conversation-item ${
                            isActive ? 'is-active' : ''
                          }`}
                          onClick={() => {
                            onSelectConversation(convo.id);
                            setMobileShowChat(true);
                          }}
                        >
                          <span
                            className={`convo-avatar ${
                              convo.type === 'team' ? 'is-team' : ''
                            }`}
                            aria-hidden="true"
                          >
                            {convo.type === 'team' ? (
                              <UsersIcon size={17} />
                            ) : convo.otherParticipant?.avatarUrl ? (
                              <img
                                src={convo.otherParticipant.avatarUrl}
                                alt={convo.title}
                              />
                            ) : (
                              getInitials(convo.title)
                            )}
                          </span>

                          <div className="convo-meta">
                            <div className="convo-top-row">
                              <span className="convo-title">{convo.title}</span>
                              <span className="convo-time">
                                {formatMessageTime(timestamp)}
                              </span>
                            </div>
                            <div className="convo-bottom-row">
                              <span className="convo-preview">{previewText}</span>
                              {convo.unreadCount > 0 && (
                                <span
                                  className="convo-unread-badge"
                                  aria-label={`${convo.unreadCount} unread messages`}
                                >
                                  {convo.unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </>
              )}
            </div>
          </aside>

          {/* Right Chat Area */}
          <div className="messages-pane">
            {!activeConversation ? (
              <div className="messages-empty-state">
                <span className="messages-empty-icon">
                  <MessageSquareIcon size={24} />
                </span>
                <h3>Select a conversation</h3>
                <p>
                  Choose a direct or team chat on the left, or start a new
                  message with another SkillSync participant.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setShowNewDmModal(true)}
                >
                  <PlusIcon size={14} />
                  <span>Start a Conversation</span>
                </button>
              </div>
            ) : (
              <>
                <div className="chat-header">
                  <div className="chat-header-left">
                    <button
                      type="button"
                      className="chat-back-btn"
                      onClick={() => setMobileShowChat(false)}
                    >
                      ← Back
                    </button>
                    <span
                      className={`convo-avatar ${
                        activeConversation.type === 'team' ? 'is-team' : ''
                      }`}
                      style={{ width: 36, height: 36 }}
                    >
                      {activeConversation.type === 'team' ? (
                        <UsersIcon size={16} />
                      ) : (
                        getInitials(activeConversation.title)
                      )}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <h2 className="chat-header-title">
                        {activeConversation.title}
                      </h2>
                      <p className="chat-header-sub">
                        {activeConversation.type === 'team'
                          ? `Team group chat · ${
                              activeConversation.participants?.length ||
                              activeConversation.participantIds?.length ||
                              linkedTeam?.members?.length ||
                              1
                            } members`
                          : activeConversation.otherParticipant?.role ||
                            'Direct message'}
                        {activeConversation.otherParticipant?.college
                          ? ` · ${activeConversation.otherParticipant.college}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  {linkedTeam && onViewTeam && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onViewTeam(linkedTeam)}
                    >
                      View Team
                    </button>
                  )}
                </div>

                <div className="chat-history" aria-live="polite">
                  {messagesLoading ? (
                    <div className="messages-empty-state">
                      <p>Loading message history...</p>
                    </div>
                  ) : !activeConversation.messages ||
                    activeConversation.messages.length === 0 ? (
                    <div className="messages-empty-state">
                      <p>No messages here yet. Send the first message below!</p>
                    </div>
                  ) : (
                    activeConversation.messages.map((msg) => {
                      const isMine = currentUser
                        ? msg.senderId === currentUser.id
                        : msg.senderId === 'local-current-user';
                      return (
                        <div
                          key={msg.id}
                          className={`chat-message-row ${isMine ? 'is-mine' : ''}`}
                        >
                          {!isMine && (
                            <span
                              className="chat-msg-avatar"
                              title={msg.senderName}
                            >
                              {msg.senderInitials || getInitials(msg.senderName)}
                            </span>
                          )}
                          <div className="chat-bubble-wrap">
                            {!isMine && activeConversation.type === 'team' && (
                              <span className="chat-sender-name">
                                {msg.senderName}
                              </span>
                            )}
                            <div className="chat-bubble">{msg.body}</div>
                            <span className="chat-timestamp">
                              {formatMessageTime(msg.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                {sendError && (
                  <p
                    className="form-error"
                    style={{ margin: '8px 16px 0' }}
                    role="alert"
                  >
                    {sendError}
                  </p>
                )}

                <form className="chat-composer" onSubmit={handleSendSubmit}>
                  <input
                    type="text"
                    className="chat-input"
                    placeholder={`Message ${activeConversation.title}...`}
                    value={draftMessage}
                    onChange={(e) => {
                      setDraftMessage(e.target.value);
                      if (sendError) setSendError('');
                    }}
                    disabled={sending}
                    maxLength={4000}
                    aria-label="Message input"
                  />
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={!draftMessage.trim() || sending}
                  >
                    <SendIcon size={15} />
                    <span>{sending ? 'Sending...' : 'Send'}</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>

      {/* New Direct Message User Picker Modal */}
      {showNewDmModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-dm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowNewDmModal(false);
          }}
        >
          <div className="modal-panel">
            <div className="modal-header">
              <div>
                <h2 id="new-dm-title" className="modal-title">
                  Start a Direct Message
                </h2>
                <p className="modal-subtitle">
                  Search registered hackers by name, role, or college.
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowNewDmModal(false)}
                aria-label="Close modal"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="messages-search-wrap" style={{ padding: '4px 12px' }}>
              <SearchIcon size={15} />
              <input
                type="search"
                className="messages-search-input"
                placeholder="Search users..."
                value={dmSearch}
                onChange={(e) => setDmSearch(e.target.value)}
                autoFocus
              />
            </div>

            {dmError && (
              <p className="form-error" style={{ marginTop: 10 }}>
                {dmError}
              </p>
            )}

            <div className="dm-picker-list">
              {dmLoading ? (
                <p className="form-hint" style={{ padding: 12 }}>
                  Searching SkillSync members...
                </p>
              ) : pickerCandidates.length === 0 ? (
                <p className="form-hint" style={{ padding: 12 }}>
                  No matching users found.
                </p>
              ) : (
                pickerCandidates.map((person) => (
                  <div key={person.id} className="dm-picker-row">
                    <div className="dm-picker-info">
                      <span
                        className="convo-avatar"
                        style={{ width: 34, height: 34, fontSize: '0.76rem' }}
                      >
                        {getInitials(person.name)}
                      </span>
                      <div>
                        <p className="dm-picker-name">{person.name}</p>
                        <p className="dm-picker-sub">
                          {person.role || 'Builder'}
                          {person.college ? ` · ${person.college}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handlePickUser(person)}
                    >
                      Message
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
