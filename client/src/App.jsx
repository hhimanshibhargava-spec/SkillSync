import { useEffect, useState } from 'react';
import AuthModal from './components/AuthModal';
import CreateTeamModal from './components/CreateTeamModal';
import Features from './components/Features';
import FindTeamsView from './components/FindTeamsView';
import Footer from './components/Footer';
import Hero from './components/Hero';
import HowItWorks from './components/HowItWorks';
import { CheckCircleIcon } from './components/Icons';
import Navbar from './components/Navbar';
import { INITIAL_TEAMS } from './data/mockData';
import { getTeamVacancy, normalizeTeam } from './utils/teamUtils';
import './App.css';

function App() {
  const [activeView, setActiveView] = useState('home');
  const [teams, setTeams] = useState(() => INITIAL_TEAMS.map(normalizeTeam));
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

  const handleNavigate = (view) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    setShowCreateModal(false);
    setActiveView('find-teams');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setToastMessage(`Team "${normalized.name}" published to Find Teams!`);
  };

  const handleToggleJoin = (team) => {
    const alreadyJoined = joinedTeamIds.includes(team.id);
    if (alreadyJoined) {
      setJoinedTeamIds((prev) => prev.filter((id) => id !== team.id));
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
    setToastMessage(`Join request sent to ${team.name}!`);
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
      />

      <main className="app-main">
        {activeView === 'home' ? (
          <>
            <Hero
              onFindTeam={() => handleNavigate('find-teams')}
              onCreateTeam={() => setShowCreateModal(true)}
            />
            <HowItWorks onStepAction={handleStepAction} />
            <Features
              onFindTeam={() => handleNavigate('find-teams')}
              onCreateTeam={() => setShowCreateModal(true)}
            />
          </>
        ) : (
          <FindTeamsView
            teams={teams}
            joinedTeamIds={joinedTeamIds}
            onToggleJoin={handleToggleJoin}
            onOpenCreateTeam={() => setShowCreateModal(true)}
            onBackHome={() => handleNavigate('home')}
          />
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
