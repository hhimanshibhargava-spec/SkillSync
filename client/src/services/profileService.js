import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import {
  DEFAULT_PRIVACY_SETTINGS,
  normalizeLinkedInUrl,
  normalizePrivacySettings,
} from '../utils/privacyUtils';

const ALLOWED_EXPERIENCE_LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const ALLOWED_WORK_MODES = ['In-person', 'Remote', 'Hybrid'];

function cleanStringArray(values) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  const result = [];
  for (const item of values) {
    const trimmed = String(item ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function cleanProficiencyMap(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const [skill, level] of Object.entries(raw)) {
    const name = String(skill ?? '').trim();
    if (!name) continue;
    out[name] = ALLOWED_EXPERIENCE_LEVELS.includes(level)
      ? level
      : 'Intermediate';
  }
  return out;
}

function cleanProjects(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && String(item.title ?? '').trim())
    .map((item, idx) => ({
      id: item.id || `proj-${idx}-${Date.now()}`,
      title: String(item.title ?? '').trim(),
      summary: String(item.summary ?? '').trim(),
      tech: cleanStringArray(item.tech),
      link: String(item.link ?? '').trim(),
    }));
}

function cleanPortfolioLinks(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && String(item.url ?? '').trim())
    .map((item, idx) => ({
      id: item.id || `link-${idx}`,
      label: String(item.label ?? 'Portfolio').trim() || 'Portfolio',
      url: String(item.url ?? '').trim(),
    }));
}

export function mapDbProfileToUser(row, fallbackAuthUser = null) {
  const preferredRoles = cleanStringArray(
    row?.preferred_roles?.length
      ? row.preferred_roles
      : row?.preferred_role
        ? [row.preferred_role]
        : fallbackAuthUser?.user_metadata?.preferred_roles ??
          (fallbackAuthUser?.user_metadata?.preferred_role
            ? [fallbackAuthUser.user_metadata.preferred_role]
            : ['Frontend'])
  );

  const primaryRole =
    row?.preferred_role || preferredRoles[0] || 'Frontend';

  const fallbackName =
    row?.full_name ||
    fallbackAuthUser?.user_metadata?.full_name ||
    (fallbackAuthUser?.email
      ? fallbackAuthUser.email.split('@')[0].replace(/[._-]/g, ' ')
      : 'Student');

  const programmingLanguages = cleanStringArray(row?.programming_languages);
  const frameworks = cleanStringArray(row?.frameworks);
  const nonTechnicalSkills = cleanStringArray(row?.non_technical_skills);
  const skills = cleanStringArray([
    ...cleanStringArray(row?.skills),
    ...programmingLanguages,
    ...frameworks,
  ]);

  return {
    id: row?.id ?? fallbackAuthUser?.id ?? null,
    name: fallbackName,
    email: row?.email ?? fallbackAuthUser?.email ?? '',
    avatarUrl: row?.avatar_url ?? '',
    college: row?.college ?? '',
    branchCourse: row?.branch_course ?? '',
    location: row?.location ?? '',
    bio: row?.bio ?? '',
    role: primaryRole,
    preferredRoles,
    experienceLevel: ALLOWED_EXPERIENCE_LEVELS.includes(row?.experience_level)
      ? row.experience_level
      : 'Intermediate',
    skills,
    programmingLanguages,
    frameworks,
    nonTechnicalSkills,
    skillProficiencies: cleanProficiencyMap(row?.skill_proficiencies),
    skillsToLearn: cleanStringArray(row?.skills_to_learn),
    projects: cleanProjects(row?.projects),
    portfolioLinks: cleanPortfolioLinks(row?.portfolio_links),
    githubUsername: String(row?.github_username ?? '').trim().replace(/^@/, ''),
    linkedinUrl: row?.linkedin_url ?? '',
    cvStoragePath: row?.cv_storage_path ?? row?.resume_path ?? '',
    resumePath: row?.resume_path ?? row?.cv_storage_path ?? '',
    cvFileName: row?.cv_file_name ?? '',
    cvFileSize: row?.cv_file_size ?? 0,
    cvUpdatedAt: row?.cv_updated_at ?? null,
    cvPreviewUrl: null,
    ideaDomain: row?.idea_domain ?? '',
    privateIdeaNotes: row?.private_idea_notes ?? '',
    learningNote: row?.learning_note ?? '',
    availabilityWindows: cleanStringArray(row?.availability_windows),
    timezone: row?.timezone ?? '',
    workMode: ALLOWED_WORK_MODES.includes(row?.work_mode)
      ? row.work_mode
      : '',
    readyToCommit: Boolean(row?.ready_to_commit),
    openToInvites: row?.open_to_invites !== false,
    privacySettings: normalizePrivacySettings(
      row?.privacy_settings ?? DEFAULT_PRIVACY_SETTINGS
    ),
    updatedAt: row?.updated_at ?? null,
  };
}

export function mapUserToDbProfile(profile) {
  const preferredRoles = cleanStringArray(
    profile.preferredRoles?.length
      ? profile.preferredRoles
      : profile.role
        ? [profile.role]
        : []
  );

  const workMode = ALLOWED_WORK_MODES.includes(profile.workMode)
    ? profile.workMode
    : null;

  const programmingLanguages = cleanStringArray(profile.programmingLanguages);
  const frameworks = cleanStringArray(profile.frameworks);
  const nonTechnicalSkills = cleanStringArray(profile.nonTechnicalSkills);
  const combinedSkills = cleanStringArray([
    ...cleanStringArray(profile.skills),
    ...programmingLanguages,
    ...frameworks,
  ]);

  return {
    full_name: String(profile.name ?? '').trim(),
    email: String(profile.email ?? '').trim(),
    avatar_url: String(profile.avatarUrl ?? '').trim() || null,
    college: String(profile.college ?? '').trim(),
    branch_course: String(profile.branchCourse ?? '').trim(),
    location: String(profile.location ?? '').trim(),
    bio: String(profile.bio ?? '').trim(),
    preferred_role: preferredRoles[0] ?? 'Frontend',
    preferred_roles: preferredRoles,
    experience_level: ALLOWED_EXPERIENCE_LEVELS.includes(profile.experienceLevel)
      ? profile.experienceLevel
      : 'Intermediate',
    skills: combinedSkills,
    programming_languages: programmingLanguages,
    frameworks,
    non_technical_skills: nonTechnicalSkills,
    skill_proficiencies: cleanProficiencyMap(profile.skillProficiencies),
    skills_to_learn: cleanStringArray(profile.skillsToLearn),
    projects: cleanProjects(profile.projects),
    portfolio_links: cleanPortfolioLinks(profile.portfolioLinks),
    github_username: String(profile.githubUsername ?? '')
      .trim()
      .replace(/^@/, ''),
    linkedin_url: normalizeLinkedInUrl(profile.linkedinUrl) || null,
    cv_storage_path: profile.cvStoragePath || profile.resumePath || null,
    resume_path: profile.resumePath || profile.cvStoragePath || null,
    cv_file_name: profile.cvFileName || null,
    cv_file_size: Number(profile.cvFileSize) || null,
    cv_updated_at: profile.cvUpdatedAt || null,
    idea_domain: String(profile.ideaDomain ?? '').trim(),
    private_idea_notes: String(profile.privateIdeaNotes ?? '').trim(),
    learning_note: String(profile.learningNote ?? '').trim(),
    availability_windows: cleanStringArray(profile.availabilityWindows),
    timezone: String(profile.timezone ?? '').trim() || null,
    work_mode: workMode,
    ready_to_commit: Boolean(profile.readyToCommit),
    open_to_invites: profile.openToInvites !== false,
    privacy_settings: normalizePrivacySettings(profile.privacySettings),
    updated_at: new Date().toISOString(),
  };
}

function assertSupabaseReady() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Database backend is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to client/.env.local and run supabase/migrations/20261219_skillsync_upgrade.sql.'
    );
  }
}

export async function fetchUserProfile(authUser) {
  assertSupabaseReady();
  if (!authUser?.id) {
    throw new Error('Authenticated user ID is required to load profile.');
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Failed to load user profile from database.');
  }

  if (data) {
    return mapDbProfileToUser(data, authUser);
  }

  const meta = authUser.user_metadata ?? {};
  const initialPayload = mapUserToDbProfile({
    name:
      meta.full_name ||
      (authUser.email ? authUser.email.split('@')[0].replace(/[._-]/g, ' ') : 'Student'),
    email: authUser.email || '',
    college: meta.college || '',
    branchCourse: meta.branch_course || '',
    location: meta.location || '',
    bio: meta.bio || '',
    preferredRoles:
      meta.preferred_roles || (meta.preferred_role ? [meta.preferred_role] : ['Frontend']),
    experienceLevel: meta.experience_level || 'Intermediate',
    skills: meta.skills || [],
    programmingLanguages: meta.programming_languages || [],
    frameworks: meta.frameworks || [],
    nonTechnicalSkills: meta.non_technical_skills || [],
    skillsToLearn: meta.skills_to_learn || [],
    githubUsername: meta.github_username || '',
    linkedinUrl: meta.linkedin_url || '',
    learningNote: meta.learning_note || '',
    availabilityWindows: meta.availability_windows || [],
    timezone: meta.timezone || '',
    workMode: meta.work_mode || '',
    readyToCommit: Boolean(meta.ready_to_commit),
    privacySettings: meta.privacy_settings || DEFAULT_PRIVACY_SETTINGS,
  });

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .upsert({ id: authUser.id, ...initialPayload }, { onConflict: 'id' })
    .select('*')
    .single();

  if (insertError) {
    throw new Error(
      insertError.message || 'Failed to initialize user profile in database.'
    );
  }

  return mapDbProfileToUser(created, authUser);
}

export async function updateUserProfile(userId, profileUpdates) {
  assertSupabaseReady();
  if (!userId) {
    throw new Error('You must be signed in to update your profile.');
  }

  const dbPayload = mapUserToDbProfile(profileUpdates);
  if (!dbPayload.full_name) {
    throw new Error('Full name is required.');
  }
  if (dbPayload.preferred_roles.length === 0) {
    throw new Error('Select at least one preferred role.');
  }

  const { data, error } = await supabase
    .from('profiles')
    .upsert({ id: userId, ...dbPayload }, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to save profile changes to database.');
  }

  return mapDbProfileToUser(data);
}

/**
 * Search registered user profiles (respecting RLS visibility) for starting
 * direct conversations or inspecting teammate details.
 */
export async function searchRegisteredProfiles(query = '', excludeUserId = null) {
  if (!isSupabaseConfigured || !supabase) {
    return null;
  }

  let req = supabase
    .from('profiles')
    .select(
      'id, full_name, email, avatar_url, college, branch_course, location, bio, preferred_role, preferred_roles, experience_level, skills, linkedin_url, cv_storage_path, resume_path, cv_file_name, cv_file_size, github_username, privacy_settings'
    )
    .limit(40);

  if (excludeUserId) {
    req = req.neq('id', excludeUserId);
  }

  const trimmed = String(query ?? '').trim();
  if (trimmed) {
    const escaped = trimmed.replace(/[%_,]/g, '');
    if (escaped) {
      req = req.or(`full_name.ilike.%${escaped}%,preferred_role.ilike.%${escaped}%,college.ilike.%${escaped}%`);
    }
  }

  const { data, error } = await req;
  if (error) {
    throw new Error(error.message || 'Failed to search user profiles.');
  }

  return (data ?? []).map((row) => mapDbProfileToUser(row));
}
