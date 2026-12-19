import { useEffect, useState } from 'react';
import {
  EXPERIENCE_LEVELS,
  NON_TECHNICAL_SKILL_SUGGESTIONS,
  ROLE_OPTIONS,
  SKILL_SUGGESTIONS,
} from '../data/mockData';
import {
  deleteResumePdf,
  formatFileSize,
  getResumeSignedUrl,
  uploadResumePdf,
} from '../services/storageService';
import {
  normalizeLinkedInUrl,
  normalizePrivacySettings,
  resolveProfileAccess,
  validateLinkedInUrl,
} from '../utils/privacyUtils';
import { IDEA_DOMAINS } from '../utils/teamUtils';
import {
  CloseIcon,
  DownloadIcon,
  EditIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GitHubIcon,
  LinkedInIcon,
  LockIcon,
  MapPinIcon,
  MessageSquareIcon,
  TrashIcon,
  UploadIcon,
} from './Icons';
import './MemberProfileModal.css';

function parseTagList(value) {
  return String(value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function MemberProfileModal({
  profile,
  isOwner = false,
  isAuthorizedLeader = false,
  isTeammate = false,
  initialEditMode = false,
  onClose,
  onSaveProfile,
  onMessageMember,
}) {
  const [editMode, setEditMode] = useState(isOwner && initialEditMode);
  const [draft, setDraft] = useState(() => ({
    ...profile,
    privacySettings: normalizePrivacySettings(profile?.privacySettings),
    skillProficiencies: { ...(profile?.skillProficiencies ?? {}) },
    projects: Array.isArray(profile?.projects) ? [...profile.projects] : [],
    portfolioLinks: Array.isArray(profile?.portfolioLinks)
      ? [...profile.portfolioLinks]
      : [],
  }));
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [newProject, setNewProject] = useState({ title: '', summary: '', tech: '', link: '' });
  const [newLink, setNewLink] = useState({ label: '', url: '' });
  const [cvBusy, setCvBusy] = useState(false);
  const [cvError, setCvError] = useState('');
  const [cvActionMsg, setCvActionMsg] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  if (!profile) return null;

  const access = resolveProfileAccess(profile, {
    isOwner,
    isAuthorizedLeader,
    isTeammate,
  });

  const displayName = profile.name || 'SkillSync Member';
  const initials =
    profile.initials ||
    displayName
      .split(' ')
      .filter(Boolean)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  const toggleDraftArray = (key, value) => {
    const current = Array.isArray(draft[key]) ? draft[key] : [];
    const exists = current.includes(value);
    const next = exists ? current.filter((i) => i !== value) : [...current, value];
    setDraft((prev) => ({ ...prev, [key]: next }));
  };

  const handleAddCustomSkill = () => {
    const trimmed = customSkillInput.trim();
    if (!trimmed) return;
    const current = Array.isArray(draft.skills) ? draft.skills : [];
    if (!current.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setDraft((prev) => ({
        ...prev,
        skills: [...current, trimmed],
        skillProficiencies: {
          ...prev.skillProficiencies,
          [trimmed]: prev.skillProficiencies[trimmed] || 'Intermediate',
        },
      }));
    }
    setCustomSkillInput('');
  };

  const handleCvUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCvError('');
    setCvActionMsg('');
    setCvBusy(true);
    try {
      const result = await uploadResumePdf(profile.id || 'local-user', file);
      setDraft((prev) => ({
        ...prev,
        cvStoragePath: result.storagePath,
        cvFileName: result.fileName,
        cvFileSize: result.fileSize,
        cvUpdatedAt: result.updatedAt,
        cvPreviewUrl: result.previewUrl,
      }));
      setCvActionMsg(
        result.storageMode === 'supabase'
          ? 'CV uploaded securely to private Supabase Storage.'
          : 'CV attached in local preview mode. Connect Supabase to persist remotely.'
      );
    } catch (err) {
      setCvError(err?.message || 'Could not upload CV.');
    } finally {
      setCvBusy(false);
      e.target.value = '';
    }
  };

  const handleCvDelete = async () => {
    setCvError('');
    setCvActionMsg('');
    setCvBusy(true);
    try {
      await deleteResumePdf(draft.cvStoragePath);
      setDraft((prev) => ({
        ...prev,
        cvStoragePath: '',
        cvFileName: '',
        cvFileSize: 0,
        cvUpdatedAt: null,
        cvPreviewUrl: null,
      }));
      setCvActionMsg('CV removed from profile.');
    } catch (err) {
      setCvError(err?.message || 'Failed to delete CV.');
    } finally {
      setCvBusy(false);
    }
  };

  const handleViewCv = async (targetProfile) => {
    setCvError('');
    try {
      const url = await getResumeSignedUrl(
        targetProfile.cvStoragePath,
        targetProfile.cvPreviewUrl
      );
      if (!url) {
        setCvActionMsg(
          'CV file metadata is present, but no file binary is stored yet in this local preview.'
        );
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setCvError(err?.message || 'Unable to open CV.');
    }
  };

  const handleAddProject = () => {
    if (!newProject.title.trim()) return;
    setDraft((prev) => ({
      ...prev,
      projects: [
        ...(prev.projects ?? []),
        {
          id: `proj-${Date.now()}`,
          title: newProject.title.trim(),
          summary: newProject.summary.trim(),
          tech: parseTagList(newProject.tech),
          link: newProject.link.trim(),
        },
      ],
    }));
    setNewProject({ title: '', summary: '', tech: '', link: '' });
  };

  const handleAddLink = () => {
    if (!newLink.url.trim()) return;
    setDraft((prev) => ({
      ...prev,
      portfolioLinks: [
        ...(prev.portfolioLinks ?? []),
        {
          id: `link-${Date.now()}`,
          label: newLink.label.trim() || 'Portfolio',
          url: newLink.url.trim(),
        },
      ],
    }));
    setNewLink({ label: '', url: '' });
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!String(draft.name ?? '').trim()) {
      setFormError('Full name is required.');
      return;
    }
    const linkedInErr = validateLinkedInUrl(draft.linkedinUrl);
    if (linkedInErr) {
      setFormError(linkedInErr);
      return;
    }
    setFormError('');
    onSaveProfile?.({
      ...draft,
      name: draft.name.trim(),
      linkedinUrl: normalizeLinkedInUrl(draft.linkedinUrl),
      programmingLanguages:
        typeof draft.programmingLanguages === 'string'
          ? parseTagList(draft.programmingLanguages)
          : draft.programmingLanguages ?? [],
      frameworks:
        typeof draft.frameworks === 'string'
          ? parseTagList(draft.frameworks)
          : draft.frameworks ?? [],
    });
    setEditMode(false);
  };

  const privacy = normalizePrivacySettings(draft.privacySettings);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-profile-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel profile-modal-panel">
        <div className="modal-header">
          <div className="profile-header-identity">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={displayName}
                className="profile-avatar-img"
              />
            ) : (
              <span className={`profile-avatar-lg tone-${profile.tone || 'steel'}`}>
                {initials}
              </span>
            )}
            <div>
              <h2 id="member-profile-title" className="modal-title">
                {displayName}
              </h2>
              <div className="profile-header-meta">
                <span className="applicant-role-tag">
                  {profile.role || profile.appliedRole || 'Builder'}
                </span>
                <span className={`experience-pill level-${(profile.experienceLevel || 'intermediate').toLowerCase()}`}>
                  {profile.experienceLevel || 'Intermediate'}
                </span>
                {profile.ideaDomain && (
                  <span className="domain-badge">{profile.ideaDomain}</span>
                )}
              </div>
            </div>
          </div>

          <div className="profile-header-actions">
            {isOwner && !editMode && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditMode(true)}
              >
                <EditIcon size={14} />
                <span>Edit Profile</span>
              </button>
            )}
            {!isOwner && onMessageMember && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onMessageMember(profile)}
              >
                <MessageSquareIcon size={14} />
                <span>Message</span>
              </button>
            )}
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close profile"
            >
              <CloseIcon size={18} />
            </button>
          </div>
        </div>

        {/* Restricted View if Privacy Blocks Access */}
        {!access.canViewBasic ? (
          <div className="profile-privacy-lock">
            <LockIcon size={24} />
            <h3>Profile access restricted</h3>
            <p>{access.restrictedReason}</p>
          </div>
        ) : editMode ? (
          <form className="modal-form" onSubmit={handleSave}>
            <div className="form-row-2">
              <div className="form-field">
                <label className="form-label" htmlFor="prof-name">Full Name</label>
                <input
                  id="prof-name"
                  className="form-input"
                  value={draft.name || ''}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="prof-photo">Profile Photo URL (optional)</label>
                <input
                  id="prof-photo"
                  className="form-input"
                  placeholder="https://..."
                  value={draft.avatarUrl || ''}
                  onChange={(e) => setDraft({ ...draft, avatarUrl: e.target.value })}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label className="form-label" htmlFor="prof-college">College / Institution</label>
                <input
                  id="prof-college"
                  className="form-input"
                  placeholder="e.g. UC Berkeley"
                  value={draft.college || ''}
                  onChange={(e) => setDraft({ ...draft, college: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="prof-branch">Branch / Course / Background</label>
                <input
                  id="prof-branch"
                  className="form-input"
                  placeholder="e.g. B.S. Computer Science"
                  value={draft.branchCourse || ''}
                  onChange={(e) => setDraft({ ...draft, branchCourse: e.target.value })}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label className="form-label" htmlFor="prof-location">Location</label>
                <input
                  id="prof-location"
                  className="form-input"
                  placeholder="e.g. San Francisco, CA"
                  value={draft.location || ''}
                  onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="prof-domain">Idea Domain / Interest</label>
                <select
                  id="prof-domain"
                  className="form-select"
                  value={draft.ideaDomain || ''}
                  onChange={(e) => setDraft({ ...draft, ideaDomain: e.target.value })}
                >
                  <option value="">Select domain...</option>
                  {IDEA_DOMAINS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prof-bio">Short Introduction</label>
              <textarea
                id="prof-bio"
                className="form-textarea"
                placeholder="Tell teammates what you enjoy building..."
                value={draft.bio || ''}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prof-private-idea">
                Private Idea Notes (confidential — hidden from other users)
              </label>
              <textarea
                id="prof-private-idea"
                className="form-textarea"
                placeholder="Keep your full problem statement or implementation notes private here."
                value={draft.privateIdeaNotes || ''}
                onChange={(e) => setDraft({ ...draft, privateIdeaNotes: e.target.value })}
              />
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label className="form-label" htmlFor="prof-role">Primary Role</label>
                <select
                  id="prof-role"
                  className="form-select"
                  value={draft.role || 'Frontend'}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="prof-exp">Overall Experience Level</label>
                <select
                  id="prof-exp"
                  className="form-select"
                  value={draft.experienceLevel || 'Intermediate'}
                  onChange={(e) => setDraft({ ...draft, experienceLevel: e.target.value })}
                >
                  {EXPERIENCE_LEVELS.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* LinkedIn & GitHub */}
            <div className="form-row-2">
              <div className="form-field">
                <label className="form-label" htmlFor="prof-linkedin">LinkedIn Profile URL</label>
                <input
                  id="prof-linkedin"
                  type="url"
                  className="form-input"
                  placeholder="https://www.linkedin.com/in/your-name"
                  value={draft.linkedinUrl || ''}
                  onChange={(e) => setDraft({ ...draft, linkedinUrl: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="prof-github">GitHub Username</label>
                <input
                  id="prof-github"
                  className="form-input"
                  placeholder="e.g. alexrivera"
                  value={draft.githubUsername || ''}
                  onChange={(e) => setDraft({ ...draft, githubUsername: e.target.value.replace(/^@/, '') })}
                />
              </div>
            </div>

            {/* CV Upload / Replace / Delete */}
            <div className="profile-edit-box">
              <div className="profile-edit-box-head">
                <span className="form-label">CV / Resume (PDF, max 5 MB)</span>
                <span className="privacy-pill-inline">
                  <LockIcon size={12} /> Consent-gated
                </span>
              </div>
              {draft.cvFileName ? (
                <div className="cv-file-row">
                  <div className="cv-file-meta">
                    <FileTextIcon size={16} />
                    <span>
                      <strong>{draft.cvFileName}</strong>
                      {draft.cvFileSize ? ` · ${formatFileSize(draft.cvFileSize)}` : ''}
                    </span>
                  </div>
                  <div className="cv-file-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleViewCv(draft)}
                    >
                      <DownloadIcon size={13} /> View
                    </button>
                    <label className="btn btn-secondary btn-sm upload-label-btn">
                      <UploadIcon size={13} /> Replace
                      <input type="file" accept="application/pdf,.pdf" hidden onChange={handleCvUpload} />
                    </label>
                    <button
                      type="button"
                      className="btn btn-reject btn-sm"
                      disabled={cvBusy}
                      onClick={handleCvDelete}
                    >
                      <TrashIcon size={13} /> Delete
                    </button>
                  </div>
                </div>
              ) : (
                <label className="cv-dropzone">
                  <UploadIcon size={16} />
                  <span>{cvBusy ? 'Uploading PDF...' : 'Choose PDF Resume / CV to upload'}</span>
                  <input type="file" accept="application/pdf,.pdf" hidden onChange={handleCvUpload} />
                </label>
              )}
              {cvError && <p className="form-error">{cvError}</p>}
              {cvActionMsg && <p className="profile-inline-note">{cvActionMsg}</p>}
            </div>

            {/* Skills & Proficiencies */}
            <div className="form-field">
              <span className="form-label">Technical Skills</span>
              <div className="chip-selector">
                {SKILL_SUGGESTIONS.map((skill) => {
                  const selected = (draft.skills ?? []).includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      className={`chip-option ${selected ? 'is-selected' : ''}`}
                      onClick={() => toggleDraftArray('skills', skill)}
                    >
                      {skill}
                    </button>
                  );
                })}
              </div>
              <div className="inline-add-row">
                <input
                  className="form-input"
                  placeholder="Add custom skill (e.g. GraphQL, OpenCV)..."
                  value={customSkillInput}
                  onChange={(e) => setCustomSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomSkill();
                    }
                  }}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddCustomSkill}>
                  Add
                </button>
              </div>
              {(draft.skills ?? []).length > 0 && (
                <div className="proficiency-editor-grid">
                  {draft.skills.map((skill) => (
                    <div key={skill} className="proficiency-row">
                      <span className="proficiency-skill-name">{skill}</span>
                      <select
                        className="form-select proficiency-select"
                        value={draft.skillProficiencies?.[skill] || 'Intermediate'}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            skillProficiencies: {
                              ...prev.skillProficiencies,
                              [skill]: e.target.value,
                            },
                          }))
                        }
                      >
                        {EXPERIENCE_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>{lvl}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label className="form-label" htmlFor="prof-langs">Programming Languages (comma-separated)</label>
                <input
                  id="prof-langs"
                  className="form-input"
                  placeholder="Python, TypeScript, SQL"
                  value={
                    Array.isArray(draft.programmingLanguages)
                      ? draft.programmingLanguages.join(', ')
                      : draft.programmingLanguages || ''
                  }
                  onChange={(e) => setDraft({ ...draft, programmingLanguages: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="prof-fw">Frameworks &amp; Technologies</label>
                <input
                  id="prof-fw"
                  className="form-input"
                  placeholder="React, FastAPI, PyTorch"
                  value={
                    Array.isArray(draft.frameworks)
                      ? draft.frameworks.join(', ')
                      : draft.frameworks || ''
                  }
                  onChange={(e) => setDraft({ ...draft, frameworks: e.target.value })}
                />
              </div>
            </div>

            <div className="form-field">
              <span className="form-label">Non-Technical Skills</span>
              <div className="chip-selector">
                {NON_TECHNICAL_SKILL_SUGGESTIONS.map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    className={`chip-option ${(draft.nonTechnicalSkills ?? []).includes(skill) ? 'is-selected' : ''}`}
                    onClick={() => toggleDraftArray('nonTechnicalSkills', skill)}
                  >
                    {skill}
                  </button>
                ))}
              </div>
            </div>

            {/* Projects & Portfolio Links */}
            <div className="profile-edit-box">
              <span className="form-label">Projects &amp; Experience</span>
              {(draft.projects ?? []).map((proj) => (
                <div key={proj.id} className="mini-saved-item">
                  <div>
                    <strong>{proj.title}</strong>
                    {proj.summary && <p>{proj.summary}</p>}
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        projects: prev.projects.filter((p) => p.id !== proj.id),
                      }))
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <div className="form-row-2">
                <input
                  className="form-input"
                  placeholder="Project title"
                  value={newProject.title}
                  onChange={(e) => setNewProject({ ...newProject, title: e.target.value })}
                />
                <input
                  className="form-input"
                  placeholder="Project URL (optional)"
                  value={newProject.link}
                  onChange={(e) => setNewProject({ ...newProject, link: e.target.value })}
                />
              </div>
              <div className="inline-add-row">
                <input
                  className="form-input"
                  placeholder="Brief summary..."
                  value={newProject.summary}
                  onChange={(e) => setNewProject({ ...newProject, summary: e.target.value })}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddProject}>
                  Add Project
                </button>
              </div>
            </div>

            <div className="profile-edit-box">
              <span className="form-label">Supporting Portfolio Links</span>
              {(draft.portfolioLinks ?? []).map((item) => (
                <div key={item.id} className="mini-saved-item">
                  <span><strong>{item.label}:</strong> {item.url}</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        portfolioLinks: prev.portfolioLinks.filter((l) => l.id !== item.id),
                      }))
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <div className="inline-add-row">
                <input
                  className="form-input"
                  placeholder="Label (e.g. Behance)"
                  value={newLink.label}
                  onChange={(e) => setNewLink({ ...newLink, label: e.target.value })}
                />
                <input
                  className="form-input"
                  placeholder="https://..."
                  value={newLink.url}
                  onChange={(e) => setNewLink({ ...newLink, url: e.target.value })}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddLink}>
                  Add
                </button>
              </div>
            </div>

            {/* Privacy & Consent Controls */}
            <div className="profile-edit-box">
              <span className="form-label">Privacy &amp; Consent Settings</span>
              <div className="form-field">
                <label className="form-label" htmlFor="prof-visibility">Profile Visibility</label>
                <select
                  id="prof-visibility"
                  className="form-select"
                  value={privacy.profileVisibility}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      privacySettings: {
                        ...privacy,
                        profileVisibility: e.target.value,
                      },
                    }))
                  }
                >
                  <option value="public_members">Visible to authenticated SkillSync members</option>
                  <option value="teams_only">Visible only to my team leaders &amp; teammates</option>
                  <option value="private">Private (only visible to me)</option>
                </select>
              </div>

              <div className="form-toggle-grid">
                <label className="form-checkbox-card">
                  <input
                    type="checkbox"
                    checked={privacy.showLinkedInToLeaders}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        privacySettings: { ...privacy, showLinkedInToLeaders: e.target.checked },
                      }))
                    }
                  />
                  <div>
                    <strong>Share LinkedIn URL</strong>
                    <span>Allow authorized team leaders &amp; teammates to view my LinkedIn.</span>
                  </div>
                </label>

                <label className="form-checkbox-card">
                  <input
                    type="checkbox"
                    checked={privacy.showCvToLeaders}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        privacySettings: { ...privacy, showCvToLeaders: e.target.checked },
                      }))
                    }
                  />
                  <div>
                    <strong>Share CV with team leaders</strong>
                    <span>Only leaders reviewing my application may access my PDF CV.</span>
                  </div>
                </label>

                <label className="form-checkbox-card">
                  <input
                    type="checkbox"
                    checked={privacy.showEmailToMembers}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        privacySettings: { ...privacy, showEmailToMembers: e.target.checked },
                      }))
                    }
                  />
                  <div>
                    <strong>Show email to teammates</strong>
                    <span>Otherwise keep communication inside SkillSync Messages.</span>
                  </div>
                </label>

                <label className="form-checkbox-card">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.openToInvites)}
                    onChange={(e) => setDraft({ ...draft, openToInvites: e.target.checked })}
                  />
                  <div>
                    <strong>Open to team invitations</strong>
                    <span>Let leaders discover and invite me to open slots.</span>
                  </div>
                </label>
              </div>
            </div>

            {formError && <p className="form-error">{formError}</p>}

            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setEditMode(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Profile
              </button>
            </div>
          </form>
        ) : (
          <div className="profile-view-body">
            {/* Academic & Location Summary */}
            <div className="profile-meta-grid">
              {profile.college && (
                <div className="profile-meta-item">
                  <span className="profile-meta-label">Institution</span>
                  <strong>{profile.college}</strong>
                </div>
              )}
              {profile.branchCourse && (
                <div className="profile-meta-item">
                  <span className="profile-meta-label">Background / Course</span>
                  <strong>{profile.branchCourse}</strong>
                </div>
              )}
              {profile.location && (
                <div className="profile-meta-item">
                  <span className="profile-meta-label">Location</span>
                  <strong>
                    <MapPinIcon size={13} /> {profile.location}
                  </strong>
                </div>
              )}
              {access.canViewEmail && profile.email && (
                <div className="profile-meta-item">
                  <span className="profile-meta-label">Email</span>
                  <strong>{profile.email}</strong>
                </div>
              )}
            </div>

            {profile.bio && (
              <div className="profile-section">
                <h3 className="profile-section-title">About</h3>
                <p className="profile-bio-text">{profile.bio}</p>
              </div>
            )}

            {/* LinkedIn / GitHub / CV Links (Consent-gated) */}
            <div className="profile-section">
              <h3 className="profile-section-title">Links &amp; Credentials</h3>
              <div className="profile-links-row">
                {profile.linkedinUrl && access.canViewLinkedIn ? (
                  <a
                    href={normalizeLinkedInUrl(profile.linkedinUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="profile-link-chip is-linkedin"
                  >
                    <LinkedInIcon size={15} />
                    <span>LinkedIn Profile</span>
                    <ExternalLinkIcon size={12} />
                  </a>
                ) : profile.linkedinUrl ? (
                  <span className="profile-link-chip is-locked">
                    <LockIcon size={13} />
                    <span>LinkedIn hidden by privacy settings</span>
                  </span>
                ) : null}

                {profile.githubUsername && (
                  <a
                    href={`https://github.com/${profile.githubUsername}`}
                    target="_blank"
                    rel="noreferrer"
                    className="profile-link-chip"
                  >
                    <GitHubIcon size={15} />
                    <span>@{profile.githubUsername}</span>
                    <ExternalLinkIcon size={12} />
                  </a>
                )}

                {profile.cvFileName && access.canViewCv ? (
                  <button
                    type="button"
                    className="profile-link-chip is-cv"
                    onClick={() => handleViewCv(profile)}
                  >
                    <FileTextIcon size={15} />
                    <span>
                      {profile.cvFileName}
                      {profile.cvFileSize ? ` (${formatFileSize(profile.cvFileSize)})` : ''}
                    </span>
                    <DownloadIcon size={13} />
                  </button>
                ) : profile.cvFileName ? (
                  <span className="profile-link-chip is-locked">
                    <LockIcon size={13} />
                    <span>CV restricted (owner consent required)</span>
                  </span>
                ) : null}

                {(profile.portfolioLinks ?? []).map((link) => (
                  <a
                    key={link.id || link.url}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="profile-link-chip"
                  >
                    <span>{link.label || 'Portfolio'}</span>
                    <ExternalLinkIcon size={12} />
                  </a>
                ))}
              </div>
              {cvActionMsg && <p className="profile-inline-note">{cvActionMsg}</p>}
              {cvError && <p className="form-error">{cvError}</p>}
            </div>

            {/* Technical & Non-Technical Skills */}
            <div className="profile-section">
              <h3 className="profile-section-title">Skills &amp; Proficiency</h3>
              {(profile.skills ?? []).length > 0 ? (
                <div className="profile-skill-badges">
                  {profile.skills.map((skill) => (
                    <span key={skill} className="profile-skill-badge">
                      <span>{skill}</span>
                      {profile.skillProficiencies?.[skill] && (
                        <small>{profile.skillProficiencies[skill]}</small>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="profile-empty-text">No skills listed yet.</p>
              )}

              {(profile.programmingLanguages?.length > 0 || profile.frameworks?.length > 0) && (
                <div className="profile-sub-skills-row">
                  {profile.programmingLanguages?.length > 0 && (
                    <p>
                      <strong>Languages:</strong> {profile.programmingLanguages.join(', ')}
                    </p>
                  )}
                  {profile.frameworks?.length > 0 && (
                    <p>
                      <strong>Frameworks &amp; Tech:</strong> {profile.frameworks.join(', ')}
                    </p>
                  )}
                </div>
              )}

              {profile.nonTechnicalSkills?.length > 0 && (
                <div className="profile-skill-badges" style={{ marginTop: 8 }}>
                  {profile.nonTechnicalSkills.map((s) => (
                    <span key={s} className="stack-chip">{s}</span>
                  ))}
                </div>
              )}
            </div>

            {/* Projects */}
            {profile.projects?.length > 0 && (
              <div className="profile-section">
                <h3 className="profile-section-title">Projects &amp; Experience</h3>
                <div className="profile-projects-list">
                  {profile.projects.map((proj) => (
                    <div key={proj.id || proj.title} className="profile-project-card">
                      <div className="profile-project-top">
                        <strong>{proj.title}</strong>
                        {proj.link && (
                          <a href={proj.link} target="_blank" rel="noreferrer" className="repo-chip">
                            View <ExternalLinkIcon size={11} />
                          </a>
                        )}
                      </div>
                      {proj.summary && <p>{proj.summary}</p>}
                      {proj.tech?.length > 0 && (
                        <div className="team-badges">
                          {proj.tech.map((t) => (
                            <span key={t} className="stack-chip">{t}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Private Idea Notes (Owner only) */}
            {isOwner && profile.privateIdeaNotes && (
              <div className="profile-section profile-private-box">
                <h3 className="profile-section-title">
                  <LockIcon size={13} /> Private Idea Notes (Only visible to you)
                </h3>
                <p>{profile.privateIdeaNotes}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
