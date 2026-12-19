/**
 * Privacy & URL validation helpers for SkillSync member profiles.
 * Ensures CVs, LinkedIn URLs, emails, and private ideas strictly respect consent.
 */

export const DEFAULT_PRIVACY_SETTINGS = {
  profileVisibility: 'public_members', // 'public_members' | 'teams_only' | 'private'
  showLinkedInToLeaders: true,
  showCvToLeaders: false,
  showEmailToMembers: false,
  showPrivateIdea: false,
};

export function normalizePrivacySettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const allowedVisibility = ['public_members', 'teams_only', 'private'];
  return {
    profileVisibility: allowedVisibility.includes(input.profileVisibility)
      ? input.profileVisibility
      : DEFAULT_PRIVACY_SETTINGS.profileVisibility,
    showLinkedInToLeaders:
      typeof input.showLinkedInToLeaders === 'boolean'
        ? input.showLinkedInToLeaders
        : DEFAULT_PRIVACY_SETTINGS.showLinkedInToLeaders,
    showCvToLeaders:
      typeof input.showCvToLeaders === 'boolean'
        ? input.showCvToLeaders
        : DEFAULT_PRIVACY_SETTINGS.showCvToLeaders,
    showEmailToMembers:
      typeof input.showEmailToMembers === 'boolean'
        ? input.showEmailToMembers
        : DEFAULT_PRIVACY_SETTINGS.showEmailToMembers,
    showPrivateIdea:
      typeof input.showPrivateIdea === 'boolean'
        ? input.showPrivateIdea
        : DEFAULT_PRIVACY_SETTINGS.showPrivateIdea,
  };
}

export function isValidHttpUrl(url) {
  const trimmed = String(url ?? '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateLinkedInUrl(url, { required = false } = {}) {
  const trimmed = String(url ?? '').trim();
  if (!trimmed) {
    return required ? 'LinkedIn Profile URL is required to register.' : '';
  }
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (
      host !== 'linkedin.com' &&
      host !== 'www.linkedin.com' &&
      !host.endsWith('.linkedin.com')
    ) {
      return 'LinkedIn URL must be a valid linkedin.com profile link (e.g. https://www.linkedin.com/in/your-name).';
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (!cleanPath || cleanPath === '/in' || cleanPath === '/pub') {
      return 'Please include your full LinkedIn profile path (e.g. https://www.linkedin.com/in/your-name).';
    }
    if (!/^\/(in|pub)\/[a-zA-Z0-9_%-]{2,}/.test(cleanPath)) {
      return 'Use your personal LinkedIn profile URL starting with linkedin.com/in/.';
    }
    return '';
  } catch {
    return 'Please enter a valid LinkedIn profile URL (e.g. https://www.linkedin.com/in/your-name).';
  }
}

export function normalizeLinkedInUrl(url) {
  const trimmed = String(url ?? '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/**
 * Determines what profile sections a viewer is authorized to inspect.
 * Context flags:
 * - isOwner: viewer is the profile owner
 * - isAuthorizedLeader: viewer leads a team the subject applied to or was invited by
 * - isTeammate: viewer shares an accepted team roster with the subject
 */
export function resolveProfileAccess(
  profile,
  { isOwner = false, isAuthorizedLeader = false, isTeammate = false } = {}
) {
  if (isOwner) {
    return {
      canViewBasic: true,
      canViewSkills: true,
      canViewLinkedIn: true,
      canViewCv: true,
      canViewEmail: true,
      canViewPrivateIdea: true,
      restrictedReason: '',
    };
  }

  const privacy = normalizePrivacySettings(profile?.privacySettings);
  const visibility = privacy.profileVisibility;

  if (visibility === 'private') {
    return {
      canViewBasic: false,
      canViewSkills: false,
      canViewLinkedIn: false,
      canViewCv: false,
      canViewEmail: false,
      canViewPrivateIdea: false,
      restrictedReason: 'This member has set their profile to Private.',
    };
  }

  const hasTeamContext = isAuthorizedLeader || isTeammate;
  if (visibility === 'teams_only' && !hasTeamContext) {
    return {
      canViewBasic: false,
      canViewSkills: false,
      canViewLinkedIn: false,
      canViewCv: false,
      canViewEmail: false,
      canViewPrivateIdea: false,
      restrictedReason:
        'This member limits full profile visibility to their team leaders and teammates.',
    };
  }

  return {
    canViewBasic: true,
    canViewSkills: true,
    canViewLinkedIn: Boolean(
      privacy.showLinkedInToLeaders && (isAuthorizedLeader || isTeammate || visibility === 'public_members')
    ),
    canViewCv: Boolean(privacy.showCvToLeaders && isAuthorizedLeader),
    canViewEmail: Boolean(privacy.showEmailToMembers && hasTeamContext),
    canViewPrivateIdea: Boolean(privacy.showPrivateIdea),
    restrictedReason: '',
  };
}
