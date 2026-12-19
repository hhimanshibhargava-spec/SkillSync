import { useState } from 'react';
import { CloseIcon, MenuIcon, SkillSyncLogo } from './Icons';
import './Navbar.css';

export default function Navbar({
  activeView,
  onNavigate,
  onOpenCreateTeam,
  onOpenAuth,
  onOpenProfile,
  currentUser,
  onLogout,
  pendingApplicantsCount = 0,
  unreadMessagesCount = 0,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (view) => {
    setMobileMenuOpen(false);
    onNavigate(view);
  };

  const handleCreateClick = () => {
    setMobileMenuOpen(false);
    onOpenCreateTeam();
  };

  const handleAuthClick = () => {
    setMobileMenuOpen(false);
    onOpenAuth();
  };

  return (
    <header className="navbar-wrapper">
      <div className="container navbar">
        <button
          type="button"
          className="navbar-brand"
          onClick={() => handleNavClick('home')}
          aria-label="SkillSync Home"
        >
          <SkillSyncLogo size={34} />
          <span className="navbar-brand-text">
            Skill<span className="navbar-brand-accent">Sync</span>
          </span>
        </button>

        <nav className="navbar-links" aria-label="Main navigation">
          <button
            type="button"
            className={`nav-link ${activeView === 'home' ? 'is-active' : ''}`}
            onClick={() => handleNavClick('home')}
          >
            Home
          </button>
          <button
            type="button"
            className={`nav-link ${activeView === 'find-teams' ? 'is-active' : ''}`}
            onClick={() => handleNavClick('find-teams')}
          >
            Find Teams
          </button>
          <button
            type="button"
            className={`nav-link ${activeView === 'team-dashboard' ? 'is-active' : ''}`}
            onClick={() => handleNavClick('team-dashboard')}
          >
            <span>Applicants</span>
            {pendingApplicantsCount > 0 && (
              <span className="nav-count-badge" aria-label={`${pendingApplicantsCount} pending applicants`}>
                {pendingApplicantsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`nav-link ${activeView === 'messages' ? 'is-active' : ''}`}
            onClick={() => handleNavClick('messages')}
          >
            <span>Messages</span>
            {unreadMessagesCount > 0 && (
              <span className="nav-count-badge" aria-label={`${unreadMessagesCount} unread messages`}>
                {unreadMessagesCount}
              </span>
            )}
          </button>
          <button
            type="button"
            className="nav-link"
            onClick={handleCreateClick}
          >
            Create Team
          </button>
        </nav>

        <div className="navbar-actions">
          {currentUser ? (
            <div className="user-pill">
              <button
                type="button"
                onClick={onOpenProfile}
                title="View or edit your profile"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 9,
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span className="user-avatar" aria-hidden="true">
                  {currentUser.name?.charAt(0).toUpperCase() || '?'}
                </span>
                <div className="user-meta">
                  <span className="user-name">{currentUser.name}</span>
                  <span className="user-role">{currentUser.role}</span>
                </div>
              </button>
              <button
                type="button"
                className="btn-signout"
                onClick={onLogout}
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleAuthClick}
            >
              Login / Register
            </button>
          )}
        </div>

        <button
          type="button"
          className="mobile-menu-toggle"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <CloseIcon size={22} /> : <MenuIcon size={22} />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="mobile-drawer">
          <div className="container mobile-drawer-inner">
            <button
              type="button"
              className={`mobile-nav-link ${activeView === 'home' ? 'is-active' : ''}`}
              onClick={() => handleNavClick('home')}
            >
              Home
            </button>
            <button
              type="button"
              className={`mobile-nav-link ${activeView === 'find-teams' ? 'is-active' : ''}`}
              onClick={() => handleNavClick('find-teams')}
            >
              Find Teams
            </button>
            <button
              type="button"
              className={`mobile-nav-link ${activeView === 'team-dashboard' ? 'is-active' : ''}`}
              onClick={() => handleNavClick('team-dashboard')}
            >
              Applicants{pendingApplicantsCount > 0 ? ` (${pendingApplicantsCount})` : ''}
            </button>
            <button
              type="button"
              className={`mobile-nav-link ${activeView === 'messages' ? 'is-active' : ''}`}
              onClick={() => handleNavClick('messages')}
            >
              Messages{unreadMessagesCount > 0 ? ` (${unreadMessagesCount})` : ''}
            </button>
            <button
              type="button"
              className="mobile-nav-link"
              onClick={handleCreateClick}
            >
              Create Team
            </button>
            <div className="mobile-drawer-footer">
              {currentUser ? (
                <div className="mobile-user-row">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenProfile?.();
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span className="user-name">
                      {currentUser.name} ({currentUser.role}) · Edit Profile
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onLogout();
                    }}
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary mobile-auth-btn"
                  onClick={handleAuthClick}
                >
                  Login / Register
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
