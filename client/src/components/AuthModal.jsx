import { useEffect, useState } from 'react';
import {
  AVAILABILITY_WINDOWS,
  EXPERIENCE_LEVELS,
  ROLE_OPTIONS,
  SKILL_SUGGESTIONS,
  TIMEZONE_OPTIONS,
  WORK_MODES,
} from '../data/mockData';
import { CloseIcon } from './Icons';
import './Modal.css';

function detectDefaultTimezone() {
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return TIMEZONE_OPTIONS.includes(detected) ? detected : 'UTC';
  } catch {
    return 'UTC';
  }
}

export default function AuthModal({ initialMode = 'login', onClose, onAuthSuccess }) {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Frontend');
  const [experienceLevel, setExperienceLevel] = useState('Intermediate');
  const [selectedSkills, setSelectedSkills] = useState(['React', 'Python']);
  const [githubUsername, setGithubUsername] = useState('');
  const [learningNote, setLearningNote] = useState('');
  const [showAvailability, setShowAvailability] = useState(false);
  const [availabilityWindows, setAvailabilityWindows] = useState([]);
  const [timezone, setTimezone] = useState(detectDefaultTimezone);
  const [workMode, setWorkMode] = useState('Hybrid');
  const [readyToCommit, setReadyToCommit] = useState(false);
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
    if (mode === 'register' && !name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid student email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password should be at least 6 characters.');
      return;
    }

    const displayName =
      mode === 'register'
        ? name.trim()
        : email.split('@')[0].replace(/[._-]/g, ' ');

    onAuthSuccess({
      name: displayName.charAt(0).toUpperCase() + displayName.slice(1),
      email: email.trim(),
      role: mode === 'register' ? role : 'Builder',
      experienceLevel: mode === 'register' ? experienceLevel : 'Intermediate',
      skills: mode === 'register' ? selectedSkills : [],
      githubUsername: mode === 'register' ? githubUsername.trim().replace(/^@/, '') : '',
      learningNote: mode === 'register' ? learningNote.trim() : '',
      availabilityWindows: mode === 'register' ? availabilityWindows : [],
      timezone: mode === 'register' && showAvailability ? timezone : '',
      workMode: mode === 'register' && showAvailability ? workMode : '',
      readyToCommit: mode === 'register' ? readyToCommit : false,
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <h2 id="auth-modal-title" className="modal-title">
              {mode === 'login' ? 'Welcome back' : 'Create your SkillSync profile'}
            </h2>
            <p className="modal-subtitle">
              {mode === 'login'
                ? 'Sign in to manage your hackathon squads and invitations.'
                : 'Set your preferred role so compatible teams can find you.'}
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

        <div className="auth-tabs" role="tablist">
          <button
            id="auth-tab-login"
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            aria-controls="auth-tabpanel"
            className={`auth-tab ${mode === 'login' ? 'is-active' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Login
          </button>
          <button
            id="auth-tab-register"
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            aria-controls="auth-tabpanel"
            className={`auth-tab ${mode === 'register' ? 'is-active' : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Register
          </button>
        </div>

        <form
          id="auth-tabpanel"
          role="tabpanel"
          aria-labelledby={mode === 'login' ? 'auth-tab-login' : 'auth-tab-register'}
          className="modal-form"
          onSubmit={handleSubmit}
        >
          {mode === 'register' && (
            <div className="form-field">
              <label className="form-label" htmlFor="auth-name">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                className="form-input"
                placeholder="e.g. Alex Rivera"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
              />
            </div>
          )}

          <div className="form-field">
            <label className="form-label" htmlFor="auth-email">
              Student Email
            </label>
            <input
              id="auth-email"
              type="email"
              className="form-input"
              placeholder="alex@university.edu"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError('');
              }}
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="auth-password">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              className="form-input"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
            />
          </div>

          {mode === 'register' && (
            <>
              <div className="form-row-2">
                <div className="form-field">
                  <label className="form-label" htmlFor="auth-role">
                    Preferred Hackathon Role
                  </label>
                  <select
                    id="auth-role"
                    className="form-select"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    {ROLE_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="auth-experience">
                    Experience Level
                  </label>
                  <select
                    id="auth-experience"
                    className="form-select"
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value)}
                  >
                    {EXPERIENCE_LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-field">
                <span className="form-label">Skills (select any)</span>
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

              <div className="form-field">
                <label className="form-label" htmlFor="auth-github">
                  GitHub Username (optional — supporting evidence only)
                </label>
                <input
                  id="auth-github"
                  type="text"
                  className="form-input"
                  placeholder="e.g. alexrivera"
                  value={githubUsername}
                  onChange={(e) => setGithubUsername(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="auth-learning-note">
                  Willingness to learn / note for team leads (optional)
                </label>
                <input
                  id="auth-learning-note"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Excited to learn FastAPI or mentor a beginner"
                  value={learningNote}
                  onChange={(e) => setLearningNote(e.target.value)}
                />
              </div>

              <button
                type="button"
                className="optional-section-toggle"
                onClick={() => setShowAvailability((prev) => !prev)}
                aria-expanded={showAvailability}
              >
                <span>Availability &amp; Commitment (optional)</span>
                <span>{showAvailability ? 'Hide' : 'Add'}</span>
              </button>

              {showAvailability && (
                <div className="optional-section-body">
                  <div className="form-field">
                    <span className="form-label">Event Availability Windows</span>
                    <div className="chip-selector">
                      {AVAILABILITY_WINDOWS.map((windowLabel) => (
                        <button
                          key={windowLabel}
                          type="button"
                          className={`chip-option ${
                            availabilityWindows.includes(windowLabel)
                              ? 'is-selected'
                              : ''
                          }`}
                          onClick={() =>
                            toggleItem(
                              windowLabel,
                              availabilityWindows,
                              setAvailabilityWindows
                            )
                          }
                        >
                          {windowLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="form-row-2">
                    <div className="form-field">
                      <label className="form-label" htmlFor="auth-timezone">
                        Timezone
                      </label>
                      <select
                        id="auth-timezone"
                        className="form-select"
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                      >
                        {TIMEZONE_OPTIONS.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-field">
                      <label className="form-label" htmlFor="auth-work-mode">
                        Collaboration Preference
                      </label>
                      <select
                        id="auth-work-mode"
                        className="form-select"
                        value={workMode}
                        onChange={(e) => setWorkMode(e.target.value)}
                      >
                        {WORK_MODES.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <label className="form-checkbox-card">
                    <input
                      type="checkbox"
                      checked={readyToCommit}
                      onChange={(e) => setReadyToCommit(e.target.checked)}
                    />
                    <div>
                      <strong>Ready to commit</strong>
                      <span>
                        Confirm I can participate actively across my selected
                        windows.
                      </span>
                    </div>
                  </label>
                </div>
              )}
            </>
          )}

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
              {mode === 'login' ? 'Sign In' : 'Create Profile'}
            </button>
          </div>

          <p className="modal-note">
            Local preview mode — no backend account required yet.
          </p>
        </form>
      </div>
    </div>
  );
}
