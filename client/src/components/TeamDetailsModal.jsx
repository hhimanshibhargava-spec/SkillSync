import { useEffect, useState } from 'react';
import { ROLE_OPTIONS } from '../data/mockData';
import { getResumeSignedUrl } from '../services/storageService';
import {
  normalizeLinkedInUrl,
  resolveProfileAccess,
} from '../utils/privacyUtils';
import { getRoleSlotSummary, getTeamVacancy } from '../utils/teamUtils';
import {
  CheckCircleIcon,
  CloseIcon,
  EditIcon,
  ExternalLinkIcon,
  FileTextIcon,
  LinkedInIcon,
  LockIcon,
  MessageSquareIcon,
  PlusIcon,
  TrashIcon,
  UsersIcon,
} from './Icons';
import './Modal.css';
import './TeamDetailsModal.css';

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

export default function TeamDetailsModal({
  team,
  currentUser,
  hasJoined = false,
  onClose,
  onToggleJoin,
  onUpdateTeam,
  onOpenMemberProfile,
  onMessageMember,
  onOpenTeamChat,
}) {
  const [editingRoles, setEditingRoles] = useState(false);
  const [roleDrafts, setRoleDrafts] = useState([]);
  const [customRoleName, setCustomRoleName] = useState('');
  const [roleError, setRoleError] = useState('');
  const [cvFeedback, setCvFeedback] = useState('');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!team) return null;

  const vacancy = getTeamVacancy(team);
  const roleSummary = getRoleSlotSummary(team);
  const members = Array.isArray(team.members) ? team.members : [];
  const totalRoleOpenings = roleSummary.reduce((sum, r) => sum + r.slots, 0);
  const filledRoleCount = roleSummary.filter((r) => r.open === 0).length;
  const openRoleCount = roleSummary.filter((r) => r.open > 0).length;

  const isLeader = Boolean(
    currentUser &&
      ((team.leadId && currentUser.id === team.leadId) ||
        (team.lead && currentUser.name === team.lead))
  );
  const isMember = Boolean(
    isLeader ||
      (currentUser &&
        members.some(
          (m) => m.id === currentUser.id || m.userId === currentUser.id
        ))
  );

  const canSeeDescription = team.shareIdeaPublicly || isMember || isLeader;

  const startEditingRoles = () => {
    setRoleDrafts(
      roleSummary.map((r) => ({
        id: r.id,
        role: r.role,
        roleName: r.role,
        slots: r.slots,
        openings: r.slots,
        filledPositions: r.occupied ?? 0,
        description: r.description ?? '',
        requiredSkills: r.requiredSkills ?? [],
        isCustom: Boolean(r.isCustom),
      }))
    );
    setRoleError('');
    setEditingRoles(true);
  };

  const addDraftRole = (name, isCustom = false) => {
    const trimmed = String(name ?? '').trim();
    if (!trimmed) {
      setRoleError('Enter a role name to add.');
      return;
    }
    if (roleDrafts.some((r) => r.role.toLowerCase() === trimmed.toLowerCase())) {
      setRoleError(`"${trimmed}" is already in the list.`);
      return;
    }
    setRoleDrafts((prev) => [
      ...prev,
      {
        id: `role-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: trimmed,
        roleName: trimmed,
        slots: 1,
        openings: 1,
        filledPositions: 0,
        description: '',
        requiredSkills: [],
        isCustom,
      },
    ]);
    setCustomRoleName('');
    setRoleError('');
  };

  const handleSaveRoles = async () => {
    const cleaned = roleDrafts
      .map((r) => ({ ...r, role: r.role.trim(), roleName: r.role.trim() }))
      .filter((r) => r.role);
    if (cleaned.length === 0) {
      setRoleError('Keep at least one role requirement.');
      return;
    }
    await onUpdateTeam?.(team.id, {
      neededRoles: cleaned.map((r) => r.role),
      roleRequirements: cleaned,
    });
    setEditingRoles(false);
  };

  const handleViewMemberResume = async (member) => {
    setCvFeedback('');
    try {
      const signedUrl = await getResumeSignedUrl(
        member.cvStoragePath || member.resumePath,
        member.cvPreviewUrl
      );
      if (!signedUrl) {
        setCvFeedback(
          `${member.name}'s resume metadata is attached, but no remote PDF binary is stored in local preview mode.`
        );
        return;
      }
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setCvFeedback(err?.message || 'Unable to generate secure resume link.');
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-details-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel team-details-panel">
        <div className="modal-header">
          <div>
            <p className="team-hackathon" style={{ marginBottom: 4 }}>
              {team.hackathon}
            </p>
            <h2 id="team-details-title" className="modal-title">
              {team.name}
            </h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close team details"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="team-details-hero">
          <div className="team-details-badges">
            <span className="team-domain-badge">
              {team.projectDomain || team.domain || 'Open Innovation'}
            </span>
            <span className="team-size-badge">
              {vacancy.currentMembers}/{vacancy.maxMembers} members
            </span>
            <span className="team-match-badge">{team.matchScore}% Match</span>
            {team.preferredMode && (
              <span className="member-info-level-pill">{team.preferredMode}</span>
            )}
            {team.acceptsBeginners && (
              <span className="team-policy-pill">Beginner-Friendly</span>
            )}
            {team.requiresMentorship && (
              <span className="team-policy-pill is-mentor">
                Mentorship Pairing
              </span>
            )}
          </div>

          {canSeeDescription ? (
            team.description && (
              <p className="team-details-desc">{team.description}</p>
            )
          ) : (
            <p className="team-private-note">
              <LockIcon size={14} />
              <span>
                Team description is kept private by the organizer. Only the
                project domain and required roles are shown publicly.
              </span>
            </p>
          )}
        </div>

        {/* Capacity & Role Summary */}
        <div className="team-capacity-grid">
          <div className="team-cap-card">
            <span className="team-cap-label">Members</span>
            <span className="team-cap-value">
              {vacancy.currentMembers} / {vacancy.maxMembers}
            </span>
            <span className="team-cap-hint">
              Max capacity: {vacancy.maxMembers}
            </span>
          </div>
          <div className="team-cap-card">
            <span className="team-cap-label">Available Spots</span>
            <span
              className={`team-cap-value ${vacancy.isFull ? 'is-full' : 'is-open'}`}
            >
              {vacancy.spotsLeft}
            </span>
            <span className="team-cap-hint">
              {vacancy.isFull ? 'Team is full' : 'Open to applicants'}
            </span>
          </div>
          <div className="team-cap-card">
            <span className="team-cap-label">Roles Filled</span>
            <span className="team-cap-value">{filledRoleCount}</span>
            <span className="team-cap-hint">
              of {roleSummary.length} defined roles
            </span>
          </div>
          <div className="team-cap-card">
            <span className="team-cap-label">Roles Available</span>
            <span className="team-cap-value is-open">{openRoleCount}</span>
            <span className="team-cap-hint">
              {totalRoleOpenings} total openings
            </span>
          </div>
        </div>

        {/* Required Roles Section */}
        <section className="team-details-section">
          <div className="team-details-section-head">
            <h3 className="team-details-section-title">
              Required Roles &amp; Openings
            </h3>
            {isLeader && !team.isFinalized && !editingRoles && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={startEditingRoles}
              >
                <EditIcon size={13} />
                <span>Edit Roles</span>
              </button>
            )}
          </div>

          {editingRoles ? (
            <div className="role-builder-list">
              <div className="chip-selector">
                {ROLE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`chip-option ${
                      roleDrafts.some(
                        (r) => r.role.toLowerCase() === opt.toLowerCase()
                      )
                        ? 'is-selected'
                        : ''
                    }`}
                    onClick={() => addDraftRole(opt, false)}
                  >
                    + {opt}
                  </button>
                ))}
              </div>
              <div className="custom-role-add-row">
                <input
                  type="text"
                  className="form-input"
                  placeholder="Add custom role (e.g. Research Analyst)"
                  value={customRoleName}
                  onChange={(e) => setCustomRoleName(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => addDraftRole(customRoleName, true)}
                >
                  <PlusIcon size={13} />
                  <span>Add Custom</span>
                </button>
              </div>
              {roleDrafts.map((entry) => (
                <div key={entry.id} className="role-builder-item">
                  <div className="role-builder-top">
                    <div className="role-builder-title-wrap">
                      <input
                        type="text"
                        className="form-input role-builder-name-input"
                        value={entry.role}
                        onChange={(e) =>
                          setRoleDrafts((prev) =>
                            prev.map((r) =>
                              r.id === entry.id ? { ...r, role: e.target.value } : r
                            )
                          )
                        }
                      />
                      <span
                        className={`role-type-badge ${
                          entry.isCustom ? 'is-custom' : ''
                        }`}
                      >
                        {entry.isCustom ? 'Custom Role' : 'Standard'}
                      </span>
                    </div>
                    <div className="role-builder-controls">
                      <label className="role-openings-label">
                        <span>Openings</span>
                        <input
                          type="number"
                          min={1}
                          className="form-input role-openings-input"
                          value={entry.slots}
                          onChange={(e) =>
                            setRoleDrafts((prev) =>
                              prev.map((r) =>
                                r.id === entry.id
                                  ? {
                                      ...r,
                                      slots: Math.max(
                                        1,
                                        parseInt(e.target.value, 10) || 1
                                      ),
                                    }
                                  : r
                              )
                            )
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          setRoleDrafts((prev) =>
                            prev.filter((r) => r.id !== entry.id)
                          )
                        }
                        aria-label={`Remove ${entry.role}`}
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    className="form-input role-builder-desc"
                    placeholder="Optional responsibilities or required skills"
                    value={entry.description}
                    onChange={(e) =>
                      setRoleDrafts((prev) =>
                        prev.map((r) =>
                          r.id === entry.id
                            ? { ...r, description: e.target.value }
                            : r
                        )
                      )
                    }
                  />
                </div>
              ))}
              {roleError && <p className="form-error">{roleError}</p>}
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingRoles(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSaveRoles}
                >
                  Save Roles
                </button>
              </div>
            </div>
          ) : (
            <div className="team-roles-grid">
              {roleSummary.map((req) => {
                const isFilled = req.open === 0;
                return (
                  <div
                    key={req.id || req.role}
                    className={`team-role-slot-card ${isFilled ? 'is-filled' : ''}`}
                  >
                    <div className="team-role-slot-top">
                      <span className="team-role-slot-name">
                        {req.role}
                        {req.isCustom && (
                          <span
                            className="role-type-badge is-custom"
                            style={{ marginLeft: 6 }}
                          >
                            Custom
                          </span>
                        )}
                      </span>
                      <span
                        className={`role-availability-pill ${
                          isFilled ? 'is-filled' : ''
                        }`}
                      >
                        {isFilled
                          ? `Filled (${req.occupied}/${req.slots})`
                          : `${req.open} of ${req.slots} open`}
                      </span>
                    </div>
                    {req.description && (
                      <p className="team-role-slot-desc">{req.description}</p>
                    )}
                    {req.requiredSkills?.length > 0 && (
                      <div className="member-info-skills">
                        {req.requiredSkills.map((skill) => (
                          <span key={skill} className="member-info-skill-chip">
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Tech Stack */}
        {team.skills?.length > 0 && (
          <section className="team-details-section">
            <h3 className="team-details-section-title">Tech Stack</h3>
            <div className="team-badges">
              {team.skills.map((skill) => (
                <span key={skill} className="stack-chip">
                  {skill}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* EXISTING TEAM MEMBERS SECTION */}
        <section className="team-details-section">
          <div className="team-details-section-head">
            <h3 className="team-details-section-title">
              <UsersIcon size={17} />
              <span>Team Members ({members.length})</span>
            </h3>
            <span className="form-hint">
              Led by {team.lead} · {vacancy.spotsLeft} spot
              {vacancy.spotsLeft === 1 ? '' : 's'} left
            </span>
          </div>

          {cvFeedback && <p className="form-warning">{cvFeedback}</p>}

          {members.length === 0 ? (
            <p className="team-private-note">
              Member roster details will appear once members join this team.
            </p>
          ) : (
            <div className="team-members-grid">
              {members.map((member) => {
                const isMemberLeader = Boolean(
                  member.isLeader ||
                    (team.leadId && member.id === team.leadId) ||
                    (team.lead && member.name === team.lead)
                );
                const isOwner = Boolean(
                  currentUser &&
                    (member.id === currentUser.id ||
                      member.userId === currentUser.id)
                );
                const access = resolveProfileAccess(member, {
                  isOwner,
                  isAuthorizedLeader: isLeader,
                  isTeammate: isMember,
                });
                const hasResume = Boolean(
                  member.cvStoragePath || member.resumePath || member.cvFileName
                );
                const safeLinkedIn = member.linkedinUrl
                  ? normalizeLinkedInUrl(member.linkedinUrl)
                  : '';

                return (
                  <article key={member.id || member.name} className="member-info-card">
                    <div className="member-info-top">
                      <span className="member-info-avatar" aria-hidden="true">
                        {member.avatarUrl ? (
                          <img src={member.avatarUrl} alt={member.name} />
                        ) : (
                          member.initials || getInitials(member.name)
                        )}
                      </span>
                      <div className="member-info-identity">
                        <div className="member-info-name-row">
                          <span className="member-info-name">{member.name}</span>
                          {isMemberLeader && (
                            <span className="leader-crown-badge">Team Leader</span>
                          )}
                        </div>
                        {member.college && (
                          <p className="member-info-college">{member.college}</p>
                        )}
                      </div>
                    </div>

                    <div className="member-info-meta-pills">
                      <span className="member-info-role-pill">
                        {member.preferredRole || member.role || 'Member'}
                      </span>
                      <span className="member-info-level-pill">
                        {member.experienceLevel || 'Intermediate'}
                      </span>
                    </div>

                    {access.canViewSkills && member.skills?.length > 0 && (
                      <div className="member-info-skills">
                        {member.skills.slice(0, 6).map((skill) => (
                          <span key={skill} className="member-info-skill-chip">
                            {skill}
                          </span>
                        ))}
                        {member.skills.length > 6 && (
                          <span className="member-info-skill-chip">
                            +{member.skills.length - 6}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="member-info-actions">
                      {access.canViewLinkedIn && safeLinkedIn && (
                        <a
                          href={safeLinkedIn}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="member-link-btn is-linkedin"
                        >
                          <LinkedInIcon size={13} />
                          <span>LinkedIn</span>
                          <ExternalLinkIcon size={11} />
                        </a>
                      )}

                      {access.canViewCv && hasResume && (
                        <button
                          type="button"
                          className="member-link-btn"
                          onClick={() => handleViewMemberResume(member)}
                        >
                          <FileTextIcon size={13} />
                          <span>View Resume</span>
                        </button>
                      )}

                      {onOpenMemberProfile && (
                        <button
                          type="button"
                          className="member-link-btn"
                          onClick={() =>
                            onOpenMemberProfile(member, {
                              isOwner,
                              isAuthorizedLeader: isLeader,
                              isTeammate: isMember,
                            })
                          }
                        >
                          Profile
                        </button>
                      )}

                      {onMessageMember && !isOwner && (
                        <button
                          type="button"
                          className="member-link-btn"
                          onClick={() => onMessageMember(member)}
                        >
                          <MessageSquareIcon size={13} />
                          <span>Message</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <div className="team-details-footer">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
          >
            Close
          </button>

          <div className="team-details-footer-right">
            {isMember && onOpenTeamChat && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenTeamChat(team)}
              >
                <MessageSquareIcon size={15} />
                <span>Open Team Chat</span>
              </button>
            )}

            {!isMember && onToggleJoin && (
              <button
                type="button"
                disabled={vacancy.isFull && !hasJoined}
                className={`btn btn-sm ${
                  hasJoined
                    ? 'btn-joined'
                    : vacancy.isFull
                      ? 'btn-full'
                      : 'btn-primary'
                }`}
                onClick={() => onToggleJoin(team)}
              >
                {hasJoined ? (
                  <>
                    <CheckCircleIcon size={15} />
                    <span>Cancel Request</span>
                  </>
                ) : vacancy.isFull ? (
                  'Team Full'
                ) : (
                  'Request to Join'
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
