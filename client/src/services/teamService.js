import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import {
  normalizeTeam,
  toSupabaseTeamPayload,
} from '../utils/teamUtils';
import { mapDbProfileToUser } from './profileService';

export function isRemoteTeamsAvailable() {
  return Boolean(isSupabaseConfigured && supabase);
}

function getInitials(name = '') {
  return (
    String(name)
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  );
}

function mapMemberRow(row, teamLeadId) {
  const profile = row.profiles ? mapDbProfileToUser(row.profiles) : null;
  const fullName = profile?.name || 'Team Member';
  return {
    id: row.user_id,
    userId: row.user_id,
    name: fullName,
    initials: getInitials(fullName),
    avatarUrl: profile?.avatarUrl || '',
    email: profile?.email || '',
    college: profile?.college || '',
    branchCourse: profile?.branchCourse || '',
    location: profile?.location || '',
    bio: profile?.bio || '',
    role: row.role || profile?.role || 'Member',
    preferredRole: profile?.role || row.role || 'Member',
    preferredRoles: profile?.preferredRoles || [row.role || 'Member'],
    experienceLevel: row.experience_level || profile?.experienceLevel || 'Intermediate',
    skills: profile?.skills || [],
    programmingLanguages: profile?.programmingLanguages || [],
    frameworks: profile?.frameworks || [],
    nonTechnicalSkills: profile?.nonTechnicalSkills || [],
    skillProficiencies: profile?.skillProficiencies || {},
    linkedinUrl: profile?.linkedinUrl || '',
    githubUsername: profile?.githubUsername || '',
    cvStoragePath: profile?.cvStoragePath || profile?.resumePath || '',
    cvFileName: profile?.cvFileName || '',
    cvFileSize: profile?.cvFileSize || 0,
    privacySettings: profile?.privacySettings,
    isLeader: Boolean(teamLeadId && row.user_id === teamLeadId),
    isMentor: Boolean(row.is_mentor),
    joinedAt: row.joined_at || null,
  };
}

function mapApplicationRow(row) {
  const profile = row.profiles ? mapDbProfileToUser(row.profiles) : null;
  const fullName = profile?.name || 'Applicant';
  return {
    id: row.id,
    teamId: row.team_id,
    applicantId: row.applicant_id,
    name: fullName,
    email: profile?.email || '',
    college: profile?.college || '',
    initials: getInitials(fullName),
    avatarUrl: profile?.avatarUrl || '',
    tone: 'ice',
    appliedRole: row.applied_role,
    experienceLevel: profile?.experienceLevel || 'Intermediate',
    skills: profile?.skills || [],
    linkedinUrl: profile?.linkedinUrl || '',
    cvStoragePath: profile?.cvStoragePath || profile?.resumePath || '',
    cvFileName: profile?.cvFileName || '',
    cvFileSize: profile?.cvFileSize || 0,
    privacySettings: profile?.privacySettings,
    learningNote: profile?.learningNote || '',
    availabilityWindows: profile?.availabilityWindows || [],
    timezone: profile?.timezone || '',
    workMode: profile?.workMode || '',
    readyToCommit: Boolean(profile?.readyToCommit),
    status: row.status || 'pending',
    githubUsername: profile?.githubUsername || '',
    githubEvidence: null,
    createdAt: row.created_at || null,
  };
}

/**
 * Fetches teams, their normalized team_roles, team_members (with profiles),
 * and applications visible under RLS. Returns `null` when Supabase is unconfigured
 * or if the user has no active session yet.
 */
export async function fetchTeamsAndApplications(currentUserId = null) {
  if (!isRemoteTeamsAvailable() || !currentUserId) {
    return null;
  }

  const { data: teamRows, error: teamError } = await supabase
    .from('teams')
    .select('*')
    .order('created_at', { ascending: false });

  if (teamError) {
    throw new Error(teamError.message || 'Failed to load teams from Supabase.');
  }

  const teamIds = (teamRows ?? []).map((t) => t.id);
  if (teamIds.length === 0) {
    return { teams: [], applications: [] };
  }

  // Load normalized roles, members+profiles, and applications in parallel
  const [rolesRes, membersRes, appsRes] = await Promise.all([
    supabase.from('team_roles').select('*').in('team_id', teamIds),
    supabase
      .from('team_members')
      .select(
        `
        team_id,
        user_id,
        role,
        experience_level,
        is_mentor,
        joined_at,
        profiles (
          id,
          full_name,
          email,
          avatar_url,
          college,
          branch_course,
          location,
          bio,
          preferred_role,
          preferred_roles,
          experience_level,
          skills,
          programming_languages,
          frameworks,
          non_technical_skills,
          skill_proficiencies,
          linkedin_url,
          github_username,
          cv_storage_path,
          resume_path,
          cv_file_name,
          cv_file_size,
          privacy_settings
        )
      `
      )
      .in('team_id', teamIds),
    supabase
      .from('team_applications')
      .select(
        `
        id,
        team_id,
        applicant_id,
        applied_role,
        status,
        created_at,
        profiles (
          id,
          full_name,
          email,
          avatar_url,
          college,
          preferred_role,
          preferred_roles,
          experience_level,
          skills,
          linkedin_url,
          github_username,
          cv_storage_path,
          resume_path,
          cv_file_name,
          cv_file_size,
          learning_note,
          availability_windows,
          timezone,
          work_mode,
          ready_to_commit,
          privacy_settings
        )
      `
      )
      .in('team_id', teamIds),
  ]);

  const rolesByTeam = new Map();
  if (!rolesRes.error) {
    for (const r of rolesRes.data ?? []) {
      const list = rolesByTeam.get(r.team_id) ?? [];
      list.push(r);
      rolesByTeam.set(r.team_id, list);
    }
  }

  const membersByTeam = new Map();
  if (!membersRes.error) {
    const teamLeadMap = new Map((teamRows ?? []).map((t) => [t.id, t.created_by]));
    for (const m of membersRes.data ?? []) {
      const list = membersByTeam.get(m.team_id) ?? [];
      list.push(mapMemberRow(m, teamLeadMap.get(m.team_id)));
      membersByTeam.set(m.team_id, list);
    }
  }

  const teams = (teamRows ?? []).map((row) => {
    const normalizedRoles = rolesByTeam.get(row.id) ?? [];
    const members = membersByTeam.get(row.id) ?? [];
    return normalizeTeam({
      ...row,
      team_roles: normalizedRoles.length > 0 ? normalizedRoles : undefined,
      role_requirements:
        normalizedRoles.length > 0 ? normalizedRoles : row.role_requirements,
      members,
      members_count: members.length > 0 ? members.length : row.members_count,
    });
  });

  const applications = appsRes.error
    ? []
    : (appsRes.data ?? []).map(mapApplicationRow);

  return { teams, applications };
}

/**
 * Creates a team, persists its normalized roles into `team_roles`, adds the
 * creator into `team_members`, and creates the team group conversation.
 */
export async function createTeamInSupabase(teamDraft, currentUser) {
  if (!isRemoteTeamsAvailable() || !currentUser?.id || String(currentUser.id).startsWith('local-')) {
    return null;
  }

  const payload = toSupabaseTeamPayload(teamDraft, currentUser.id);
  payload.members_count = 1;

  const { data: created, error } = await supabase
    .from('teams')
    .insert(payload)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to create team in Supabase.');
  }

  // Insert normalized roles into team_roles (best-effort if table exists)
  const roleReqs = Array.isArray(teamDraft.roleRequirements)
    ? teamDraft.roleRequirements
    : [];
  if (roleReqs.length > 0) {
    const roleRows = roleReqs.map((r) => ({
      team_id: created.id,
      role_name: String(r.role || r.roleName || '').trim(),
      role_description: String(r.description || r.roleDescription || '').trim(),
      required_skills: Array.isArray(r.requiredSkills) ? r.requiredSkills : [],
      openings: Math.max(1, Number(r.slots ?? r.openings ?? 1)),
      filled_positions: 0,
      is_custom: Boolean(r.isCustom),
    })).filter((r) => r.role_name);

    if (roleRows.length > 0) {
      await supabase.from('team_roles').insert(roleRows);
    }
  }

  // Add creator to team_members (enforces DB capacity trigger safely)
  await supabase.from('team_members').insert({
    team_id: created.id,
    user_id: currentUser.id,
    role: currentUser.role || 'Team Lead',
    experience_level: currentUser.experienceLevel || 'Intermediate',
    is_mentor:
      currentUser.experienceLevel === 'Intermediate' ||
      currentUser.experienceLevel === 'Advanced',
  });

  // Automatically create team group chat (RPC handles authorization cleanly)
  try {
    await supabase.rpc('ensure_team_conversation', { p_team_id: created.id });
  } catch {
    // Non-fatal if migration RPC isn't deployed yet
  }

  return normalizeTeam({
    ...created,
    members: [
      {
        id: currentUser.id,
        userId: currentUser.id,
        name: currentUser.name,
        initials: getInitials(currentUser.name),
        avatarUrl: currentUser.avatarUrl || '',
        college: currentUser.college || '',
        role: currentUser.role || 'Team Lead',
        preferredRole: currentUser.role || 'Team Lead',
        experienceLevel: currentUser.experienceLevel || 'Intermediate',
        skills: currentUser.skills || [],
        linkedinUrl: currentUser.linkedinUrl || '',
        cvStoragePath: currentUser.cvStoragePath || currentUser.resumePath || '',
        cvFileName: currentUser.cvFileName || '',
        privacySettings: currentUser.privacySettings,
        isLeader: true,
      },
    ],
  });
}

export async function updateTeamInSupabase(teamId, patch) {
  if (!isRemoteTeamsAvailable() || !teamId) return null;

  const dbPatch = {};
  if (patch.acceptsBeginners !== undefined) dbPatch.accepts_beginners = Boolean(patch.acceptsBeginners);
  if (patch.requiresMentorship !== undefined) dbPatch.requires_mentorship = Boolean(patch.requiresMentorship);
  if (patch.maxMembers !== undefined) {
    dbPatch.max_members = Number(patch.maxMembers);
    dbPatch.maximum_team_size = Number(patch.maxMembers);
  }
  if (patch.domain !== undefined || patch.projectDomain !== undefined) {
    const d = patch.projectDomain ?? patch.domain;
    dbPatch.domain = d;
    dbPatch.project_domain = d;
  }
  if (patch.isFinalized !== undefined) dbPatch.is_finalized = Boolean(patch.isFinalized);
  if (patch.neededRoles !== undefined) dbPatch.needed_roles = patch.neededRoles;
  if (patch.roleRequirements !== undefined) dbPatch.role_requirements = patch.roleRequirements;

  if (Object.keys(dbPatch).length > 0) {
    const { error } = await supabase.from('teams').update(dbPatch).eq('id', teamId);
    if (error) {
      throw new Error(error.message || 'Failed to update team settings.');
    }
  }

  // Sync normalized team_roles rows if roleRequirements were updated
  if (Array.isArray(patch.roleRequirements)) {
    const { data: existing } = await supabase
      .from('team_roles')
      .select('role_id, role_name')
      .eq('team_id', teamId);

    const keepNames = new Set(
      patch.roleRequirements.map((r) => String(r.role || r.roleName || '').trim().toLowerCase())
    );
    const toDelete = (existing ?? [])
      .filter((row) => !keepNames.has(String(row.role_name).trim().toLowerCase()))
      .map((row) => row.role_id);

    if (toDelete.length > 0) {
      await supabase.from('team_roles').delete().in('role_id', toDelete);
    }

    for (const r of patch.roleRequirements) {
      const roleName = String(r.role || r.roleName || '').trim();
      if (!roleName) continue;
      const existingRow = (existing ?? []).find(
        (e) => e.role_name.trim().toLowerCase() === roleName.toLowerCase()
      );
      if (existingRow) {
        await supabase
          .from('team_roles')
          .update({
            role_description: String(r.description || r.roleDescription || '').trim(),
            required_skills: Array.isArray(r.requiredSkills) ? r.requiredSkills : [],
            openings: Math.max(1, Number(r.slots ?? r.openings ?? 1)),
            is_custom: Boolean(r.isCustom),
            updated_at: new Date().toISOString(),
          })
          .eq('role_id', existingRow.role_id);
      } else {
        await supabase.from('team_roles').insert({
          team_id: teamId,
          role_name: roleName,
          role_description: String(r.description || r.roleDescription || '').trim(),
          required_skills: Array.isArray(r.requiredSkills) ? r.requiredSkills : [],
          openings: Math.max(1, Number(r.slots ?? r.openings ?? 1)),
          filled_positions: 0,
          is_custom: Boolean(r.isCustom),
        });
      }
    }
  }

  return true;
}

export async function createApplicationInSupabase({ teamId, applicantId, appliedRole }) {
  if (!isRemoteTeamsAvailable() || !teamId || !applicantId) return null;

  // Fresh capacity check before inserting application
  const { data: teamCheck } = await supabase
    .from('teams')
    .select('members_count, max_members, maximum_team_size, name')
    .eq('id', teamId)
    .maybeSingle();

  const maxCap = teamCheck?.maximum_team_size ?? teamCheck?.max_members ?? 4;
  if (teamCheck && teamCheck.members_count >= maxCap) {
    throw new Error(`${teamCheck.name || 'This team'} is already full (${teamCheck.members_count}/${maxCap} members).`);
  }

  const { data, error } = await supabase
    .from('team_applications')
    .insert({
      team_id: teamId,
      applicant_id: applicantId,
      applied_role: appliedRole || 'Member',
      status: 'pending',
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to submit join request.');
  }
  return data;
}

export async function withdrawApplicationInSupabase(teamId, applicantId) {
  if (!isRemoteTeamsAvailable() || !teamId || !applicantId) return null;
  const { error } = await supabase
    .from('team_applications')
    .delete()
    .eq('team_id', teamId)
    .eq('applicant_id', applicantId);

  if (error) {
    throw new Error(error.message || 'Failed to cancel join request.');
  }
  return true;
}

export async function decideApplicationInSupabase({ teamId, application, status, leaderId }) {
  if (!isRemoteTeamsAvailable() || !teamId || !application?.id) return null;

  if (status === 'accepted') {
    const { data, error } = await supabase.rpc('accept_team_application', {
      p_team_id: teamId,
      p_application_id: application.id,
    });
    if (error) {
      throw new Error(error.message || 'Could not accept applicant. Team may be full.');
    }
    return data;
  }

  const { error } = await supabase
    .from('team_applications')
    .update({
      status,
      leader_decision_by: leaderId || null,
      decided_at: status === 'pending' ? null : new Date().toISOString(),
    })
    .eq('id', application.id);

  if (error) {
    throw new Error(error.message || 'Failed to update application status.');
  }

  if (status === 'pending' && application.status === 'accepted' && application.applicantId) {
    await supabase
      .from('team_members')
      .delete()
      .eq('team_id', teamId)
      .eq('user_id', application.applicantId);
  }

  return { status };
}
