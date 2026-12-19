import { useEffect, useRef, useState } from 'react';
import {
  AVAILABILITY_WINDOWS,
  EXPERIENCE_LEVELS,
  ROLE_OPTIONS,
  SKILL_SUGGESTIONS,
  TIMEZONE_OPTIONS,
  WORK_MODES,
} from '../data/mockData';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { fetchUserProfile, updateUserProfile } from '../services/profileService';
import {
  formatFileSize,
  uploadResumePdf,
  validateCvFile,
} from '../services/storageService';
import {
  DEFAULT_PRIVACY_SETTINGS,
  normalizeLinkedInUrl,
  validateLinkedInUrl,
} from '../utils/privacyUtils';
import {
  CloseIcon,
  FileTextIcon,
  LinkedInIcon,
  TrashIcon,
  UploadIcon,
} from './Icons';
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
  const [college, setCollege] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [linkedinError, setLinkedinError] = useState('');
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

  // Resume PDF Upload state
  const fileInputRef = useRef(null);
  const [resumeFile, setResumeFile] = useState(null);
  const [resumeError, setResumeError] = useState('');
  const [resumeProgress, setResumeProgress] = useState(0);
  const [resumeStatus, setResumeStatus] = useState(''); // '' | 'uploading' | 'success' | 'warning'
  const [resumeStatusMsg, setResumeStatusMsg] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  const toggleItem = (value, list, setList) => {
    if (list.includes(value)) {
      setList(list.filter((item) => item !== value));
    } else {
      setList([...list, value]);
    }
  };

  const handleLinkedInChange = (value) => {
    setLinkedinUrl(value);
    setError('');
    if (value.trim()) {
      setLinkedinError(validateLinkedInUrl(value, { required: true }));
    } else {
      setLinkedinError('');
    }
  };

  const handleResumeSelect = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const validationErr = validateCvFile(file);
    if (validationErr) {
      setResumeError(validationErr);
      setResumeFile(null);
      setResumeStatus('');
      setResumeStatusMsg('');
      event.target.value = '';
      return;
    }
    setResumeError('');
    setResumeFile(file);
    setResumeProgress(0);
    setResumeStatus('');
    setResumeStatusMsg('');
    event.target.value = '';
  };

  const handleClearResume = () => {
    setResumeFile(null);
    setResumeError('');
    setResumeProgress(0);
    setResumeStatus('');
    setResumeStatusMsg('');
  };

  const uploadWithTimeout = (userId, file, timeoutMs = 18000) => {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('Resume upload timed out. Your profile is ready — you can retry uploading from your Profile page.'));
      }, timeoutMs);

      uploadResumePdf(userId, file, {
        onProgress: (pct) => setResumeProgress(pct),
      })
        .then((res) => {
          clearTimeout(timer);
          resolve(res);
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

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

    if (mode === 'register') {
      const liErr = validateLinkedInUrl(linkedinUrl, { required: true });
      if (liErr) {
        setLinkedinError(liErr);
        setError(liErr);
        return;
      }
      if (resumeFile) {
        const fileErr = validateCvFile(resumeFile);
        if (fileErr) {
          setResumeError(fileErr);
          setError(fileErr);
          return;
        }
      }
    }

    const normalizedLinkedIn =
      mode === 'register' ? normalizeLinkedInUrl(linkedinUrl) : '';
    const displayName =
      mode === 'register'
        ? name.trim()
        : email.split('@')[0].replace(/[._-]/g, ' ');
    const formattedName =
      displayName.charAt(0).toUpperCase() + displayName.slice(1);

    setSubmitting(true);

    try {
      if (isSupabaseConfigured && supabase) {
        if (mode === 'login') {
          const { data, error: signInErr } =
            await supabase.auth.signInWithPassword({
              email: email.trim(),
              password,
            });
          if (signInErr) {
            throw new Error(signInErr.message || 'Unable to sign in.');
          }
          const profile = await fetchUserProfile(data.user);
          onAuthSuccess(profile);
          return;
        }

        // Registration flow with Supabase Auth
        const { data: signUpData, error: signUpErr } =
          await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: {
                full_name: formattedName,
                college: college.trim(),
                preferred_role: role,
                preferred_roles: [role],
                experience_level: experienceLevel,
                skills: selectedSkills,
                github_username: githubUsername.trim().replace(/^@/, ''),
                linkedin_url: normalizedLinkedIn,
                learning_note: learningNote.trim(),
                availability_windows: availabilityWindows,
                timezone: showAvailability ? timezone : '',
                work_mode: showAvailability ? workMode : '',
                ready_to_commit: readyToCommit,
                privacy_settings: DEFAULT_PRIVACY_SETTINGS,
              },
            },
          });

        if (signUpErr) {
          const msg = String(signUpErr.message || '').toLowerCase();
          if (msg.includes('rate limit') || msg.includes('over_email_send_rate_limit')) {
            throw new Error(
              'Signup was blocked by Supabase email rate limiting. Turn off "Confirm email" in Supabase Dashboard → Authentication → Providers → Email to allow instant signup with no emails sent.'
            );
          }
          throw new Error(signUpErr.message || 'Registration failed.');
        }

        const authUser = signUpData?.user;
        if (!authUser) {
          throw new Error('Could not create user account.');
        }

        // Obtain a session immediately if signup did not already return one
        let activeSession = signUpData?.session ?? null;
        if (!activeSession) {
          const { data: signInAfterSignUp, error: autoSignInErr } =
            await supabase.auth.signInWithPassword({
              email: email.trim(),
              password,
            });
          if (autoSignInErr) {
            const errMsg = String(autoSignInErr.message || '').toLowerCase();
            if (errMsg.includes('confirm')) {
              throw new Error(
                'Email confirmation is still turned ON in Supabase. Disable "Confirm email" in Supabase Dashboard → Authentication → Providers → Email (no code change needed).'
              );
            }
            throw new Error(autoSignInErr.message || 'Account created, but automatic sign-in failed.');
          }
          activeSession = signInAfterSignUp?.session ?? null;
        }

        if (!activeSession) {
          throw new Error('Account created, but no active session was returned. Please try signing in.');
        }

        // Create/update profile FIRST so slow resume upload never blocks registration
        let userProfile = await updateUserProfile(authUser.id, {
          name: formattedName,
          email: email.trim(),
          college: college.trim(),
          role,
          preferredRoles: [role],
          experienceLevel,
          skills: selectedSkills,
          githubUsername: githubUsername.trim().replace(/^@/, ''),
          linkedinUrl: normalizedLinkedIn,
          learningNote: learningNote.trim(),
          availabilityWindows,
          timezone: showAvailability ? timezone : '',
          workMode: showAvailability ? workMode : '',
          readyToCommit,
          privacySettings: DEFAULT_PRIVACY_SETTINGS,
        });

        let resumeWarning = '';
        if (resumeFile) {
          setResumeStatus('uploading');
          setResumeStatusMsg('Uploading PDF resume securely...');
          try {
            const uploaded = await uploadWithTimeout(authUser.id, resumeFile);
            userProfile = await updateUserProfile(authUser.id, {
              ...userProfile,
              cvStoragePath: uploaded.storagePath,
              resumePath: uploaded.storagePath,
              cvFileName: uploaded.fileName,
              cvFileSize: uploaded.fileSize,
              cvUpdatedAt: uploaded.updatedAt,
            });
            setResumeStatus('success');
            setResumeStatusMsg('Resume uploaded securely to private storage.');
          } catch (uploadErr) {
            setResumeStatus('warning');
            resumeWarning =
              uploadErr?.message ||
              'Resume upload did not finish in time. You can upload it anytime from your Profile.';
            setResumeStatusMsg(resumeWarning);
          }
        }

        onAuthSuccess(userProfile, resumeWarning ? { warning: resumeWarning } : undefined);
        return;
      }

      // Local preview mode fallback (when Supabase env vars are not configured)
      let resumeMeta = {};
      if (mode === 'register' && resumeFile) {
        setResumeStatus('uploading');
        setResumeStatusMsg('Processing PDF resume...');
        try {
          const uploaded = await uploadWithTimeout('local-user', resumeFile);
          resumeMeta = {
            cvStoragePath: uploaded.storagePath,
            resumePath: uploaded.storagePath,
            cvFileName: uploaded.fileName,
            cvFileSize: uploaded.fileSize,
            cvUpdatedAt: uploaded.updatedAt,
            cvPreviewUrl: uploaded.previewUrl,
          };
          setResumeStatus('success');
          setResumeStatusMsg('Resume attached for local preview.');
        } catch (uploadErr) {
          setResumeStatus('warning');
          setResumeStatusMsg(uploadErr?.message || 'Could not attach resume.');
        }
      }

      onAuthSuccess({
        id: `local-${Date.now()}`,
        name: formattedName,
        email: email.trim(),
        college: mode === 'register' ? college.trim() : '',
        role: mode === 'register' ? role : 'Builder',
        preferredRoles: mode === 'register' ? [role] : ['Builder'],
        experienceLevel: mode === 'register' ? experienceLevel : 'Intermediate',
        skills: mode === 'register' ? selectedSkills : [],
        githubUsername:
          mode === 'register' ? githubUsername.trim().replace(/^@/, '') : '',
        linkedinUrl: normalizedLinkedIn,
        learningNote: mode === 'register' ? learningNote.trim() : '',
        availabilityWindows: mode === 'register' ? availabilityWindows : [],
        timezone: mode === 'register' && showAvailability ? timezone : '',
        workMode: mode === 'register' && showAvailability ? workMode : '',
        readyToCommit: mode === 'register' ? readyToCommit : false,
        privacySettings: {
          ...DEFAULT_PRIVACY_SETTINGS,
          showCvToLeaders: Boolean(resumeMeta.cvStoragePath),
        },
        ...resumeMeta,
      });
    } catch (err) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div className={`modal-panel ${mode === 'register' ? 'modal-panel-lg' : ''}`}>
        <div className="modal-header">
          <div>
            <h2 id="auth-modal-title" className="modal-title">
              {mode === 'login' ? 'Welcome back' : 'Create your SkillSync profile'}
            </h2>
            <p className="modal-subtitle">
              {mode === 'login'
                ? 'Sign in to manage your hackathon squads, roles, and messages.'
                : 'Add your LinkedIn profile, optional PDF resume, and preferred role so teams can trust and match with you.'}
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
          noValidate
        >
          {mode === 'register' && (
            <div className="form-row-2">
              <div className="form-field">
                <label className="form-label" htmlFor="auth-name">
                  Full Name<span className="form-required">*</span>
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
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="auth-college">
                  College / University
                </label>
                <input
                  id="auth-college"
                  type="text"
                  className="form-input"
                  placeholder="e.g. IIT Delhi / MIT"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className={mode === 'register' ? 'form-row-2' : 'form-field'}>
            <div className="form-field">
              <label className="form-label" htmlFor="auth-email">
                Student Email<span className="form-required">*</span>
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
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="auth-password">
                Password<span className="form-required">*</span>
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
                required
              />
            </div>
          </div>

          {mode === 'register' && (
            <>
              {/* Mandatory LinkedIn Profile URL */}
              <div className="form-field">
                <label
                  className="form-label"
                  htmlFor="auth-linkedin"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <LinkedInIcon size={14} />
                  <span>
                    LinkedIn Profile URL<span className="form-required">*</span>
                  </span>
                </label>
                <input
                  id="auth-linkedin"
                  type="url"
                  className={`form-input ${linkedinError ? 'has-error' : ''}`}
                  placeholder="https://www.linkedin.com/in/your-name"
                  value={linkedinUrl}
                  onChange={(e) => handleLinkedInChange(e.target.value)}
                  onBlur={() =>
                    setLinkedinError(validateLinkedInUrl(linkedinUrl, { required: true }))
                  }
                  aria-invalid={Boolean(linkedinError)}
                  aria-describedby="auth-linkedin-help"
                  required
                />
                {linkedinError ? (
                  <span id="auth-linkedin-help" className="form-hint is-error">
                    {linkedinError}
                  </span>
                ) : (
                  <span id="auth-linkedin-help" className="form-hint">
                    Required. Displayed on your public profile and to teammates.
                  </span>
                )}
              </div>

              {/* Resume PDF Upload */}
              <div className="form-field">
                <label className="form-label" htmlFor="auth-resume-input">
                  Upload Resume (PDF)
                </label>
                <input
                  ref={fileInputRef}
                  id="auth-resume-input"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleResumeSelect}
                  style={{ display: 'none' }}
                />

                <div
                  className={`resume-upload-box ${resumeFile ? 'has-file' : ''} ${
                    resumeError ? 'has-error' : ''
                  }`}
                >
                  <div className="resume-upload-row">
                    <div className="resume-file-meta">
                      <span className="resume-file-icon" aria-hidden="true">
                        <FileTextIcon size={17} />
                      </span>
                      <div className="resume-file-text">
                        {resumeFile ? (
                          <>
                            <span className="resume-file-name" title={resumeFile.name}>
                              {resumeFile.name}
                            </span>
                            <span className="resume-file-sub">
                              {formatFileSize(resumeFile.size)} · PDF · Stored privately
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="resume-file-name">
                              No file selected (optional)
                            </span>
                            <span className="resume-file-sub">
                              PDF only · Max 5 MB · Private access via signed URLs
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="resume-upload-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={submitting}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <UploadIcon size={14} />
                        <span>{resumeFile ? 'Replace' : 'Choose PDF'}</span>
                      </button>
                      {resumeFile && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={submitting}
                          onClick={handleClearResume}
                          aria-label="Remove selected resume"
                        >
                          <TrashIcon size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {resumeStatus === 'uploading' && (
                    <div className="resume-progress-track" aria-label="Upload progress">
                      <div
                        className="resume-progress-fill"
                        style={{ width: `${resumeProgress}%` }}
                      />
                    </div>
                  )}

                  {resumeError && (
                    <span className="form-hint is-error">{resumeError}</span>
                  )}
                  {resumeStatusMsg && !resumeError && (
                    <span
                      className={`form-hint ${
                        resumeStatus === 'success'
                          ? 'is-success'
                          : resumeStatus === 'warning'
                            ? 'is-error'
                            : ''
                      }`}
                    >
                      {resumeStatusMsg}
                    </span>
                  )}
                </div>
              </div>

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
                <span className="form-label">Technical Skills (select any)</span>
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

              <div className="form-row-2">
                <div className="form-field">
                  <label className="form-label" htmlFor="auth-github">
                    GitHub Username (optional)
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
                    Note for team leads (optional)
                  </label>
                  <input
                    id="auth-learning-note"
                    type="text"
                    className="form-input"
                    placeholder="e.g. Excited to build with FastAPI"
                    value={learningNote}
                    onChange={(e) => setLearningNote(e.target.value)}
                  />
                </div>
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
              {submitting
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating profile...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Profile'}
            </button>
          </div>

          <p className="modal-note">
            {isSupabaseConfigured
              ? 'Secured by Supabase Auth & private Storage.'
              : 'Preview mode — configure VITE_SUPABASE_URL & publishable key to enable live Supabase accounts.'}
          </p>
        </form>
      </div>
    </div>
  );
}
