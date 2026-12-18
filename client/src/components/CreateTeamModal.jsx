import { useEffect, useState } from 'react';
import { ROLE_OPTIONS, SKILL_SUGGESTIONS } from '../data/mockData';
import { CloseIcon } from './Icons';
import './Modal.css';

export default function CreateTeamModal({ onClose, onCreateTeam, currentUser }) {
  const [teamName, setTeamName] = useState('');
  const [hackathon, setHackathon] = useState('');
  const [description, setDescription] = useState('');
  const [neededRoles, setNeededRoles] = useState(['Frontend']);
  const [selectedSkills, setSelectedSkills] = useState(['React', 'Node.js']);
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
    if (neededRoles.length === 0) {
      setError('Select at least one role you are looking for.');
      return;
    }

    onCreateTeam({
      id: `team-${Date.now()}`,
      name: teamName.trim(),
      hackathon: hackathon.trim() || 'Open Hackathon · General Track',
      description: description.trim(),
      membersCount: 1,
      maxMembers: 4,
      neededRoles,
      skills: selectedSkills.length > 0 ? selectedSkills : ['React'],
      matchScore: 95,
      lead: currentUser ? currentUser.name : 'You (Team Lead)',
    });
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
              List your idea and the roles you need so compatible students can
              find you.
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

          <div className="form-field">
            <label className="form-label" htmlFor="hackathon-input">
              Hackathon &amp; Track
            </label>
            <input
              id="hackathon-input"
              type="text"
              className="form-input"
              placeholder="e.g. HackMIT 2026 · AI / EdTech"
              value={hackathon}
              onChange={(e) => setHackathon(e.target.value)}
            />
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
              {SKILL_SUGGESTIONS.slice(0, 8).map((skill) => (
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
