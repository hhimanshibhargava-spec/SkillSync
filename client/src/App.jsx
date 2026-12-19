import { useEffect, useMemo, useState } from 'react';
import AuthModal from './components/AuthModal';
import CreateTeamModal from './components/CreateTeamModal';
import Features from './components/Features';
import FindTeamsView from './components/FindTeamsView';
import Footer from './components/Footer';
import Hero from './components/Hero';
import HowItWorks from './components/HowItWorks';
import { CheckCircleIcon } from './components/Icons';
import Navbar from './components/Navbar';
import TeamLeaderDashboard from './components/TeamLeaderDashboard';
import { INITIAL_APPLICATIONS, INITIAL_TEAMS } from './data/mockData';
import { getTeamVacancy, normalizeTeam } from './utils/teamUtils';
import './App.css';

function App() {
  const [activeView, setActiveView] = useState('home');
  const [teams, setTeams] = useState(() => INITIAL_TEAMS.map(normalizeTeam));
  const [applications, setApplications] = useState(INITIAL_APPLICATIONS);
  const [selectedDashboardTeamId, setSelectedDashboardTeamId] = useState('team-3');
  const [joinedTeamIds, setJoinedTeamIds] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(''), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const pendingApplicantsCount = useMemo(
    () => applications.filter((app) => app.status === 'pending').length,
    [applications]
  );

  const applicantCountsByTeam = useMemo(() => {
    return applications.reduce((acc, app) => {
      acc[app.teamId] = (acc[app.teamId] ?? 0) + 1;
      return acc;
    }, {});
  }, [applications]);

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

  const handleCreateTeam = (newTeam) => {
    const normalized = normalizeTeam(newTeam);
    setTeams((prev) => [normalized, ...prev]);
    setSelectedDashboardTeamId(normalized.id);
    setShowCreateModal(false);
    setActiveView('find-teams');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setToastMessage(`Team "${normalized.name}" published to Find Teams!`);
  };

  const handleToggleJoin = (team) => {
    const alreadyJoined = joinedTeamIds.includes(team.id);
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
      setToastMessage(`Cancelled join request for ${team.name}.`);
      return;
    }

    const { isFull, maxMembers } = getTeamVacancy(team);
    if (isFull) {
      setToastMessage(
        `${team.name} is already full (${maxMembers}/${maxMembers} members).`
      );
      return;
    }

    setJoinedTeamIds((prev) => [...prev, team.id]);

    const applicantName = currentUser?.name || 'Guest Student';
    const initials = applicantName
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const newApplication = {
      id: `user-app-${team.id}`,
      teamId: team.id,
      name: applicantName,
      email: currentUser?.email || 'student@university.edu',
      initials: initials || 'GS',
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
    setToastMessage(`Join request sent to ${team.name}!`);
  };

  const handleUpdateTeamSettings = (teamId, patch) => {
    setTeams((prev) =>
      prev.map((team) =>
        team.id === teamId ? normalizeTeam({ ...team, ...patch }) : team
      )
    );
  };

  const handleAcceptApplicant = (teamId, applicant) => {
    const team = teams.find((item) => item.id === teamId);
    if (!team) return;

    const vacancy = getTeamVacancy(team);
    if (vacancy.isFull) {
      setToastMessage(
        `${team.name} is already full (${vacancy.maxMembers}/${vacancy.maxMembers} members).`
      );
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
              experienceLevel: applicant.experienceLevel,
              skills: applicant.skills,
            },
          ],
        });
      })
    );

    setToastMessage(
      `Accepted ${applicant.name} for ${applicant.appliedRole} on ${team.name}.`
    );
  };

  const handleRejectApplicant = (applicant) => {
    setApplications((prev) =>
      prev.map((app) =>
        app.id === applicant.id ? { ...app, status: 'rejected' } : app
      )
    );
    setToastMessage(`Marked ${applicant.name} as rejected. You can undo anytime.`);
  };

  const handleResetDecision = (teamId, applicant) => {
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

    setToastMessage(`${applicant.name} returned to pending review.`);
  };

  const handleAuthSuccess = (user) => {
    setCurrentUser(user);
    setAuthModalMode(null);
    setToastMessage(`Welcome to SkillSync, ${user.name}!`);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setToastMessage('Signed out.');
  };

  return (
    <div className="app-shell">
      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        onOpenCreateTeam={() => setShowCreateModal(true)}
        onOpenAuth={() => setAuthModalMode('login')}
        currentUser={currentUser}
        onLogout={handleLogout}
        pendingApplicantsCount={pendingApplicantsCount}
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
            onBackHome={() => handleNavigate('home')}
            onOpenFindTeams={() => handleNavigate('find-teams')}
          />
        ) : activeView === 'find-teams' ? (
          <FindTeamsView
            teams={teams}
            joinedTeamIds={joinedTeamIds}
            applicantCountsByTeam={applicantCountsByTeam}
            onToggleJoin={handleToggleJoin}
            onReviewApplicants={handleReviewApplicants}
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
