import { AlertCircleIcon, CheckCircleIcon, UsersIcon } from './Icons';
import './MentorshipPairingPanel.css';

export default function MentorshipPairingPanel({ mentorship }) {
  if (!mentorship) return null;

  const hasContent = mentorship.required || mentorship.pairings.length > 0;
  if (!hasContent) return null;

  return (
    <section
      className={`mentorship-panel ${
        mentorship.constraintSatisfied ? 'is-satisfied' : 'is-warning'
      }`}
      aria-label="Mentorship pairing overview"
    >
      <div className="mentorship-panel-header">
        <div className="mentorship-title-row">
          <span className="mentorship-icon-badge" aria-hidden="true">
            <UsersIcon size={18} />
          </span>
          <div>
            <h2 className="mentorship-title">
              Mentorship Pairing &amp; Constraint Check
            </h2>
            <p className="mentorship-summary">{mentorship.summaryMessage}</p>
          </div>
        </div>
        <span
          className={`mentorship-status-pill ${
            mentorship.constraintSatisfied ? 'is-met' : 'is-needed'
          }`}
        >
          {mentorship.constraintSatisfied ? (
            <>
              <CheckCircleIcon size={14} />
              <span>
                {mentorship.required ? 'Constraint Met' : 'Optional Pairing'}
              </span>
            </>
          ) : (
            <>
              <AlertCircleIcon size={14} />
              <span>Mentor Needed</span>
            </>
          )}
        </span>
      </div>

      {mentorship.pairings.length > 0 ? (
        <div className="mentorship-pairings-grid">
          {mentorship.pairings.map((pairing) => (
            <div key={pairing.beginnerId} className="pairing-card">
              <div className="pairing-flow">
                <div className="pairing-person">
                  <span className="pairing-role-label">Mentor</span>
                  <span className="pairing-person-name">
                    {pairing.mentorName ? (
                      <>
                        {pairing.mentorName}{' '}
                        <span className="pairing-meta">
                          ({pairing.mentorExperienceLevel}
                          {pairing.mentorSource === 'candidate-pool'
                            ? ' · pending'
                            : ''}
                          )
                        </span>
                      </>
                    ) : (
                      <span className="pairing-unassigned">Unassigned</span>
                    )}
                  </span>
                </div>
                <span className="pairing-arrow" aria-hidden="true">
                  →
                </span>
                <div className="pairing-person">
                  <span className="pairing-role-label">Beginner</span>
                  <span className="pairing-person-name">
                    {pairing.beginnerName}{' '}
                    <span className="pairing-meta">
                      ({pairing.beginnerRole})
                    </span>
                  </span>
                </div>
              </div>

              <div className="mentor-brief">
                <p>
                  <strong>What to teach:</strong> {pairing.brief.whatToTeach}
                </p>
                <p>
                  <strong>What they can own:</strong>{' '}
                  {pairing.brief.whatBeginnerCanOwn}
                </p>
                <p>
                  <strong>Needs extra guidance:</strong>{' '}
                  {pairing.brief.tasksNeedingGuidance}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mentorship-empty-note">
          No beginner applicants are currently in this role filter. Pairings and
          mentor briefs will appear automatically when a beginner applies.
        </p>
      )}
    </section>
  );
}
