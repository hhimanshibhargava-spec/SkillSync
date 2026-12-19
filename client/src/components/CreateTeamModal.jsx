import { useEffect, useState } from 'react';
import {
  ROLE_OPTIONS,
  SKILL_SUGGESTIONS,
  TIMEZONE_OPTIONS,
  WORK_MODES,
} from '../data/mockData';
import {
  ABSOLUTE_FALLBACK_MAX_SIZE,
  DEFAULT_TEAM_SIZE,
  IDEA_DOMAINS,
  MIN_TEAM_SIZE,
  normalizeTeam,
  validateTeamSize,
} from '../utils/teamUtils';
import { CloseIcon, PlusIcon, TrashIcon } from './Icons';
import './Modal.css';

function createRoleEntry(roleName, isCustom = false) {
  return {
    id: `role-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: roleName,
    roleName,
    slots: 1,
    openings: 1,
    description: '',
    requiredSkills: [],
    isCustom,
  };
}

export default function CreateTeamModal({ onClose, onCreateTeam, currentUser }) {
  const [teamName, setTeamName] = useState('');
  const [hackathon, setHackathon] = useState('');
  const [projectDomain, setProjectDomain] = useState(IDEA_DOMAINS[0]);
  const [customDomain, setCustomDomain] = useState('');
  const [description, setDescription] = useState('');
  const [shareIdeaPublicly, setShareIdeaPublicly] = useState(true);
  const [maxMembers, setMaxMembers] = useState(String(DEFAULT_TEAM_SIZE));
  const [eventMaxMembers, setEventMaxMembers] = useState('');
  const [roleEntries, setRoleEntries] = useState(() => [
    createRoleEntry('Frontend', false),
  ]);
  const [customRoleInput, setCustomRoleInput] = useState('');
  const [customRoleError, setCustomRoleError] = useState('');
  const [selectedSkills, setSelectedSkills] = useState(['React', 'Node.js']);
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [acceptsBeginners, setAcceptsBeginners] = useState(true);
  const [requiresMentorship, setRequiresMentorship] = useState(false);
  const [preferredMode, setPreferredMode] = useState('Hybrid');
  const [preferredTimezone, setPreferredTimezone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  const toggleSkill = (skill) => {
    if (selectedSkills.includes(skill)) {
      setSelectedSkills(selectedSkills.filter((item) => item !== skill));
    } else {
      setSelectedSkills([...selectedSkills, skill]);
    }
  };

  const handleAddCustomSkill = () => {
    const trimmed = customSkillInput.trim();
    if (!trimmed) return;
    if (!selectedSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setSelectedSkills([...selectedSkills, trimmed]);
    }
    setCustomSkillInput('');
  };

  const hasRole = (name) =>
    roleEntries.some(
      (entry) => entry.role.trim().toLowerCase() === name.trim().toLowerCase()
    );

  const togglePredefinedRole = (roleName) => {
    if (hasRole(roleName)) {
      setRoleEntries((prev) =>
        prev.filter((r) => r.role.toLowerCase() !== roleName.toLowerCase())
      );
    } else {
      setRoleEntries((prev) => [...prev, createRoleEntry(roleName, false)]);
    }
    setError('');
  };

  const handleAddCustomRole = () => {
    const trimmed = customRoleInput.trim();
    if (!trimmed) {
      setCustomRoleError('Enter a role name first (e.g. Research Analyst).');
      return;
    }
    if (trimmed.length < 2) {
      setCustomRoleError('Role name should be at least 2 characters.');
      return;
    }
    if (hasRole(trimmed)) {
      setCustomRoleError(`"${trimmed}" is already added to your team roles.`);
      return;
    }
    const isStandard = ROLE_OPTIONS.some(
      (opt) => opt.toLowerCase() === trimmed.toLowerCase()
    );
    setRoleEntries((prev) => [...prev, createRoleEntry(trimmed, !isStandard)]);
    setCustomRoleInput('');
    setCustomRoleError('');
    setError('');
  };

  const updateRoleEntry = (id, patch) => {
    setRoleEntries((prev) =>
      prev.map((entry) => {
        if (entry.id !== id) return entry;
        const next = { ...entry, ...patch };
        if (patch.role !== undefined) {
          next.roleName = patch.role;
        }
        if (patch.slots !== undefined) {
          next.openings = patch.slots;
        }
        return next;
      })
    );
  };

  const removeRoleEntry = (id) => {
    setRoleEntries((prev) => prev.filter((entry) => entry.id !== id));
  };

  const totalOpenings = roleEntries.reduce(
    (sum, r) => sum + Math.max(1, Number(r.slots) || 1),
    0
  );

  const parsedMaxSize = Number(maxMembers);
  const parsedEventLimit =
    eventMaxMembers.trim() !== '' ? Number(eventMaxMembers) : null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!teamName.trim()) {
      setError('Please enter a team name.');
      return;
    }

    const finalDomain =
      projectDomain === 'Other' ? customDomain.trim() : projectDomain;
    if (!finalDomain) {
      setError('Please specify your custom project domain.');
      return;
    }

    if (eventMaxMembers.trim() !== '') {
      if (!Number.isInteger(parsedEventLimit) || parsedEventLimit < 1) {
        setError('Event participant limit must be a positive whole number.');
        return;
      }
    }

    if (maxMembers.trim() === '' || Number.isNaN(parsedMaxSize)) {
      setError('Please enter a valid maximum team size.');
      return;
    }

    const sizeError = validateTeamSize(parsedMaxSize, {
      eventMaxMembers: parsedEventLimit,
      currentMembers: 1,
    });
    if (sizeError) {
      setError(sizeError);
      return;
    }

    const cleanedRoles = roleEntries
      .map((entry) => ({
        ...entry,
        role: entry.role.trim(),
        roleName: entry.role.trim(),
        slots: Number(entry.slots),
        openings: Number(entry.slots),
        description: entry.description.trim(),
        requiredSkills: String(entry.requiredSkillsText || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }))
      .filter((entry) => entry.role);

    if (cleanedRoles.length === 0) {
      setError('Add at least one required role (predefined or custom).');
      return;
    }

    const invalidRole = cleanedRoles.find(
      (r) => !Number.isInteger(r.slots) || r.slots < 1
    );
    if (invalidRole) {
      setError(`Openings for "${invalidRole.role}" must be a positive integer.`);
      return;
    }

    if (selectedSkills.length === 0) {
      setError('Select at least one skill for your tech stack.');
      return;
    }

    const leadName = currentUser ? currentUser.name : 'You (Team Lead)';
    const leadId = currentUser?.id || `lead-${Date.now()}`;

    const createdTeam = normalizeTeam({
      id: `team-${Date.now()}`,
      name: teamName.trim(),
      hackathon: hackathon.trim() || 'Open Hackathon · General Track',
      domain: finalDomain,
      projectDomain: finalDomain,
      shareIdeaPublicly,
      description: description.trim() || `Team focusing on ${finalDomain}.`,
      membersCount: 1,
      maxMembers: parsedMaxSize,
      maximumTeamSize: parsedMaxSize,
      eventMaxMembers: parsedEventLimit,
      neededRoles: cleanedRoles.map((r) => r.role),
      roleRequirements: cleanedRoles.map((r) => ({
        id: r.id,
        role: r.role,
        roleName: r.role,
        slots: r.slots,
        openings: r.slots,
        filledPositions: 0,
        description: r.description,
        requiredSkills: r.requiredSkills,
        isCustom: r.isCustom,
        minProficiency: 'Intermediate',
        beginnersWelcome: acceptsBeginners,
      })),
      skills: [
        ...new Set([
          ...selectedSkills,
          ...cleanedRoles.flatMap((r) => r.requiredSkills),
        ]),
      ],
      matchScore: 95,
      lead: leadName,
      leadId,
      acceptsBeginners,
      requiresMentorship,
      preferredMode,
      preferredTimezone,
      members: [
        {
          id: leadId,
          userId: leadId,
          name: leadName,
          role: currentUser?.role || 'Team Lead',
          preferredRole: currentUser?.role || 'Team Lead',
          experienceLevel: currentUser?.experienceLevel || 'Intermediate',
          college: currentUser?.college || '',
          linkedinUrl: currentUser?.linkedinUrl || '',
          cvStoragePath: currentUser?.cvStoragePath || '',
          cvFileName: currentUser?.cvFileName || '',
          privacySettings: currentUser?.privacySettings,
          isLeader: true,
          skills:
            currentUser?.skills?.length > 0
              ? currentUser.skills
              : selectedSkills,
        },
      ],
    });

    setSubmitting(true);
    try {
      await onCreateTeam(createdTeam);
    } catch (err) {
      setError(err?.message || 'Could not publish team. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-team-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div className="modal-panel modal-panel-lg">
        <div className="modal-header">
          <div>
            <h2 id="create-team-title" className="modal-title">
              Create a Hackathon Team
            </h2>
            <p className="modal-subtitle">
              Choose your project domain, set a custom maximum team size, and
              define predefined or custom roles with openings.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close modal"
            disabled={submitting}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit} noValidate>
          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="team-name-input">
                Team Name<span className="form-required">*</span>
              </label>
              <input
                id="team-name-input"
                type="text"
                className="form-input"
                placeholder="e.g. AI Healthcare Innovation"
                value={teamName}
                onChange={(e) => {
                  setTeamName(e.target.value);
                  setError('');
                }}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="hackathon-input">
                Hackathon &amp; Track
              </label>
              <input
                id="hackathon-input"
                type="text"
                className="form-input"
                placeholder="e.g. HackMIT 2026 · General"
                value={hackathon}
                onChange={(e) => setHackathon(e.target.value)}
              />
            </div>
          </div>

          {/* PROJECT DOMAIN (replaces Project Idea) */}
          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="team-domain-select">
                Project Domain<span className="form-required">*</span>
              </label>
              <select
                id="team-domain-select"
                className="form-select"
                value={projectDomain}
                onChange={(e) => {
                  setProjectDomain(e.target.value);
                  setError('');
                }}
              >
                {IDEA_DOMAINS.map((domain) => (
                  <option key={domain} value={domain}>
                    {domain}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="team-max-size-input">
                Maximum Team Size<span className="form-required">*</span>
              </label>
              <input
                id="team-max-size-input"
                type="number"
                min={MIN_TEAM_SIZE}
                max={parsedEventLimit || ABSOLUTE_FALLBACK_MAX_SIZE}
                step={1}
                className="form-input"
                placeholder="e.g. 6"
                value={maxMembers}
                onChange={(e) => {
                  setMaxMembers(e.target.value);
                  setError('');
                }}
              />
              <span className="form-hint">
                Positive integer (e.g. 2, 4, 6, 8). Enforced at the database level.
              </span>
            </div>
          </div>

          {projectDomain === 'Other' && (
            <div className="form-field">
              <label className="form-label" htmlFor="team-custom-domain-input">
                Custom Project Domain<span className="form-required">*</span>
              </label>
              <input
                id="team-custom-domain-input"
                type="text"
                className="form-input"
                placeholder="e.g. SpaceTech / Climate Analytics"
                value={customDomain}
                onChange={(e) => {
                  setCustomDomain(e.target.value);
                  setError('');
                }}
              />
            </div>
          )}

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="team-event-limit-input">
                Event Max Limit (optional)
              </label>
              <input
                id="team-event-limit-input"
                type="number"
                min={MIN_TEAM_SIZE}
                step={1}
                className="form-input"
                placeholder="Leave blank if no event cap"
                value={eventMaxMembers}
                onChange={(e) => {
                  setEventMaxMembers(e.target.value);
                  setError('');
                }}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="team-mode-select">
                Preferred Mode
              </label>
              <select
                id="team-mode-select"
                className="form-select"
                value={preferredMode}
                onChange={(e) => setPreferredMode(e.target.value)}
              >
                {WORK_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional Team Description (preserves existing team info without forcing Idea disclosure) */}
          <div className="form-field">
            <label className="form-label" htmlFor="team-desc-input">
              Team Description (optional)
            </label>
            <textarea
              id="team-desc-input"
              className="form-textarea"
              placeholder="Share your collaboration style, goals, or hackathon expectations (your confidential idea stays private unless you opt to share it)."
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setError('');
              }}
            />
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.8rem',
                color: 'var(--navy-600)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={shareIdeaPublicly}
                onChange={(e) => setShareIdeaPublicly(e.target.checked)}
              />
              <span>Display team description publicly on team cards</span>
            </label>
          </div>

          {/* ORGANIZER-DEFINED CUSTOM ROLES */}
          <div className="form-field">
            <span className="form-label">
              Required Roles &amp; Openings<span className="form-required">*</span>
            </span>
            <span className="form-hint">
              Select predefined roles below or add any custom role (e.g. Research Analyst).
            </span>

            <div className="chip-selector">
              {ROLE_OPTIONS.map((role) => (
                <button
                  key={role}
                  type="button"
                  className={`chip-option ${hasRole(role) ? 'is-selected' : ''}`}
                  onClick={() => togglePredefinedRole(role)}
                >
                  {hasRole(role) ? `✓ ${role}` : `+ ${role}`}
                </button>
              ))}
            </div>

            <div className="custom-role-add-row">
              <input
                type="text"
                className="form-input"
                placeholder="Add custom role (e.g. Research Analyst, Prompt Engineer)"
                value={customRoleInput}
                onChange={(e) => {
                  setCustomRoleInput(e.target.value);
                  setCustomRoleError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomRole();
                  }
                }}
                aria-label="Custom role name"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddCustomRole}
              >
                <PlusIcon size={14} />
                <span>Add Role</span>
              </button>
            </div>
            {customRoleError && (
              <span className="form-hint is-error">{customRoleError}</span>
            )}

            {roleEntries.length > 0 && (
              <div className="role-builder-list">
                {roleEntries.map((entry) => (
                  <div key={entry.id} className="role-builder-item">
                    <div className="role-builder-top">
                      <div className="role-builder-title-wrap">
                        <input
                          type="text"
                          className="form-input role-builder-name-input"
                          value={entry.role}
                          aria-label={`Role name for ${entry.role}`}
                          onChange={(e) =>
                            updateRoleEntry(entry.id, { role: e.target.value })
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
                            step={1}
                            className="form-input role-openings-input"
                            value={entry.slots}
                            aria-label={`Openings for ${entry.role}`}
                            onChange={(e) =>
                              updateRoleEntry(entry.id, {
                                slots: Math.max(1, parseInt(e.target.value, 10) || 1),
                              })
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => removeRoleEntry(entry.id)}
                          aria-label={`Remove ${entry.role}`}
                        >
                          <TrashIcon size={14} />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      className="form-input role-builder-desc"
                      placeholder="Optional responsibilities (e.g. Build UI screens, wire REST APIs)"
                      value={entry.description}
                      onChange={(e) =>
                        updateRoleEntry(entry.id, { description: e.target.value })
                      }
                    />
                    <input
                      type="text"
                      className="form-input role-builder-desc"
                      placeholder="Optional required skills, comma-separated (e.g. Python, SQL)"
                      value={entry.requiredSkillsText ?? ''}
                      onChange={(e) =>
                        updateRoleEntry(entry.id, {
                          requiredSkillsText: e.target.value,
                        })
                      }
                    />
                  </div>
                ))}

                <div className="role-summary-bar">
                  <span>
                    {roleEntries.length} {roleEntries.length === 1 ? 'role' : 'roles'} defined
                    {' '}({roleEntries.filter((r) => r.isCustom).length} custom)
                  </span>
                  <span>
                    {totalOpenings} total {totalOpenings === 1 ? 'opening' : 'openings'}
                    {Number.isInteger(parsedMaxSize) && parsedMaxSize > 0
                      ? ` · ${Math.max(0, parsedMaxSize - 1)} spots available after leader`
                      : ''}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="form-field">
            <span className="form-label">Key Tech Stack</span>
            <div className="chip-selector">
              {SKILL_SUGGESTIONS.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  className={`chip-option ${
                    selectedSkills.includes(skill) ? 'is-selected' : ''
                  }`}
                  onClick={() => toggleSkill(skill)}
                >
                  {skill}
                </button>
              ))}
              {selectedSkills
                .filter((s) => !SKILL_SUGGESTIONS.includes(s))
                .map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    className="chip-option is-selected"
                    onClick={() => toggleSkill(skill)}
                  >
                    {skill} ×
                  </button>
                ))}
            </div>
            <div className="custom-role-add-row">
              <input
                type="text"
                className="form-input"
                placeholder="Add another skill or tool (optional)"
                value={customSkillInput}
                onChange={(e) => setCustomSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomSkill();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddCustomSkill}
              >
                Add
              </button>
            </div>
          </div>

          <div className="form-toggle-grid">
            <label className="form-checkbox-card">
              <input
                type="checkbox"
                checked={acceptsBeginners}
                onChange={(e) => setAcceptsBeginners(e.target.checked)}
              />
              <div>
                <strong>Accept beginners</strong>
                <span>Fairly rank motivated beginners &amp; show growth notes.</span>
              </div>
            </label>

            <label className="form-checkbox-card">
              <input
                type="checkbox"
                checked={requiresMentorship}
                onChange={(e) => setRequiresMentorship(e.target.checked)}
              />
              <div>
                <strong>Require mentorship pairing</strong>
                <span>Ensure at least one experienced member can mentor.</span>
              </div>
            </label>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="team-tz-select">
              Preferred Timezone (optional)
            </label>
            <select
              id="team-tz-select"
              className="form-select"
              value={preferredTimezone}
              onChange={(e) => setPreferredTimezone(e.target.value)}
            >
              <option value="">Any timezone</option>
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Publishing...' : 'Publish Team'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
