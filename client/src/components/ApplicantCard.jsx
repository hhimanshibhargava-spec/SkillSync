import { useState } from 'react';
import { EVIDENCE_STATUS } from '../utils/matchingEngine';
import {
  CheckCircleIcon,
  ClockIcon,
  ExternalLinkIcon,
  GitHubIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserCheckIcon,
  UserXIcon,
} from './Icons';
import './ApplicantCard.css';

const EVIDENCE_META = {
  [EVIDENCE_STATUS.VERIFIED]: {
    label: 'Verified',
    className: 'is-verified',
  },
  [EVIDENCE_STATUS.PARTIALLY_SUPPORTED]: {
    label: 'Partially supported',
    className: 'is-partial',
  },
  [EVIDENCE_STATUS.CLAIMED_ONLY]: {
    label: 'Claimed only',
    className: 'is-claimed',
  },
};

export default function ApplicantCard({
  entry,
  isTeamFull,
  onAccept,
  onReject,
  onResetDecision,
}) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const {
    applicant,
    rank,
    compatibilityScore,
    breakdown,
    skillEvidenceList,
    evidenceSummary,
    reasons,
    beginnerFriendly,
    canGrowIntoRole,
    supportNeeded,
    availabilityNotes,
    mentorAssignment,
  } = entry;

  const isAccepted = applicant.status === 'accepted';
  const isRejected = applicant.status === 'rejected';
  const reposWithLinks = [
    ...new Map(
      skillEvidenceList
        .flatMap((item) => item.repos ?? [])
        .map((repo) => [repo.url || repo.name, repo])
    ).values(),
  ];

  return (
    <article
      className={`applicant-card ${isAccepted ? 'is-accepted' : ''} ${
        isRejected ? 'is-rejected' : ''
      }`}
    >
      <div className="applicant-card-header">
        <div className="applicant-identity">
          <span className="applicant-rank-pill" aria-label={`Rank ${rank}`}>
            #{rank}
          </span>
          <span className={`applicant-avatar tone-${applicant.tone || 'steel'}`}>
            {applicant.initials || applicant.name?.slice(0, 2).toUpperCase() || '?'}
          </span>
          <div>
            <div className="applicant-name-row">
              <h3 className="applicant-name">{applicant.name}</h3>
              {isAccepted && (
                <span className="decision-badge is-accepted">Accepted</span>
              )}
              {isRejected && (
                <span className="decision-badge is-rejected">Rejected</span>
              )}
            </div>
            <div className="applicant-sub-row">
              <span className="applicant-role-tag">{applicant.appliedRole}</span>
              <span
                className={`experience-pill level-${(applicant.experienceLevel || 'intermediate').toLowerCase()}`}
              >
                {applicant.experienceLevel || 'Intermediate'}
              </span>
              {beginnerFriendly && (
                <span className="beginner-friendly-pill">
                  <SparklesIcon size={12} />
                  <span>Beginner-Friendly Fit</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="applicant-score-box">
          <div className="score-value-row">
            <span className="score-number">{compatibilityScore}%</span>
            <span className="score-label">Compatibility</span>
          </div>
          <button
            type="button"
            className="score-breakdown-toggle"
            onClick={() => setShowBreakdown((prev) => !prev)}
            aria-expanded={showBreakdown}
          >
            {showBreakdown ? 'Hide breakdown' : 'Why this score?'}
          </button>
        </div>
      </div>

      {showBreakdown && (
        <div className="score-breakdown-panel">
          {Object.values(breakdown).map((item) => {
            const pct =
              item.max > 0 ? Math.round((item.score / item.max) * 100) : 0;
            return (
              <div key={item.label} className="breakdown-row">
                <span className="breakdown-name">{item.label}</span>
                <div className="breakdown-bar" aria-hidden="true">
                  <span
                    className="breakdown-fill"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
                <span className="breakdown-value">
                  {item.score}/{item.max}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Evidence-based Skills */}
      <div className="applicant-section">
        <div className="applicant-section-head">
          <span className="applicant-section-label">
            <ShieldCheckIcon size={14} />
            <span>Skills &amp; Supporting Evidence</span>
          </span>
          {evidenceSummary.githubUsername && (
            <a
              href={evidenceSummary.githubUrl}
              target="_blank"
              rel="noreferrer"
              className="github-profile-link"
            >
              <GitHubIcon size={14} />
              <span>@{evidenceSummary.githubUsername}</span>
              {typeof evidenceSummary.totalCommits === 'number' && (
                <span className="commit-count-tag">
                  {evidenceSummary.totalCommits} commits cached
                </span>
              )}
              <ExternalLinkIcon size={12} />
            </a>
          )}
        </div>

        <div className="evidence-skill-grid">
          {skillEvidenceList.map((item) => {
            const meta =
              EVIDENCE_META[item.status] ??
              EVIDENCE_META[EVIDENCE_STATUS.CLAIMED_ONLY];
            return (
              <div key={item.skill} className={`evidence-skill-pill ${meta.className}`}>
                <div className="evidence-skill-top">
                  <span className="evidence-skill-name">{item.skill}</span>
                  <span className={`evidence-status-tag ${meta.className}`}>
                    {meta.label}
                  </span>
                </div>
                <p className="evidence-skill-note">{item.explanation}</p>
              </div>
            );
          })}
        </div>

        {reposWithLinks.length > 0 && (
          <div className="evidence-repo-row">
            {reposWithLinks.slice(0, 3).map((repo) => (
              <a
                key={repo.url || repo.name}
                href={repo.url}
                target="_blank"
                rel="noreferrer"
                className="repo-chip"
              >
                <GitHubIcon size={12} />
                <span>{repo.name}</span>
                {repo.language && <span className="repo-meta">· {repo.language}</span>}
                {typeof repo.commits === 'number' && (
                  <span className="repo-meta">· {repo.commits} commits</span>
                )}
              </a>
            ))}
          </div>
        )}

        <p className="evidence-disclaimer">
          GitHub activity is supporting evidence only and does not prove a
          participant&apos;s overall skill level.
        </p>
      </div>

      {/* Explainable AI Recommendation Reasons */}
      <div className="applicant-section">
        <span className="applicant-section-label">
          <SparklesIcon size={14} />
          <span>Why AI Recommends Reviewing {applicant.name}</span>
        </span>
        <ul className="reasons-list">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>

        {applicant.learningNote && (
          <p className="applicant-note-quote">
            <strong>Participant note:</strong> &ldquo;{applicant.learningNote}&rdquo;
          </p>
        )}

        {supportNeeded && (
          <div className="support-needed-box">
            <strong>
              {canGrowIntoRole
                ? 'Growth potential & mentorship support:'
                : 'Onboarding note:'}
            </strong>{' '}
            {supportNeeded}
            {mentorAssignment?.mentorName && (
              <span className="paired-mentor-inline">
                {' '}
                Suggested mentor: <strong>{mentorAssignment.mentorName}</strong>{' '}
                ({mentorAssignment.mentorExperienceLevel}).
              </span>
            )}
          </div>
        )}
      </div>

      {/* Availability & Commitment */}
      <div className="applicant-availability-bar">
        <span className="availability-chip">
          <ClockIcon size={13} />
          <span>
            {applicant.availabilityWindows?.length
              ? `${applicant.availabilityWindows.length} event windows`
              : 'Windows not shared'}
          </span>
        </span>
        <span className="availability-chip">
          {applicant.timezone || 'Timezone not shared'} ·{' '}
          {availabilityNotes.timezoneLabel}
        </span>
        <span className="availability-chip">
          {applicant.workMode || 'Mode flexible'} · {availabilityNotes.modeLabel}
        </span>
        <span
          className={`availability-chip ${
            applicant.readyToCommit ? 'is-committed' : 'is-unconfirmed'
          }`}
        >
          <CheckCircleIcon size={13} />
          <span>
            {applicant.readyToCommit
              ? 'Ready to commit'
              : 'Commitment unconfirmed'}
          </span>
        </span>
      </div>

      {/* Manual Leader Actions — NEVER auto-rejected */}
      <div className="applicant-card-footer">
        <p className="manual-review-note">
          AI recommends only — final selection is always yours.
        </p>

        <div className="applicant-actions">
          {isAccepted || isRejected ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onResetDecision(applicant)}
            >
              Undo Decision
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-reject btn-sm"
                onClick={() => onReject(applicant)}
              >
                <UserXIcon size={15} />
                <span>Reject</span>
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={isTeamFull}
                title={isTeamFull ? 'Team is already at max capacity' : undefined}
                onClick={() => onAccept(applicant)}
              >
                <UserCheckIcon size={15} />
                <span>{isTeamFull ? 'Team Full' : 'Accept'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
