export const MIN_TEAM_SIZE = 1;
export const DEFAULT_TEAM_SIZE = 4;
export const ABSOLUTE_FALLBACK_MAX_SIZE = 50; // Soft safety guard for accidental typos when no event cap exists

export const IDEA_DOMAINS = [
  'Healthcare',
  'FinTech',
  'EdTech',
  'AI/ML',
  'Sustainability',
  'Cybersecurity',
  'Agriculture',
  'Smart Cities',
  'Web3 / Blockchain',
  'Civic Tech',
  'Developer Tools',
  'Other',
];

export const PROFICIENCY_LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

export const APPLICATION_STATUSES = {
  PENDING: 'pending',
  HOLD: 'hold',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
};

export function normalizeEventLimit(limit) {
  if (limit === null || limit === undefined || limit === '') return null;
  const parsed = Number(limit);
  if (!Number.isInteger(parsed) || parsed < 1) return null;
  return parsed;
}

export function clampTeamSize(size, eventMaxMembers = null) {
  const parsed = Number(size);
  const eventLimit = normalizeEventLimit(eventMaxMembers);
  const upperBound = eventLimit ?? ABSOLUTE_FALLBACK_MAX_SIZE;
  if (!Number.isFinite(parsed)) {
    return Math.min(DEFAULT_TEAM_SIZE, upperBound);
  }
  return Math.min(upperBound, Math.max(MIN_TEAM_SIZE, Math.trunc(parsed)));
}

export function validateTeamSize(size, { eventMaxMembers = null, currentMembers = 1 } = {}) {
  const parsed = Number(size);
  if (!Number.isInteger(parsed)) {
    return 'Team size must be a whole number.';
  }
  if (parsed < MIN_TEAM_SIZE) {
    return `Team size must be at least ${MIN_TEAM_SIZE} member.`;
  }
  if (parsed < currentMembers) {
    return `Team size cannot be smaller than current members (${currentMembers}).`;
  }
  const eventLimit = normalizeEventLimit(eventMaxMembers);
  if (eventLimit !== null && parsed > eventLimit) {
    return `Team size exceeds this event's participant limit of ${eventLimit} members.`;
  }
  if (eventLimit === null && parsed > ABSOLUTE_FALLBACK_MAX_SIZE) {
    return `Team size cannot exceed ${ABSOLUTE_FALLBACK_MAX_SIZE} without an explicit event limit.`;
  }
  return '';
}

function cleanList(values) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  const out = [];
  for (const item of values) {
    const trimmed = String(item ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function normalizeRoleRequirement(req, index = 0) {
  const role = String(req?.role ?? 'Member').trim() || 'Member';
  const slotsRaw = Number(req?.slots ?? 1);
  const slots = Number.isInteger(slotsRaw) && slotsRaw >= 1 ? slotsRaw : 1;
  const minProficiency = PROFICIENCY_LEVELS.includes(req?.minProficiency)
    ? req.minProficiency
    : 'Intermediate';

  return {
    id: req?.id || `req-${index}-${role.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    role,
    slots,
    requiredSkills: cleanList(req?.requiredSkills ?? req?.required_skills),
    subSkills: cleanList(req?.subSkills ?? req?.sub_skills),
    description: String(req?.description ?? '').trim(),
    minProficiency,
    beginnersWelcome: req?.beginnersWelcome ?? req?.beginners_welcome ?? true,
    experienceRequirement: String(
      req?.experienceRequirement ?? req?.experience_requirement ?? ''
    ).trim(),
    responsibilities: cleanList(req?.responsibilities),
  };
}

/**
 * Infers the domain label from existing hackathon string when domain is not yet set.
 */
export function inferDomainFromHackathon(hackathon = '') {
  const text = String(hackathon).toLowerCase();
  if (text.includes('health')) return 'Healthcare';
  if (text.includes('fin')) return 'FinTech';
  if (text.includes('edtech') || text.includes('education')) return 'EdTech';
  if (text.includes('sustain') || text.includes('climate') || text.includes('eco')) {
    return 'Sustainability';
  }
  if (text.includes('cyber') || text.includes('security')) return 'Cybersecurity';
  if (text.includes('agri')) return 'Agriculture';
  if (text.includes('city') || text.includes('urban') || text.includes('mobility')) {
    return 'Smart Cities';
  }
  if (text.includes('ai') || text.includes('ml')) return 'AI/ML';
  return 'Other';
}

/**
 * Normalizes either local camelCase team objects or Supabase snake_case rows
 * into a consistent flexible-size frontend team shape.
 */
export function normalizeTeam(rawTeam) {
  const eventMaxMembers = normalizeEventLimit(
    rawTeam.eventMaxMembers ?? rawTeam.event_max_members ?? null
  );

  const rawRequirements = Array.isArray(rawTeam.roleRequirements)
    ? rawTeam.roleRequirements
    : Array.isArray(rawTeam.role_requirements)
      ? rawTeam.role_requirements
      : [];

  const roleRequirements = rawRequirements.map((req, idx) =>
    normalizeRoleRequirement(req, idx)
  );

  const members = Array.isArray(rawTeam.members) ? rawTeam.members : [];
  const rawMax =
    rawTeam.maxMembers ??
    rawTeam.max_members ??
    Math.max(DEFAULT_TEAM_SIZE, members.length + 1);
  const maxMembers = clampTeamSize(rawMax, eventMaxMembers);

  const rawCount = Number(
    rawTeam.membersCount ?? rawTeam.members_count ?? members.length ?? 1
  );
  const membersCount = Number.isFinite(rawCount)
    ? Math.max(0, Math.trunc(rawCount))
    : members.length;

  const neededRoles = cleanList([
    ...(Array.isArray(rawTeam.neededRoles)
      ? rawTeam.neededRoles
      : Array.isArray(rawTeam.needed_roles)
        ? rawTeam.needed_roles
        : []),
    ...roleRequirements.map((r) => r.role),
  ]);

  const customSkills = cleanList(rawTeam.customSkills ?? rawTeam.custom_skills);
  const skills = cleanList([
    ...(Array.isArray(rawTeam.skills) ? rawTeam.skills : []),
    ...customSkills,
    ...roleRequirements.flatMap((r) => r.requiredSkills),
  ]);

  const domain =
    String(rawTeam.domain ?? '').trim() ||
    inferDomainFromHackathon(rawTeam.hackathon);

  const shareIdeaPublicly = Boolean(
    rawTeam.shareIdeaPublicly ?? rawTeam.share_idea_publicly ?? false
  );

  return {
    id: rawTeam.id,
    name: rawTeam.name ?? '',
    hackathon: rawTeam.hackathon ?? 'Open Hackathon · General Track',
    domain,
    shareIdeaPublicly,
    // Keep description as private owner note; UI only displays it publicly when shareIdeaPublicly === true
    description: rawTeam.description ?? '',
    privateIdeaNotes: rawTeam.privateIdeaNotes ?? rawTeam.description ?? '',
    membersCount,
    maxMembers,
    eventMaxMembers,
    neededRoles,
    roleRequirements,
    skills,
    customSkills,
    sponsorTools: cleanList(rawTeam.sponsorTools ?? rawTeam.sponsor_tools),
    matchScore: Number(rawTeam.matchScore ?? rawTeam.match_score ?? 95),
    lead: rawTeam.lead ?? rawTeam.lead_name ?? 'Team Lead',
    leadId: rawTeam.leadId ?? rawTeam.created_by ?? null,
    acceptsBeginners:
      rawTeam.acceptsBeginners ?? rawTeam.accepts_beginners ?? true,
    requiresMentorship:
      rawTeam.requiresMentorship ?? rawTeam.requires_mentorship ?? false,
    preferredMode: rawTeam.preferredMode ?? rawTeam.preferred_mode ?? 'Hybrid',
    preferredTimezone:
      rawTeam.preferredTimezone ?? rawTeam.preferred_timezone ?? '',
    members,
  };
}

export function getTeamVacancy(team) {
  const eventMaxMembers = normalizeEventLimit(
    team?.eventMaxMembers ?? team?.event_max_members ?? null
  );
  const maxMembers = clampTeamSize(
    team?.maxMembers ?? team?.max_members ?? DEFAULT_TEAM_SIZE,
    eventMaxMembers
  );
  const rawMembers = Number(
    team?.membersCount ?? team?.members_count ?? team?.members?.length ?? 0
  );
  const currentMembers = Number.isFinite(rawMembers)
    ? Math.max(0, Math.trunc(rawMembers))
    : 0;
  const spotsLeft = Math.max(0, maxMembers - currentMembers);

  return {
    currentMembers,
    maxMembers,
    eventMaxMembers,
    spotsLeft,
    isFull: currentMembers >= maxMembers,
  };
}

/**
 * Returns slot occupancy per role requirement using current team roster.
 */
export function getRoleSlotSummary(team) {
  const requirements = Array.isArray(team?.roleRequirements)
    ? team.roleRequirements
    : [];
  const members = Array.isArray(team?.members) ? team.members : [];

  return requirements.map((req) => {
    const occupied = members.filter(
      (m) => String(m.role ?? '').trim().toLowerCase() === req.role.toLowerCase()
    ).length;
    return {
      ...req,
      occupied,
      open: Math.max(0, req.slots - occupied),
    };
  });
}

/**
 * Maps a frontend team payload to Supabase-compatible snake_case columns.
 */
export function toSupabaseTeamPayload(team, createdBy = null) {
  const normalized = normalizeTeam(team);
  const membersCount = Math.max(1, normalized.membersCount);

  return {
    name: normalized.name,
    hackathon: normalized.hackathon,
    domain: normalized.domain,
    share_idea_publicly: normalized.shareIdeaPublicly,
    description: normalized.description,
    members_count: membersCount,
    max_members: normalized.maxMembers,
    event_max_members: normalized.eventMaxMembers,
    needed_roles: normalized.neededRoles,
    skills: normalized.skills,
    custom_skills: normalized.customSkills,
    role_requirements: normalized.roleRequirements,
    match_score: normalized.matchScore,
    lead_name: normalized.lead,
    accepts_beginners: normalized.acceptsBeginners,
    requires_mentorship: normalized.requiresMentorship,
    preferred_mode: normalized.preferredMode,
    preferred_timezone: normalized.preferredTimezone,
    ...(createdBy ? { created_by: createdBy } : {}),
  };
}
