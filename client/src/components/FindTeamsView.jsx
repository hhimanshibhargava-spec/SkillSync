import { useMemo, useState } from 'react';
import { ROLE_OPTIONS } from '../data/mockData';
import {
  IDEA_DOMAINS,
  getRoleSlotSummary,
  getTeamVacancy,
  normalizeProjectDomain,
} from '../utils/teamUtils';
import { CheckCircleIcon, PlusIcon, SearchIcon, UsersIcon } from './Icons';
import './FindTeamsView.css';

export default function FindTeamsView({
  teams,
  joinedTeamIds,
  applicantCountsByTeam = {},
  onToggleJoin,
  onReviewApplicants,
  onViewTeam,
  onOpenCreateTeam,
  onBackHome,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('All');
  const [selectedDomain, setSelectedDomain] = useState('All');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Combine standard roles + any organizer-defined custom roles across teams
  const roleFilterOptions = useMemo(() => {
    const customRoles = new Set();
    for (const team of teams) {
      for (const r of team.neededRoles ?? []) {
        if (!ROLE_OPTIONS.some((std) => std.toLowerCase() === r.toLowerCase())) {
          customRoles.add(r);
        }
      }
    }
    return ['All', ...ROLE_OPTIONS, ...customRoles];
  }, [teams]);

  // Combine standard domains + any custom domains created via "Other"
  const domainFilterOptions = useMemo(() => {
    const extras = new Set();
    for (const team of teams) {
      const dom = normalizeProjectDomain(team.projectDomain || team.domain);
      if (dom && !IDEA_DOMAINS.includes(dom)) {
        extras.add(dom);
      }
    }
    return ['All', ...IDEA_DOMAINS.filter((d) => d !== 'Other'), ...extras];
  }, [teams]);

  const filteredTeams = teams.filter((team) => {
    const teamDomain = normalizeProjectDomain(team.projectDomain || team.domain);
    const matchesDomain =
      selectedDomain === 'All' ||
      teamDomain.toLowerCase() === selectedDomain.toLowerCase();

    if (!matchesDomain) return false;

    const matchesRole =
      selectedRole === 'All' ||
      (team.neededRoles ?? []).some(
        (r) => r.toLowerCase() === selectedRole.toLowerCase()
      );

    if (!matchesRole) return false;
    if (!normalizedQuery) return true;

    const haystack = [
      team.name,
      team.hackathon,
      teamDomain,
      team.description,
      ...team.skills,
      ...team.neededRoles,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });

  return (
    <section className="find-teams-section">
      <div className="container">
        <div className="find-teams-header">
          <div>
            <button
              type="button"
              className="back-home-link"
              onClick={onBackHome}
            >
              ← Back to Home
            </button>
            <h1 className="find-teams-title">Find Your Hackathon Team</h1>
            <p className="find-teams-subtitle">
              Discover teams by project domain, required roles (including custom
              roles), and open capacity.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onOpenCreateTeam}
          >
            <PlusIcon size={17} />
            <span>Create a Team</span>
          </button>
        </div>

        <div className="find-teams-controls">
          <div className="find-teams-filter-bar">
            <div className="search-input-wrap">
              <SearchIcon size={18} />
              <input
                type="search"
                className="search-input"
                placeholder="Search by team, domain, hackathon, skill, or role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search teams"
              />
            </div>

            <select
              className="form-select domain-filter-select"
              value={selectedDomain}
              onChange={(e) => setSelectedDomain(e.target.value)}
              aria-label="Filter by project domain"
            >
              {domainFilterOptions.map((domain) => (
                <option key={domain} value={domain}>
                  {domain === 'All' ? 'All Project Domains' : domain}
                </option>
              ))}
            </select>
          </div>

          <div
            className="role-filter-row"
            role="group"
            aria-label="Filter by needed role"
          >
            {roleFilterOptions.map((role) => (
              <button
                key={role}
                type="button"
                className={`role-filter-pill ${
                  selectedRole === role ? 'is-active' : ''
                }`}
                onClick={() => setSelectedRole(role)}
              >
                {role}
              </button>
            ))}
          </div>
        </div>

        {filteredTeams.length === 0 ? (
          <div className="empty-teams-state">
            <h3>No matching teams found</h3>
            <p>
              Try clearing your filters or create a new team for your hackathon
              domain.
            </p>
            <div className="empty-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedRole('All');
                  setSelectedDomain('All');
                }}
              >
                Reset Filters
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onOpenCreateTeam}
              >
                Create a Team
              </button>
            </div>
          </div>
        ) : (
          <div className="teams-grid">
            {filteredTeams.map((team) => {
              const hasJoined = joinedTeamIds.includes(team.id);
              const { currentMembers, maxMembers, spotsLeft, isFull } =
                getTeamVacancy(team);
              const roleSlots = getRoleSlotSummary(team);
              const displayDomain = normalizeProjectDomain(
                team.projectDomain || team.domain
              );

              return (
                <article key={team.id} className="team-card">
                  <div className="team-card-top">
                    <div>
                      <p className="team-hackathon">{team.hackathon}</p>
                      <h2 className="team-name">{team.name}</h2>
                      <span className="team-domain-pill">{displayDomain}</span>
                    </div>
                    <div className="team-card-badges">
                      <span className="team-size-badge">
                        {currentMembers}/{maxMembers} members
                      </span>
                      <span className="team-match-badge">
                        {team.matchScore}% Match
                      </span>
                    </div>
                  </div>

                  {team.shareIdeaPublicly && team.description ? (
                    <p className="team-description">{team.description}</p>
                  ) : (
                    <p className="team-description">
                      Focusing on <strong>{displayDomain}</strong>. View team
                      details to inspect existing members, skills, and open role
                      requirements.
                    </p>
                  )}

                  <div className="team-meta-block">
                    <span className="team-meta-label">Looking for:</span>
                    <div className="team-badges">
                      {roleSlots.map((slot) => (
                        <span
                          key={slot.id || slot.role}
                          className={`needed-role-badge ${
                            slot.isCustom ? 'is-custom' : ''
                          }`}
                          title={slot.description || undefined}
                        >
                          {slot.role}
                          {slot.slots > 1 ? ` · ${slot.open} open` : ''}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="team-meta-block">
                    <span className="team-meta-label">Tech stack:</span>
                    <div className="team-badges">
                      {team.skills.map((skill) => (
                        <span key={skill} className="stack-chip">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>

                  {(team.acceptsBeginners || team.requiresMentorship) && (
                    <div className="team-badges">
                      {team.acceptsBeginners && (
                        <span className="team-policy-pill">
                          Beginner-Friendly
                        </span>
                      )}
                      {team.requiresMentorship && (
                        <span className="team-policy-pill is-mentor">
                          Mentorship Pairing
                        </span>
                      )}
                    </div>
                  )}

                  <div className="team-card-footer">
                    <span className="team-capacity">
                      Led by {team.lead} ·{' '}
                      {isFull
                        ? 'Full (0 spots left)'
                        : `${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} left`}
                    </span>
                    <div className="team-card-actions">
                      {onViewTeam && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onViewTeam(team)}
                        >
                          <UsersIcon size={14} />
                          <span>View Team</span>
                        </button>
                      )}
                      {onReviewApplicants && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onReviewApplicants(team.id)}
                        >
                          Applicants ({applicantCountsByTeam[team.id] ?? 0})
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isFull && !hasJoined}
                        className={`btn btn-sm ${
                          hasJoined
                            ? 'btn-joined'
                            : isFull
                              ? 'btn-full'
                              : 'btn-primary'
                        }`}
                        onClick={() => onToggleJoin(team)}
                      >
                        {hasJoined ? (
                          <>
                            <CheckCircleIcon size={15} />
                            <span>Request Sent</span>
                          </>
                        ) : isFull ? (
                          'Team Full'
                        ) : (
                          'Request to Join'
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
