export const MIN_TEAM_SIZE = 2;
export const MAX_TEAM_SIZE = 6;
export const TEAM_SIZE_OPTIONS = [2, 3, 4, 5, 6];

export function clampTeamSize(size) {
  const parsed = Number(size);
  if (!Number.isFinite(parsed)) return MAX_TEAM_SIZE;
  return Math.min(MAX_TEAM_SIZE, Math.max(MIN_TEAM_SIZE, Math.trunc(parsed)));
}

export function validateTeamSize(size) {
  const parsed = Number(size);
  if (!Number.isInteger(parsed)) {
    return 'Team size must be a whole number.';
  }
  if (parsed < MIN_TEAM_SIZE || parsed > MAX_TEAM_SIZE) {
    return `Team size must be between ${MIN_TEAM_SIZE} and ${MAX_TEAM_SIZE} members.`;
  }
  return '';
}

/**
 * Normalizes either local camelCase team objects or Supabase snake_case rows
 * into a consistent frontend team shape capped at MAX_TEAM_SIZE (6).
 */
export function normalizeTeam(rawTeam) {
  const maxMembers = clampTeamSize(
    rawTeam.maxMembers ?? rawTeam.max_members ?? MAX_TEAM_SIZE
  );
  const rawCount = Number(
    rawTeam.membersCount ?? rawTeam.members_count ?? 1
  );
  const membersCount = Number.isFinite(rawCount)
    ? Math.min(maxMembers, Math.max(0, Math.trunc(rawCount)))
    : 1;

  return {
    id: rawTeam.id,
    name: rawTeam.name ?? '',
    hackathon: rawTeam.hackathon ?? 'Open Hackathon · General Track',
    description: rawTeam.description ?? '',
    membersCount,
    maxMembers,
    neededRoles: Array.isArray(rawTeam.neededRoles)
      ? rawTeam.neededRoles
      : Array.isArray(rawTeam.needed_roles)
        ? rawTeam.needed_roles
        : [],
    skills: Array.isArray(rawTeam.skills) ? rawTeam.skills : [],
    sponsorTools: Array.isArray(rawTeam.sponsorTools)
      ? rawTeam.sponsorTools
      : Array.isArray(rawTeam.sponsor_tools)
        ? rawTeam.sponsor_tools
        : [],
    matchScore: Number(rawTeam.matchScore ?? rawTeam.match_score ?? 95),
    lead: rawTeam.lead ?? rawTeam.lead_name ?? 'Team Lead',
    acceptsBeginners:
      rawTeam.acceptsBeginners ?? rawTeam.accepts_beginners ?? true,
    requiresMentorship:
      rawTeam.requiresMentorship ?? rawTeam.requires_mentorship ?? false,
    preferredMode: rawTeam.preferredMode ?? rawTeam.preferred_mode ?? 'Hybrid',
    preferredTimezone:
      rawTeam.preferredTimezone ?? rawTeam.preferred_timezone ?? '',
    members: Array.isArray(rawTeam.members) ? rawTeam.members : [],
  };
}

export function getTeamVacancy(team) {
  const maxMembers = clampTeamSize(
    team?.maxMembers ?? team?.max_members ?? MAX_TEAM_SIZE
  );
  const rawMembers = Number(team?.membersCount ?? team?.members_count ?? 0);
  const currentMembers = Number.isFinite(rawMembers)
    ? Math.max(0, Math.trunc(rawMembers))
    : 0;
  const effectiveCap = Math.min(maxMembers, MAX_TEAM_SIZE);
  const spotsLeft = Math.max(0, effectiveCap - currentMembers);

  return {
    currentMembers: Math.min(currentMembers, MAX_TEAM_SIZE),
    maxMembers: effectiveCap,
    spotsLeft,
    isFull: currentMembers >= effectiveCap || currentMembers >= MAX_TEAM_SIZE,
  };
}

/**
 * Maps a frontend team payload to Supabase-compatible snake_case columns.
 */
export function toSupabaseTeamPayload(team, createdBy = null) {
  const maxMembers = clampTeamSize(team.maxMembers ?? team.max_members);
  const membersCount = Math.min(
    maxMembers,
    Math.max(1, Number(team.membersCount ?? team.members_count ?? 1))
  );

  return {
    name: team.name,
    hackathon: team.hackathon,
    description: team.description,
    members_count: membersCount,
    max_members: maxMembers,
    needed_roles: team.neededRoles ?? team.needed_roles ?? [],
    skills: team.skills ?? [],
    match_score: team.matchScore ?? team.match_score ?? 95,
    lead_name: team.lead ?? team.lead_name ?? 'Team Lead',
    accepts_beginners:
      team.acceptsBeginners ?? team.accepts_beginners ?? true,
    requires_mentorship:
      team.requiresMentorship ?? team.requires_mentorship ?? false,
    preferred_mode: team.preferredMode ?? team.preferred_mode ?? 'Hybrid',
    preferred_timezone:
      team.preferredTimezone ?? team.preferred_timezone ?? '',
    ...(createdBy ? { created_by: createdBy } : {}),
  };
}
