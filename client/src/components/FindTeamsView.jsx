import { useState } from 'react';
import { ROLE_OPTIONS } from '../data/mockData';
import { getTeamVacancy } from '../utils/teamUtils';
import { CheckCircleIcon, PlusIcon, SearchIcon } from './Icons';
import './FindTeamsView.css';

export default function FindTeamsView({
  teams,
  joinedTeamIds,
  applicantCountsByTeam = {},
  onToggleJoin,
  onReviewApplicants,
  onOpenCreateTeam,
  onBackHome,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('All');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTeams = teams.filter((team) => {
    const matchesRole =
      selectedRole === 'All' || team.neededRoles.includes(selectedRole);

    if (!matchesRole) return false;
    if (!normalizedQuery) return true;

    const haystack = [
      team.name,
      team.hackathon,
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
              Browse open student squads looking for complementary skills and
              send a request to join.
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
          <div className="search-input-wrap">
            <SearchIcon size={18} />
            <input
              type="search"
              className="search-input"
              placeholder="Search by team, hackathon, skill (e.g. React, Python)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search teams"
            />
          </div>

          <div className="role-filter-row" role="group" aria-label="Filter by needed role">
            {['All', ...ROLE_OPTIONS].map((role) => (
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
              idea.
            </p>
            <div className="empty-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedRole('All');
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

              return (
                <article key={team.id} className="team-card">
                  <div className="team-card-top">
                    <div>
                      <p className="team-hackathon">{team.hackathon}</p>
                      <h2 className="team-name">{team.name}</h2>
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

                  <p className="team-description">{team.description}</p>

                  <div className="team-meta-block">
                    <span className="team-meta-label">Looking for:</span>
                    <div className="team-badges">
                      {team.neededRoles.map((role) => (
                        <span key={role} className="needed-role-badge">
                          {role}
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
                      {onReviewApplicants && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onReviewApplicants(team.id)}
                        >
                          Review Applicants ({applicantCountsByTeam[team.id] ?? 0})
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
