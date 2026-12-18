import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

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

  return {
    id: row?.id ?? fallbackAuthUser?.id ?? null,
    name: fallbackName,
    email: row?.email ?? fallbackAuthUser?.email ?? '',
    college: row?.college ?? '',
    role: primaryRole,
    preferredRoles,
    experienceLevel: ALLOWED_EXPERIENCE_LEVELS.includes(row?.experience_level)
      ? row.experience_level
      : 'Intermediate',
    skills: cleanStringArray(row?.skills),
    skillsToLearn: cleanStringArray(row?.skills_to_learn),
    githubUsername: String(row?.github_username ?? '').trim().replace(/^@/, ''),
    learningNote: row?.learning_note ?? '',
    availabilityWindows: cleanStringArray(row?.availability_windows),
    timezone: row?.timezone ?? '',
    workMode: ALLOWED_WORK_MODES.includes(row?.work_mode)
      ? row.work_mode
      : '',
    readyToCommit: Boolean(row?.ready_to_commit),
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

  return {
    full_name: String(profile.name ?? '').trim(),
    email: String(profile.email ?? '').trim(),
    college: String(profile.college ?? '').trim(),
    preferred_role: preferredRoles[0] ?? 'Frontend',
    preferred_roles: preferredRoles,
    experience_level: ALLOWED_EXPERIENCE_LEVELS.includes(profile.experienceLevel)
      ? profile.experienceLevel
      : 'Intermediate',
    skills: cleanStringArray(profile.skills),
    skills_to_learn: cleanStringArray(profile.skillsToLearn),
    github_username: String(profile.githubUsername ?? '')
      .trim()
      .replace(/^@/, ''),
    learning_note: String(profile.learningNote ?? '').trim(),
    availability_windows: cleanStringArray(profile.availabilityWindows),
    timezone: String(profile.timezone ?? '').trim() || null,
    work_mode: workMode,
    ready_to_commit: Boolean(profile.readyToCommit),
    updated_at: new Date().toISOString(),
  };
}

function assertSupabaseReady() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Database backend is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to client/.env.local and run supabase/proposed_ai_matching_schema.sql.'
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

  // Initialize a profile row if auth user exists without a row yet
  const meta = authUser.user_metadata ?? {};
  const initialPayload = mapUserToDbProfile({
    name:
      meta.full_name ||
      (authUser.email ? authUser.email.split('@')[0].replace(/[._-]/g, ' ') : 'Student'),
    email: authUser.email || '',
    college: meta.college || '',
    preferredRoles: meta.preferred_roles || (meta.preferred_role ? [meta.preferred_role] : ['Frontend']),
    experienceLevel: meta.experience_level || 'Intermediate',
    skills: meta.skills || [],
    skillsToLearn: meta.skills_to_learn || [],
    githubUsername: meta.github_username || '',
    learningNote: meta.learning_note || '',
    availabilityWindows: meta.availability_windows || [],
    timezone: meta.timezone || '',
    workMode: meta.work_mode || '',
    readyToCommit: Boolean(meta.ready_to_commit),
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
