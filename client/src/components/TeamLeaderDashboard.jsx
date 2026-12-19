import { useEffect, useMemo, useState } from 'react';
import {
  IS_PREVIEW_MODE,
  screenApplicantsForRole,
} from '../services/recommendationService';
import {
  getTeamVacancy,
  normalizeProjectDomain,
} from '../utils/teamUtils';
import ApplicantCard from './ApplicantCard';
import { AlertCircleIcon, RefreshIcon, SparklesIcon, UsersIcon } from './Icons';
import MentorshipPairingPanel from './MentorshipPairingPanel';
import './TeamLeaderDashboard.css';

export default function TeamLeaderDashboard({
  teams,
  applications,
  selectedTeamId,
  onSelectTeam,
  onUpdateTeamSettings,
  onAcceptApplicant,
  onRejectApplicant,
  onResetDecision,
  onViewTeam,
  onBackHome,
  onOpenFindTeams,
  isLiveBackend = false,
}) {
  const activeTeam = useMemo(() => {
    if (!teams.length) return null;
    return teams.find((team) => team.id === selectedTeamId) ?? teams[0];
  }, [teams, selectedTeamId]);

  const teamApplicants = useMemo(() => {
    if (!activeTeam) return [];
    return applications.filter((app) => app.teamId === activeTeam.id);
  }, [applications, activeTeam]);

  const availableRoles = useMemo(() => {
    const roles = new Set([
      ...(activeTeam?.neededRoles ?? []),
      ...teamApplicants.map((app) => app.appliedRole),
    ]);
    return ['All', ...roles];
  }, [activeTeam, teamApplicants]);

  const [roleFilter, setRoleFilter] = useState('All');
  const [sortBy, setSortBy] = useState('score');
  const [screenState, setScreenState] = useState({
    loading: true,
    error: '',
    data: null,
  });
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Default to the first needed role that has multiple applicants when switching teams
  useEffect(() => {
    if (!activeTeam) return;
    const roleCounts = teamApplicants.reduce((acc, app) => {
      acc[app.appliedRole] = (acc[app.appliedRole] ?? 0) + 1;
      return acc;
    }, {});
    const bestRole = Object.entries(roleCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (bestRole && roleCounts[bestRole] >= 2) {
      setRoleFilter(bestRole);
    } else {
      setRoleFilter('All');
    }
  }, [activeTeam?.id]);

  // Run explainable AI screening & mentorship pairing via service facade
  useEffect(() => {
    let cancelled = false;
    setScreenState((prev) => ({ ...prev, loading: true, error: '' }));

    screenApplicantsForRole({
      team: activeTeam,
      applicants: teamApplicants,
      roleFilter,
      delayMs: 220,
    })
      .then((data) => {
        if (!cancelled) {
          setScreenState({ loading: false, error: '', data });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setScreenState({
            loading: false,
            error: err?.message || 'Could not screen applicants right now.',
            data: null,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTeam, teamApplicants, roleFilter, refreshNonce]);

  const sortedApplicants = useMemo(() => {
    const items = [...(screenState.data?.rankedApplicants ?? [])];
    if (sortBy === 'beginner') {
      items.sort((a, b) => {
        const aBeg = a.applicant.experienceLevel === 'Beginner' ? 1 : 0;
        const bBeg = b.applicant.experienceLevel === 'Beginner' ? 1 : 0;
        if (bBeg !== aBeg) return bBeg - aBeg;
        return b.compatibilityScore - a.compatibilityScore;
      });
    } else if (sortBy === 'availability') {
      items.sort((a, b) => {
        const aReady = a.applicant.readyToCommit ? 1 : 0;
        const bReady = b.applicant.readyToCommit ? 1 : 0;
        if (bReady !== aReady) return bReady - aReady;
        const aWin = a.applicant.availabilityWindows?.length ?? 0;
        const bWin = b.applicant.availabilityWindows?.length ?? 0;
        if (bWin !== aWin) return bWin - aWin;
        return b.compatibilityScore - a.compatibilityScore;
      });
    }
    return items;
  }, [screenState.data, sortBy]);

  const pendingCount = teamApplicants.filter((a) => a.status === 'pending').length;
  const acceptedCount = teamApplicants.filter((a) => a.status === 'accepted').length;
  const rejectedCount = teamApplicants.filter((a) => a.status === 'rejected').length;
  const vacancy = activeTeam ? getTeamVacancy(activeTeam) : null;

  return (
    <section className="dashboard-section">
      <div className="container">
        <div className="dashboard-header">
          <div>
            <button
              type="button"
              className="back-home-link"
              onClick={onBackHome}
            >
              ← Back to Home
            </button>
            <div className="dashboard-title-row">
              <h1 className="dashboard-title">Team Selection Dashboard</h1>
              {!isLiveBackend && IS_PREVIEW_MODE && (
                <span className="preview-mode-pill">Preview · Local Data</span>
              )}
              {isLiveBackend && (
                <span className="preview-mode-pill">Supabase Live</span>
              )}
            </div>
            <p className="dashboard-subtitle">
              Compare applicants side by side with explainable AI scores,
              supporting project evidence, beginner-friendly fairness, and
              mentorship pairing.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setRefreshNonce((n) => n + 1)}
            disabled={screenState.loading}
          >
            <RefreshIcon size={15} />
            <span>Re-run Screening</span>
          </button>
        </div>

        {/* Team Selector & Fairness Toggles */}
        {activeTeam && (
          <div className="dashboard-team-bar">
            <div className="team-select-group">
              <label className="team-select-label" htmlFor="dashboard-team-select">
                Active Team
              </label>
              <select
                id="dashboard-team-select"
                className="form-select team-select-input"
                value={activeTeam.id}
                onChange={(e) => onSelectTeam(e.target.value)}
              >
                {teams.map((team) => {
                  const count = applications.filter(
                    (app) => app.teamId === team.id
                  ).length;
                  return (
                    <option key={team.id} value={team.id}>
                      {team.name} — {team.hackathon} ({count} applicants)
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="team-policy-toggles">
              <span className="team-size-badge" style={{ alignSelf: 'center' }}>
                {normalizeProjectDomain(activeTeam.projectDomain || activeTeam.domain)}
              </span>

              {onViewTeam && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onViewTeam(activeTeam)}
                >
                  <UsersIcon size={14} />
                  <span>Team &amp; Members</span>
                </button>
              )}

              <label className="policy-toggle">
                <input
                  type="checkbox"
                  checked={activeTeam.acceptsBeginners !== false}
                  onChange={(e) =>
                    onUpdateTeamSettings(activeTeam.id, {
                      acceptsBeginners: e.target.checked,
                    })
                  }
                />
                <span>Accepts beginners</span>
              </label>

              <label className="policy-toggle">
                <input
                  type="checkbox"
                  checked={Boolean(activeTeam.requiresMentorship)}
                  onChange={(e) =>
                    onUpdateTeamSettings(activeTeam.id, {
                      requiresMentorship: e.target.checked,
                    })
                  }
                />
                <span>Requires mentorship pairing</span>
              </label>
            </div>
          </div>
        )}

        {/* Summary Metrics */}
        {activeTeam && vacancy && (
          <div className="dashboard-stats-row">
            <div className="stat-card">
              <span className="stat-label">Team Capacity</span>
              <span className="stat-value">
                {vacancy.currentMembers}/{vacancy.maxMembers}
              </span>
              <span className="stat-hint">
                {vacancy.isFull
                  ? 'Full (0 spots left)'
                  : `${vacancy.spotsLeft} open ${
                      vacancy.spotsLeft === 1 ? 'spot' : 'spots'
                    }`}
              </span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Pending Review</span>
              <span className="stat-value">{pendingCount}</span>
              <span className="stat-hint">No auto-rejections</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Accepted</span>
              <span className="stat-value is-accent">{acceptedCount}</span>
              <span className="stat-hint">Leader-approved</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Rejected</span>
              <span className="stat-value">{rejectedCount}</span>
              <span className="stat-hint">Can undo anytime</span>
            </div>
          </div>
        )}

        {/* Role & Sort Controls */}
        <div className="dashboard-controls">
          <div
            className="role-filter-row"
            role="group"
            aria-label="Filter applicants by role"
          >
            {availableRoles.map((role) => {
              const count =
                role === 'All'
                  ? teamApplicants.length
                  : teamApplicants.filter((a) => a.appliedRole === role).length;
              return (
                <button
                  key={role}
                  type="button"
                  className={`role-filter-pill ${
                    roleFilter === role ? 'is-active' : ''
                  }`}
                  onClick={() => setRoleFilter(role)}
                >
                  {role} ({count})
                </button>
              );
            })}
          </div>

          <div className="sort-control">
            <label htmlFor="applicant-sort-select" className="sort-label">
              Sort by
            </label>
            <select
              id="applicant-sort-select"
              className="form-select sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="score">AI Compatibility Score</option>
              <option value="beginner">Beginner-Friendly First</option>
              <option value="availability">Availability &amp; Commitment</option>
            </select>
          </div>
        </div>

        {/* Loading State */}
        {screenState.loading && (
          <div className="dashboard-loading" aria-live="polite">
            <div className="loading-banner">
              <SparklesIcon size={16} />
              <span>Analyzing skills, evidence, fairness, and mentorship pairings...</span>
            </div>
            <div className="skeleton-card" />
            <div className="skeleton-card" />
          </div>
        )}

        {/* Error State */}
        {!screenState.loading && screenState.error && (
          <div className="dashboard-error-state" role="alert">
            <AlertCircleIcon size={22} />
            <div>
              <h3>Screening unavailable</h3>
              <p>{screenState.error}</p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setRefreshNonce((n) => n + 1)}
            >
              Retry
            </button>
          </div>
        )}

        {/* Ready State */}
        {!screenState.loading && !screenState.error && (
          <>
            <MentorshipPairingPanel mentorship={screenState.data?.mentorship} />

            {sortedApplicants.length === 0 ? (
              <div className="empty-teams-state">
                <h3>No applicants for this filter yet</h3>
                <p>
                  Share your team in Find Teams or switch the role filter to
                  review other incoming requests.
                </p>
                <div className="empty-actions">
                  {roleFilter !== 'All' && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setRoleFilter('All')}
                    >
                      Show All Roles
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={onOpenFindTeams}
                  >
                    Browse Find Teams
                  </button>
                </div>
              </div>
            ) : (
              <div className="applicants-list">
                {sortedApplicants.map((entry) => (
                  <ApplicantCard
                    key={entry.applicant.id}
                    entry={entry}
                    isTeamFull={Boolean(vacancy?.isFull)}
                    onAccept={(app) => onAcceptApplicant(activeTeam.id, app)}
                    onReject={(app) => onRejectApplicant(app)}
                    onResetDecision={(app) => onResetDecision(activeTeam.id, app)}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
