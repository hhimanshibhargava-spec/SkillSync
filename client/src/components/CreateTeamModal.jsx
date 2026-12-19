import { useEffect, useState } from 'react';
import {
  ROLE_OPTIONS,
  SKILL_SUGGESTIONS,
  TIMEZONE_OPTIONS,
  WORK_MODES,
} from '../data/mockData';
import {
  MAX_TEAM_SIZE,
  MIN_TEAM_SIZE,
  TEAM_SIZE_OPTIONS,
  normalizeTeam,
  validateTeamSize,
} from '../utils/teamUtils';
import { CloseIcon } from './Icons';
import './Modal.css';

export default function CreateTeamModal({ onClose, onCreateTeam, currentUser }) {
  const [teamName, setTeamName] = useState('');
  const [hackathon, setHackathon] = useState('');
  const [description, setDescription] = useState('');
  const [maxMembers, setMaxMembers] = useState(MAX_TEAM_SIZE);
  const [neededRoles, setNeededRoles] = useState(['Frontend']);
  const [selectedSkills, setSelectedSkills] = useState(['React', 'Node.js']);
  const [acceptsBeginners, setAcceptsBeginners] = useState(true);
  const [requiresMentorship, setRequiresMentorship] = useState(false);
  const [preferredMode, setPreferredMode] = useState('Hybrid');
  const [preferredTimezone, setPreferredTimezone] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const toggleItem = (value, list, setList) => {
    if (list.includes(value)) {
      setList(list.filter((item) => item !== value));
    } else {
      setList([...list, value]);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!teamName.trim()) {
      setError('Please enter a team name.');
      return;
    }
    if (!description.trim()) {
      setError('Please add a brief project description.');
      return;
    }

    const sizeError = validateTeamSize(maxMembers);
    if (sizeError) {
      setError(sizeError);
      return;
    }

    if (neededRoles.length === 0) {
      setError('Select at least one role you are looking for.');
      return;
    }

    if (selectedSkills.length === 0) {
      setError('Select at least one skill for your tech stack.');
      return;
    }

    const leadName = currentUser ? currentUser.name : 'You (Team Lead)';
    const createdTeam = normalizeTeam({
      id: `team-${Date.now()}`,
      name: teamName.trim(),
      hackathon: hackathon.trim() || 'Open Hackathon · General Track',
      description: description.trim(),
      membersCount: 1,
      maxMembers: Number(maxMembers),
      neededRoles,
      skills: selectedSkills,
      matchScore: 95,
      lead: leadName,
      acceptsBeginners,
      requiresMentorship,
      preferredMode,
      preferredTimezone,
      members: [
        {
          id: `lead-${Date.now()}`,
          name: leadName,
          role: currentUser?.role || 'Team Lead',
          experienceLevel: currentUser?.experienceLevel || 'Intermediate',
          skills:
            currentUser?.skills?.length > 0
              ? currentUser.skills
              : selectedSkills,
        },
      ],
    });

    onCreateTeam(createdTeam);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-team-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <h2 id="create-team-title" className="modal-title">
              Create a Hackathon Team
            </h2>
            <p className="modal-subtitle">
              List your idea, choose a team size ({MIN_TEAM_SIZE}–{MAX_TEAM_SIZE}{' '}
              members), and specify the roles you need.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="form-field">
            <label className="form-label" htmlFor="team-name-input">
              Team / Project Name
            </label>
            <input
              id="team-name-input"
              type="text"
              className="form-input"
              placeholder="e.g. CampusFlow"
              value={teamName}
              onChange={(e) => {
                setTeamName(e.target.value);
                setError('');
              }}
            />
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="hackathon-input">
                Hackathon &amp; Track
              </label>
              <input
                id="hackathon-input"
                type="text"
                className="form-input"
                placeholder="e.g. HackMIT 2026 · AI"
                value={hackathon}
                onChange={(e) => setHackathon(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="team-size-select">
                Team Size ({MIN_TEAM_SIZE}–{MAX_TEAM_SIZE} members)
              </label>
              <select
                id="team-size-select"
                className="form-select"
                value={maxMembers}
                onChange={(e) => {
                  setMaxMembers(Number(e.target.value));
                  setError('');
                }}
              >
                {TEAM_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size} members{size === MAX_TEAM_SIZE ? ' (Max)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="team-desc-input">
              Project Idea
            </label>
            <textarea
              id="team-desc-input"
              className="form-textarea"
              placeholder="Briefly describe what your team is building..."
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setError('');
              }}
            />
          </div>

          <div className="form-field">
            <span className="form-label">Roles Needed</span>
            <div className="chip-selector">
              {ROLE_OPTIONS.map((role) => (
                <button
                  key={role}
                  type="button"
                  className={`chip-option ${
                    neededRoles.includes(role) ? 'is-selected' : ''
                  }`}
                  onClick={() => toggleItem(role, neededRoles, setNeededRoles)}
                >
                  {role}
                </button>
              ))}
            </div>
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
                  onClick={() =>
                    toggleItem(skill, selectedSkills, setSelectedSkills)
                  }
                >
                  {skill}
                </button>
              ))}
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

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="team-mode-select">
                Preferred Mode (optional)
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
          </div>

          {error && <p className="form-error">{error}</p>}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Publish Team
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
