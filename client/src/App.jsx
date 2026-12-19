import { useCallback, useEffect, useMemo, useState } from 'react';
import AuthModal from './components/AuthModal';
import CreateTeamModal from './components/CreateTeamModal';
import Features from './components/Features';
import FindTeamsView from './components/FindTeamsView';
import Footer from './components/Footer';
import Hero from './components/Hero';
import HowItWorks from './components/HowItWorks';
import { CheckCircleIcon } from './components/Icons';
import MemberProfileModal from './components/MemberProfileModal';
import MessagesView from './components/MessagesView';
import Navbar from './components/Navbar';
import TeamDetailsModal from './components/TeamDetailsModal';
import TeamLeaderDashboard from './components/TeamLeaderDashboard';
import {
  INITIAL_APPLICATIONS,
  INITIAL_CONVERSATIONS,
  INITIAL_INDEPENDENT_MEMBERS,
  INITIAL_TEAMS,
} from './data/mockData';
import { isSupabaseConfigured, supabase } from './lib/supabaseClient';
import {
  createOrGetRemoteDirectConversation,
  ensureRemoteTeamConversation,
  fetchConversationsForUser,
  fetchMessagesForConversation,
  isRemoteMessagingAvailable,
  markConversationRead,
  sendRemoteMessage,
  subscribeToAllMessages,
  subscribeToConversationMessages,
} from './services/messagingService';
import { fetchUserProfile, updateUserProfile } from './services/profileService';
import {
  createApplicationInSupabase,
  createTeamInSupabase,
  decideApplicationInSupabase,
  fetchTeamsAndApplications,
  updateTeamInSupabase,
  withdrawApplicationInSupabase,
} from './services/teamService';
import { getTeamVacancy, normalizeTeam } from './utils/teamUtils';
import './App.css';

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

function App() {
  const [activeView, setActiveView] = useState('home');
  const [teams, setTeams] = useState(() => INITIAL_TEAMS.map(normalizeTeam));
  const [applications, setApplications] = useState(INITIAL_APPLICATIONS);
  const [selectedDashboardTeamId, setSelectedDashboardTeamId] = useState('team-3');
  const [joinedTeamIds, setJoinedTeamIds] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [isLiveBackend, setIsLiveBackend] = useState(false);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState(null);
  const [activeTeamDetailsId, setActiveTeamDetailsId] = useState(null);
  const [profileModalState, setProfileModalState] = useState(null); // { profile, isOwner, isAuthorizedLeader, isTeammate, initialEditMode }
  const [toastMessage, setToastMessage] = useState('');

  // Messaging state
  const [conversations, setConversations] = useState(INITIAL_CONVERSATIONS);
  const [activeConversationId, setActiveConversationId] = useState(
    INITIAL_CONVERSATIONS[0]?.id ?? null
  );
  const [convoLoading, setConvoLoading] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagingError, setMessagingError] = useState('');

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(''), 3600);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const loadRemoteData = useCallback(async (user) => {
    if (!isSupabaseConfigured || !supabase || !user?.id || String(user.id).startsWith('local-')) {
      setIsLiveBackend(false);
      return;
    }

    setConvoLoading(true);
    setMessagingError('');

    try {
      const [remoteTeamsData, remoteConvos] = await Promise.all([
        fetchTeamsAndApplications(user.id),
        fetchConversationsForUser(user.id),
      ]);

      if (remoteTeamsData) {
        setIsLiveBackend(true);
        setTeams(remoteTeamsData.teams);
        setApplications(remoteTeamsData.applications);
        if (remoteTeamsData.teams.length > 0) {
          setSelectedDashboardTeamId((prev) =>
            remoteTeamsData.teams.some((t) => t.id === prev)
              ? prev
              : remoteTeamsData.teams[0].id
          );
        }
        const myAppTeamIds = remoteTeamsData.applications
          .filter((a) => a.applicantId === user.id)
          .map((a) => a.teamId);
        setJoinedTeamIds(myAppTeamIds);
      }

      if (remoteConvos) {
        setConversations(remoteConvos);
        setActiveConversationId((prev) =>
          remoteConvos.some((c) => c.id === prev)
            ? prev
            : remoteConvos[0]?.id ?? null
        );
      }
    } catch (err) {
      console.error('[SkillSync] Failed loading live Supabase data:', err);
      setMessagingError(err?.message || 'Unable to sync with Supabase.');
    } finally {
      setConvoLoading(false);
    }
  }, []);

  // Restore Supabase Auth session on mount & subscribe to auth state changes
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase?.auth) return;

    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      const authUser = data?.session?.user;
      if (!authUser || !mounted) return;
      try {
        const profile = await fetchUserProfile(authUser);
        if (!mounted) return;
        setCurrentUser(profile);
        loadRemoteData(profile);
      } catch (err) {
        console.error('[SkillSync] Session profile restore error:', err);
      }
    });

    const { data: authSub } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!mounted) return;
        if (event === 'SIGNED_OUT') {
          setCurrentUser(null);
          setIsLiveBackend(false);
          setTeams(INITIAL_TEAMS.map(normalizeTeam));
          setApplications(INITIAL_APPLICATIONS);
          setConversations(INITIAL_CONVERSATIONS);
          setJoinedTeamIds([]);
          return;
        }
        if (session?.user && event === 'SIGNED_IN') {
          try {
            const profile = await fetchUserProfile(session.user);
            if (!mounted) return;
            setCurrentUser(profile);
            loadRemoteData(profile);
          } catch (err) {
            console.error('[SkillSync] Auth state profile error:', err);
          }
        }
      }
    );

    return () => {
      mounted = false;
      authSub?.subscription?.unsubscribe();
    };
  }, [loadRemoteData]);

  // Load messages when active conversation changes in live mode
  useEffect(() => {
    if (!activeConversationId || !isRemoteMessagingAvailable(currentUser?.id)) {
      return;
    }

    let cancelled = false;
    const loadHistory = async () => {
      setMessagesLoading(true);
      try {
        const msgs = await fetchMessagesForConversation(activeConversationId);
        if (cancelled || !msgs) return;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversationId
              ? { ...c, messages: msgs, unreadCount: 0 }
              : c
          )
        );
        markConversationRead(activeConversationId, currentUser.id);
      } catch (err) {
        if (!cancelled) {
          setMessagingError(err?.message || 'Failed to load message history.');
        }
      } finally {
        if (!cancelled) setMessagesLoading(false);
      }
    };
    loadHistory();

    // Subscribe to real-time INSERTs for the active conversation
    const unsubscribeActive = subscribeToConversationMessages(
      activeConversationId,
      (row) => {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== activeConversationId) return c;
            if ((c.messages ?? []).some((m) => m.id === row.id)) return c;
            const senderProfile = (c.participants ?? []).find(
              (p) => p.id === row.sender_id
            );
            const newMsg = {
              id: row.id,
              conversationId: row.conversation_id,
              senderId: row.sender_id,
              senderName: senderProfile?.name || 'SkillSync Member',
              senderInitials: getInitials(senderProfile?.name || 'SM'),
              senderTone: 'steel',
              body: row.body,
              createdAt: row.created_at,
            };
            return {
              ...c,
              lastMessageAt: row.created_at,
              lastMessagePreview: row.body,
              unreadCount: 0,
              messages: [...(c.messages ?? []), newMsg],
            };
          })
        );
        if (row.sender_id !== currentUser?.id) {
          markConversationRead(activeConversationId, currentUser.id);
        }
      }
    );

    return () => {
      cancelled = true;
      unsubscribeActive();
    };
  }, [activeConversationId, currentUser?.id]);

  // Global real-time subscription for unread message counts across other conversations
  useEffect(() => {
    if (!isRemoteMessagingAvailable(currentUser?.id)) return;

    const unsubscribe = subscribeToAllMessages((row) => {
      if (row.sender_id === currentUser.id) return;
      if (activeView === 'messages' && row.conversation_id === activeConversationId) {
        return;
      }
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === row.conversation_id);
        if (!exists) return prev;
        return prev
          .map((c) =>
            c.id === row.conversation_id
              ? {
                  ...c,
                  lastMessageAt: row.created_at,
                  lastMessagePreview: row.body,
                  unreadCount: (c.unreadCount || 0) + 1,
                }
              : c
          )
          .sort(
            (a, b) =>
              new Date(b.lastMessageAt || 0).getTime() -
              new Date(a.lastMessageAt || 0).getTime()
          );
      });
    });

    return () => unsubscribe();
  }, [currentUser?.id, activeView, activeConversationId]);

  const pendingApplicantsCount = useMemo(
    () => applications.filter((app) => app.status === 'pending').length,
    [applications]
  );

  const unreadMessagesCount = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [conversations]
  );

  const applicantCountsByTeam = useMemo(() => {
    return applications.reduce((acc, app) => {
      acc[app.teamId] = (acc[app.teamId] ?? 0) + 1;
      return acc;
    }, {});
  }, [applications]);

  const directoryUsers = useMemo(() => {
    const map = new Map();
    for (const person of INITIAL_INDEPENDENT_MEMBERS) {
      map.set(person.id, person);
    }
    for (const team of teams) {
      for (const m of team.members ?? []) {
        if (m.id && !map.has(m.id)) {
          map.set(m.id, m);
        }
      }
    }
    for (const app of applications) {
      const id = app.applicantId || app.id;
      if (id && !map.has(id)) {
        map.set(id, {
          id,
          name: app.name,
          role: app.appliedRole,
          college: app.college || '',
          experienceLevel: app.experienceLevel,
          skills: app.skills || [],
        });
      }
    }
    return [...map.values()];
  }, [teams, applications]);

  const activeTeamDetails = useMemo(
    () => teams.find((t) => t.id === activeTeamDetailsId) ?? null,
    [teams, activeTeamDetailsId]
  );

  const handleNavigate = (view) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReviewApplicants = (teamId) => {
    setSelectedDashboardTeamId(teamId);
    handleNavigate('team-dashboard');
  };

  const handleStepAction = (actionType) => {
    if (actionType === 'auth-register') {
      setAuthModalMode('register');
    } else if (actionType === 'find-teams') {
      handleNavigate('find-teams');
    } else if (actionType === 'create-team') {
      setShowCreateModal(true);
    }
  };

  const handleCreateTeam = async (newTeam) => {
    let savedTeam = normalizeTeam(newTeam);

    if (isRemoteMessagingAvailable(currentUser?.id)) {
      const remoteCreated = await createTeamInSupabase(newTeam, currentUser);
      if (remoteCreated) {
        savedTeam = remoteCreated;
        // Reload conversations so the newly created team chat appears immediately
        fetchConversationsForUser(currentUser.id)
          .then((convos) => convos && setConversations(convos))
          .catch(() => {});
      }
    } else {
      // Also create a local team group conversation in preview mode
      const teamConvoId = `conv-${savedTeam.id}`;
      setConversations((prev) => [
        {
          id: teamConvoId,
          type: 'team',
          teamId: savedTeam.id,
          title: `${savedTeam.name} · Team Chat`,
          participantIds: savedTeam.members.map((m) => m.id),
          unreadCount: 0,
          lastMessageAt: new Date().toISOString(),
          lastMessagePreview: 'Team group chat created!',
          messages: [],
        },
        ...prev,
      ]);
    }

    setTeams((prev) => [savedTeam, ...prev]);
    setSelectedDashboardTeamId(savedTeam.id);
    setShowCreateModal(false);
    setActiveView('find-teams');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`Team "${savedTeam.name}" published to Find Teams!`);
  };

  const handleToggleJoin = async (team) => {
    const alreadyJoined = joinedTeamIds.includes(team.id);

    if (isRemoteMessagingAvailable(currentUser?.id)) {
      try {
        if (alreadyJoined) {
          await withdrawApplicationInSupabase(team.id, currentUser.id);
          setJoinedTeamIds((prev) => prev.filter((id) => id !== team.id));
          setApplications((prev) =>
            prev.filter(
              (a) => !(a.teamId === team.id && a.applicantId === currentUser.id)
            )
          );
          showToast(`Cancelled join request for ${team.name}.`);
          return;
        }

        const { isFull, maxMembers } = getTeamVacancy(team);
        if (isFull) {
          showToast(`${team.name} is already full (${maxMembers}/${maxMembers} members).`);
          return;
        }

        const appliedRole =
          currentUser?.role && currentUser.role !== 'Builder'
            ? currentUser.role
            : team.neededRoles[0] || 'Member';

        const created = await createApplicationInSupabase({
          teamId: team.id,
          applicantId: currentUser.id,
          appliedRole,
        });

        setJoinedTeamIds((prev) => [...prev, team.id]);
        if (created) {
          setApplications((prev) => [
            {
              id: created.id,
              teamId: team.id,
              applicantId: currentUser.id,
              name: currentUser.name,
              email: currentUser.email,
              college: currentUser.college || '',
              initials: getInitials(currentUser.name),
              tone: 'ice',
              appliedRole,
              experienceLevel: currentUser.experienceLevel || 'Intermediate',
              skills: currentUser.skills || [],
              linkedinUrl: currentUser.linkedinUrl || '',
              status: 'pending',
              availabilityWindows: currentUser.availabilityWindows ?? [],
              timezone: currentUser.timezone ?? '',
              workMode: currentUser.workMode ?? '',
              readyToCommit: Boolean(currentUser.readyToCommit),
            },
            ...prev,
          ]);
        }
        showToast(`Join request sent to ${team.name}!`);
      } catch (err) {
        showToast(err?.message || 'Could not update join request.');
      }
      return;
    }

    // Local preview mode fallback
    if (alreadyJoined) {
      const appId = `user-app-${team.id}`;
      const existingApp = applications.find((app) => app.id === appId);
      setJoinedTeamIds((prev) => prev.filter((id) => id !== team.id));
      setApplications((prev) => prev.filter((app) => app.id !== appId));
      if (existingApp?.status === 'accepted') {
        setTeams((prev) =>
          prev.map((item) =>
            item.id === team.id
              ? normalizeTeam({
                  ...item,
                  membersCount: Math.max(1, item.membersCount - 1),
                  members: item.members.filter((m) => m.id !== appId),
                })
              : item
          )
        );
      }
      showToast(`Cancelled join request for ${team.name}.`);
      return;
    }

    const { isFull, maxMembers } = getTeamVacancy(team);
    if (isFull) {
      showToast(`${team.name} is already full (${maxMembers}/${maxMembers} members).`);
      return;
    }

    setJoinedTeamIds((prev) => [...prev, team.id]);

    const applicantName = currentUser?.name || 'Guest Student';
    const newApplication = {
      id: `user-app-${team.id}`,
      teamId: team.id,
      name: applicantName,
      email: currentUser?.email || 'student@university.edu',
      college: currentUser?.college || '',
      initials: getInitials(applicantName) || 'GS',
      tone: 'ice',
      appliedRole:
        currentUser?.role && currentUser.role !== 'Builder'
          ? currentUser.role
          : team.neededRoles[0] || 'Frontend',
      experienceLevel: currentUser?.experienceLevel || 'Beginner',
      skills:
        currentUser?.skills?.length > 0
          ? currentUser.skills
          : team.skills.slice(0, 2),
      linkedinUrl: currentUser?.linkedinUrl || '',
      cvStoragePath: currentUser?.cvStoragePath || '',
      cvFileName: currentUser?.cvFileName || '',
      learningNote:
        currentUser?.learningNote ||
        'Sent a join request from Find Teams and eager to contribute.',
      availabilityWindows: currentUser?.availabilityWindows ?? [],
      timezone: currentUser?.timezone ?? '',
      workMode: currentUser?.workMode ?? '',
      readyToCommit: Boolean(currentUser?.readyToCommit),
      status: 'pending',
      githubUsername: currentUser?.githubUsername ?? '',
      githubEvidence: null,
    };

    setApplications((prev) => [
      newApplication,
      ...prev.filter((app) => app.id !== newApplication.id),
    ]);
    showToast(`Join request sent to ${team.name}!`);
  };

  const handleUpdateTeamSettings = async (teamId, patch) => {
    setTeams((prev) =>
      prev.map((team) =>
        team.id === teamId ? normalizeTeam({ ...team, ...patch }) : team
      )
    );
    if (isRemoteMessagingAvailable(currentUser?.id)) {
      try {
        await updateTeamInSupabase(teamId, patch);
        showToast('Team settings saved.');
      } catch (err) {
        showToast(err?.message || 'Failed to save team settings.');
      }
    } else {
      showToast('Team updated.');
    }
  };

  const handleAcceptApplicant = async (teamId, applicant) => {
    const team = teams.find((item) => item.id === teamId);
    if (!team) return;

    const vacancy = getTeamVacancy(team);
    if (vacancy.isFull) {
      showToast(
        `${team.name} is already full (${vacancy.maxMembers}/${vacancy.maxMembers} members).`
      );
      return;
    }

    if (isRemoteMessagingAvailable(currentUser?.id)) {
      try {
        await decideApplicationInSupabase({
          teamId,
          application: applicant,
          status: 'accepted',
          leaderId: currentUser.id,
        });
        await loadRemoteData(currentUser);
        showToast(`Accepted ${applicant.name} for ${applicant.appliedRole} on ${team.name}.`);
      } catch (err) {
        showToast(err?.message || 'Could not accept applicant. Team may be full.');
      }
      return;
    }

    setApplications((prev) =>
      prev.map((app) =>
        app.id === applicant.id ? { ...app, status: 'accepted' } : app
      )
    );

    setTeams((prev) =>
      prev.map((item) => {
        if (item.id !== teamId) return item;
        const alreadyMember = item.members.some((m) => m.id === applicant.id);
        if (alreadyMember) return item;
        return normalizeTeam({
          ...item,
          membersCount: item.membersCount + 1,
          members: [
            ...item.members,
            {
              id: applicant.id,
              name: applicant.name,
              role: applicant.appliedRole,
              preferredRole: applicant.appliedRole,
              experienceLevel: applicant.experienceLevel,
              college: applicant.college || '',
              linkedinUrl: applicant.linkedinUrl || '',
              cvStoragePath: applicant.cvStoragePath || '',
              cvFileName: applicant.cvFileName || '',
              privacySettings: applicant.privacySettings,
              skills: applicant.skills,
            },
          ],
        });
      })
    );

    showToast(
      `Accepted ${applicant.name} for ${applicant.appliedRole} on ${team.name}.`
    );
  };

  const handleRejectApplicant = async (applicant) => {
    if (isRemoteMessagingAvailable(currentUser?.id)) {
      try {
        await decideApplicationInSupabase({
          teamId: applicant.teamId,
          application: applicant,
          status: 'rejected',
          leaderId: currentUser.id,
        });
      } catch (err) {
        showToast(err?.message || 'Could not reject applicant.');
        return;
      }
    }

    setApplications((prev) =>
      prev.map((app) =>
        app.id === applicant.id ? { ...app, status: 'rejected' } : app
      )
    );
    showToast(`Marked ${applicant.name} as rejected. You can undo anytime.`);
  };

  const handleResetDecision = async (teamId, applicant) => {
    if (isRemoteMessagingAvailable(currentUser?.id)) {
      try {
        await decideApplicationInSupabase({
          teamId,
          application: applicant,
          status: 'pending',
          leaderId: currentUser.id,
        });
        await loadRemoteData(currentUser);
        showToast(`${applicant.name} returned to pending review.`);
        return;
      } catch (err) {
        showToast(err?.message || 'Could not undo decision.');
        return;
      }
    }

    const wasAccepted = applicant.status === 'accepted';
    setApplications((prev) =>
      prev.map((app) =>
        app.id === applicant.id ? { ...app, status: 'pending' } : app
      )
    );

    if (wasAccepted) {
      setTeams((prev) =>
        prev.map((item) => {
          if (item.id !== teamId) return item;
          return normalizeTeam({
            ...item,
            membersCount: Math.max(1, item.membersCount - 1),
            members: item.members.filter((m) => m.id !== applicant.id),
          });
        })
      );
    }

    showToast(`${applicant.name} returned to pending review.`);
  };

  const handleAuthSuccess = (user, meta) => {
    setCurrentUser(user);
    setAuthModalMode(null);
    if (meta?.warning) {
      showToast(`Welcome, ${user.name}! ${meta.warning}`);
    } else {
      showToast(`Welcome to SkillSync, ${user.name}!`);
    }
    if (isRemoteMessagingAvailable(user?.id)) {
      loadRemoteData(user);
    }
  };

  const handleLogout = async () => {
    if (isSupabaseConfigured && supabase?.auth) {
      await supabase.auth.signOut().catch(() => {});
    }
    setCurrentUser(null);
    setIsLiveBackend(false);
    showToast('Signed out.');
  };

  const handleSaveProfile = async (updatedProfile) => {
    if (isRemoteMessagingAvailable(currentUser?.id)) {
      try {
        const saved = await updateUserProfile(currentUser.id, updatedProfile);
        setCurrentUser(saved);
        setProfileModalState((prev) =>
          prev ? { ...prev, profile: saved } : null
        );
        showToast('Profile saved to Supabase.');
      } catch (err) {
        showToast(err?.message || 'Failed to save profile changes.');
      }
      return;
    }

    setCurrentUser(updatedProfile);
    setProfileModalState((prev) =>
      prev ? { ...prev, profile: updatedProfile } : null
    );
    showToast('Profile updated.');
  };

  const handleSelectConversation = (conversationId) => {
    setActiveConversationId(conversationId);
    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
    );
  };

  const handleSendMessage = async (conversationId, body) => {
    const senderId = currentUser?.id || 'local-current-user';
    const senderName = currentUser?.name || 'You';

    if (isRemoteMessagingAvailable(currentUser?.id)) {
      const saved = await sendRemoteMessage({
        conversationId,
        senderId: currentUser.id,
        body,
      });
      if (saved) {
        setConversations((prev) =>
          prev
            .map((c) => {
              if (c.id !== conversationId) return c;
              if ((c.messages ?? []).some((m) => m.id === saved.id)) return c;
              return {
                ...c,
                lastMessageAt: saved.created_at,
                lastMessagePreview: saved.body,
                unreadCount: 0,
                messages: [
                  ...(c.messages ?? []),
                  {
                    id: saved.id,
                    conversationId: saved.conversation_id,
                    senderId: saved.sender_id,
                    senderName,
                    senderInitials: getInitials(senderName),
                    senderTone: 'steel',
                    body: saved.body,
                    createdAt: saved.created_at,
                  },
                ],
              };
            })
            .sort(
              (a, b) =>
                new Date(b.lastMessageAt || 0).getTime() -
                new Date(a.lastMessageAt || 0).getTime()
            )
        );
      }
      return;
    }

    // Preview mode local persistence
    const nowIso = new Date().toISOString();
    const newMsg = {
      id: `msg-${Date.now()}`,
      conversationId,
      senderId,
      senderName,
      senderInitials: getInitials(senderName),
      senderTone: 'steel',
      body,
      createdAt: nowIso,
    };

    setConversations((prev) =>
      prev
        .map((c) =>
          c.id === conversationId
            ? {
                ...c,
                lastMessageAt: nowIso,
                lastMessagePreview: body,
                unreadCount: 0,
                messages: [...(c.messages ?? []), newMsg],
              }
            : c
        )
        .sort(
          (a, b) =>
            new Date(b.lastMessageAt || 0).getTime() -
            new Date(a.lastMessageAt || 0).getTime()
        )
    );
  };

  const handleStartDirectChat = async (targetUser) => {
    if (!targetUser?.id) return;
    setActiveTeamDetailsId(null);

    if (isRemoteMessagingAvailable(currentUser?.id)) {
      const convo = await createOrGetRemoteDirectConversation({
        currentUserId: currentUser.id,
        targetUserId: targetUser.id,
        title: targetUser.name,
      });
      if (convo?.id) {
        const refreshed = await fetchConversationsForUser(currentUser.id);
        if (refreshed) setConversations(refreshed);
        setActiveConversationId(convo.id);
        handleNavigate('messages');
      }
      return;
    }

    // Local preview mode
    const existing = conversations.find(
      (c) => c.type === 'direct' && c.participantIds?.includes(targetUser.id)
    );
    if (existing) {
      setActiveConversationId(existing.id);
      handleNavigate('messages');
      return;
    }

    const newConvo = {
      id: `conv-dm-${targetUser.id}`,
      type: 'direct',
      title: targetUser.name,
      participantIds: [currentUser?.id || 'local-current-user', targetUser.id],
      otherParticipant: targetUser,
      unreadCount: 0,
      lastMessageAt: new Date().toISOString(),
      lastMessagePreview: '',
      messages: [],
    };
    setConversations((prev) => [newConvo, ...prev]);
    setActiveConversationId(newConvo.id);
    handleNavigate('messages');
  };

  const handleOpenTeamChat = async (team) => {
    if (!team?.id) return;
    setActiveTeamDetailsId(null);

    if (isRemoteMessagingAvailable(currentUser?.id)) {
      try {
        const convo = await ensureRemoteTeamConversation({
          teamId: team.id,
          teamName: team.name,
          currentUserId: currentUser.id,
        });
        if (convo?.id) {
          const refreshed = await fetchConversationsForUser(currentUser.id);
          if (refreshed) setConversations(refreshed);
          setActiveConversationId(convo.id);
          handleNavigate('messages');
        }
      } catch (err) {
        showToast(err?.message || 'Only authorized team members can access this chat.');
      }
      return;
    }

    const existing = conversations.find(
      (c) => c.type === 'team' && c.teamId === team.id
    );
    if (existing) {
      setActiveConversationId(existing.id);
      handleNavigate('messages');
      return;
    }

    const newConvo = {
      id: `conv-team-${team.id}`,
      type: 'team',
      teamId: team.id,
      title: `${team.name} · Team Chat`,
      participantIds: (team.members ?? []).map((m) => m.id),
      unreadCount: 0,
      lastMessageAt: new Date().toISOString(),
      lastMessagePreview: '',
      messages: [],
    };
    setConversations((prev) => [newConvo, ...prev]);
    setActiveConversationId(newConvo.id);
    handleNavigate('messages');
  };

  const handleOpenOwnProfile = () => {
    if (!currentUser) {
      setAuthModalMode('login');
      return;
    }
    setProfileModalState({
      profile: currentUser,
      isOwner: true,
      isAuthorizedLeader: true,
      isTeammate: true,
      initialEditMode: false,
    });
  };

  const handleOpenMemberProfile = (member, accessFlags = {}) => {
    setProfileModalState({
      profile: member,
      isOwner: Boolean(accessFlags.isOwner),
      isAuthorizedLeader: Boolean(accessFlags.isAuthorizedLeader),
      isTeammate: Boolean(accessFlags.isTeammate),
      initialEditMode: false,
    });
  };

  return (
    <div className="app-shell">
      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        onOpenCreateTeam={() => setShowCreateModal(true)}
        onOpenAuth={() => setAuthModalMode('login')}
        onOpenProfile={handleOpenOwnProfile}
        currentUser={currentUser}
        onLogout={handleLogout}
        pendingApplicantsCount={pendingApplicantsCount}
        unreadMessagesCount={unreadMessagesCount}
      />

      <main className="app-main">
        {activeView === 'team-dashboard' ? (
          <TeamLeaderDashboard
            teams={teams}
            applications={applications}
            selectedTeamId={selectedDashboardTeamId}
            onSelectTeam={setSelectedDashboardTeamId}
            onUpdateTeamSettings={handleUpdateTeamSettings}
            onAcceptApplicant={handleAcceptApplicant}
            onRejectApplicant={handleRejectApplicant}
            onResetDecision={handleResetDecision}
            onViewTeam={(team) => setActiveTeamDetailsId(team.id)}
            onBackHome={() => handleNavigate('home')}
            onOpenFindTeams={() => handleNavigate('find-teams')}
            isLiveBackend={isLiveBackend}
          />
        ) : activeView === 'messages' ? (
          <MessagesView
            currentUser={currentUser}
            teams={teams}
            conversations={conversations}
            activeConversationId={activeConversationId}
            directoryUsers={directoryUsers}
            loading={convoLoading}
            messagesLoading={messagesLoading}
            error={messagingError}
            onRetryLoad={() => currentUser && loadRemoteData(currentUser)}
            onSelectConversation={handleSelectConversation}
            onSendMessage={handleSendMessage}
            onStartDirectChat={handleStartDirectChat}
            onOpenTeamChat={handleOpenTeamChat}
            onViewTeam={(team) => setActiveTeamDetailsId(team.id)}
            onOpenAuth={() => setAuthModalMode('login')}
            onBackHome={() => handleNavigate('home')}
          />
        ) : activeView === 'find-teams' ? (
          <FindTeamsView
            teams={teams}
            joinedTeamIds={joinedTeamIds}
            applicantCountsByTeam={applicantCountsByTeam}
            onToggleJoin={handleToggleJoin}
            onReviewApplicants={handleReviewApplicants}
            onViewTeam={(team) => setActiveTeamDetailsId(team.id)}
            onOpenCreateTeam={() => setShowCreateModal(true)}
            onBackHome={() => handleNavigate('home')}
          />
        ) : (
          <>
            <Hero
              featuredTeam={teams.find((t) => t.id === 'team-1') ?? teams[0] ?? null}
              onFindTeam={() => handleNavigate('find-teams')}
              onCreateTeam={() => setShowCreateModal(true)}
            />
            <HowItWorks onStepAction={handleStepAction} />
            <Features
              onFindTeam={() => handleNavigate('find-teams')}
              onCreateTeam={() => setShowCreateModal(true)}
            />
          </>
        )}
      </main>

      <Footer
        onNavigate={handleNavigate}
        onOpenCreateTeam={() => setShowCreateModal(true)}
        onOpenAuth={() => setAuthModalMode('login')}
      />

      {showCreateModal && (
        <CreateTeamModal
          currentUser={currentUser}
          onClose={() => setShowCreateModal(false)}
          onCreateTeam={handleCreateTeam}
        />
      )}

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => setAuthModalMode(null)}
          onAuthSuccess={handleAuthSuccess}
        />
      )}

      {activeTeamDetails && (
        <TeamDetailsModal
          team={activeTeamDetails}
          currentUser={currentUser}
          hasJoined={joinedTeamIds.includes(activeTeamDetails.id)}
          onClose={() => setActiveTeamDetailsId(null)}
          onToggleJoin={handleToggleJoin}
          onUpdateTeam={handleUpdateTeamSettings}
          onOpenMemberProfile={handleOpenMemberProfile}
          onMessageMember={handleStartDirectChat}
          onOpenTeamChat={handleOpenTeamChat}
        />
      )}

      {profileModalState && (
        <MemberProfileModal
          profile={profileModalState.profile}
          isOwner={profileModalState.isOwner}
          isAuthorizedLeader={profileModalState.isAuthorizedLeader}
          isTeammate={profileModalState.isTeammate}
          initialEditMode={profileModalState.initialEditMode}
          onClose={() => setProfileModalState(null)}
          onSaveProfile={handleSaveProfile}
          onMessageMember={handleStartDirectChat}
        />
      )}

      {toastMessage && (
        <div className="toast-banner" role="status" aria-live="polite">
          <CheckCircleIcon size={18} />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default App;
