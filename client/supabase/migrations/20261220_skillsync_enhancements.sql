-- =============================================================================
-- SkillSync Feature Enhancements Migration (Additive, Idempotent)
-- =============================================================================
-- File: supabase/migrations/20261220_skillsync_enhancements.sql
--
-- Prerequisites:
-- - Run AFTER supabase/proposed_ai_matching_schema.sql
-- - Run AFTER supabase/migrations/20261219_skillsync_upgrade.sql
--
-- Goals:
-- 1. Preserve all existing tables, columns, user accounts, and records.
-- 2. Add `resume_path` on profiles (synced with `cv_storage_path`).
-- 3. Add `project_domain` & `maximum_team_size` on teams (synced with `domain` & `max_members`).
-- 4. Create normalized `public.team_roles` table supporting custom roles,
--    openings, filled positions, and descriptions.
-- 5. Enforce maximum team capacity atomically at the DATABASE level to prevent
--    concurrent join/accept races.
-- 6. Tighten `conversation_participants` RLS so unauthorized users cannot join
--    private conversations by guessing UUIDs.
-- 7. Provide safe RPCs for atomic applicant acceptance, direct DM creation
--    (no duplicates), and team group conversation creation.
-- 8. Enable Realtime on messaging tables and add helpful indexes.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. PROFILES: Ensure linkedin_url & resume_path (synced with cv_storage_path)
-- -----------------------------------------------------------------------------
alter table if exists public.profiles
  add column if not exists linkedin_url text,
  add column if not exists cv_storage_path text,
  add column if not exists resume_path text;

-- Backfill resume_path <-> cv_storage_path safely
update public.profiles
set resume_path = cv_storage_path
where resume_path is null and cv_storage_path is not null;

update public.profiles
set cv_storage_path = resume_path
where cv_storage_path is null and resume_path is not null;

create or replace function public.sync_profile_resume_path()
returns trigger
language plpgsql
as $$
begin
  if new.resume_path is distinct from old.resume_path and new.resume_path is not null then
    new.cv_storage_path := new.resume_path;
  elsif new.cv_storage_path is distinct from old.cv_storage_path then
    new.resume_path := new.cv_storage_path;
  elsif new.resume_path is null and new.cv_storage_path is not null then
    new.resume_path := new.cv_storage_path;
  elsif new.cv_storage_path is null and new.resume_path is not null then
    new.cv_storage_path := new.resume_path;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_profile_resume_path on public.profiles;
create trigger trg_sync_profile_resume_path
  before insert or update on public.profiles
  for each row execute function public.sync_profile_resume_path();

-- -----------------------------------------------------------------------------
-- 2. TEAMS: project_domain & maximum_team_size (synced safely, preserves old idea)
-- -----------------------------------------------------------------------------
alter table if exists public.teams
  add column if not exists domain text not null default 'Open Innovation',
  add column if not exists project_domain text,
  add column if not exists maximum_team_size integer,
  add column if not exists is_finalized boolean not null default false;

-- Preserve old description column untouched. Backfill new columns safely.
update public.teams
set project_domain = coalesce(nullif(trim(project_domain), ''), nullif(trim(domain), ''), 'Open Innovation')
where project_domain is null or trim(project_domain) = '';

update public.teams
set maximum_team_size = coalesce(maximum_team_size, max_members, 4)
where maximum_team_size is null;

alter table public.teams
  drop constraint if exists teams_maximum_team_size_positive_check;
alter table public.teams
  add constraint teams_maximum_team_size_positive_check
  check (maximum_team_size is null or maximum_team_size >= 1);

create or replace function public.sync_team_alias_columns()
returns trigger
language plpgsql
as $$
begin
  -- Keep project_domain and domain synchronized
  if tg_op = 'INSERT' then
    new.project_domain := coalesce(nullif(trim(new.project_domain), ''), nullif(trim(new.domain), ''), 'Open Innovation');
    new.domain := new.project_domain;
    new.maximum_team_size := coalesce(new.maximum_team_size, new.max_members, 4);
    new.max_members := new.maximum_team_size;
  else
    if new.project_domain is distinct from old.project_domain and nullif(trim(new.project_domain), '') is not null then
      new.domain := trim(new.project_domain);
    elsif new.domain is distinct from old.domain and nullif(trim(new.domain), '') is not null then
      new.project_domain := trim(new.domain);
    end if;

    if new.maximum_team_size is distinct from old.maximum_team_size and new.maximum_team_size is not null then
      new.max_members := new.maximum_team_size;
    elsif new.max_members is distinct from old.max_members and new.max_members is not null then
      new.maximum_team_size := new.max_members;
    end if;
  end if;

  if new.max_members < 1 then
    raise exception 'Maximum team size must be a positive integer.';
  end if;

  if new.event_max_members is not null and new.max_members > new.event_max_members then
    raise exception 'Maximum team size (%) exceeds event limit (%).', new.max_members, new.event_max_members;
  end if;

  if new.members_count > new.max_members then
    raise exception 'Team capacity (%) cannot be less than current members (%).', new.max_members, new.members_count;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_team_alias_columns on public.teams;
create trigger trg_sync_team_alias_columns
  before insert or update on public.teams
  for each row execute function public.sync_team_alias_columns();

create index if not exists idx_teams_project_domain
  on public.teams (lower(project_domain));

-- -----------------------------------------------------------------------------
-- 3. NORMALIZED TEAM ROLES TABLE (Supports organizer-defined custom roles)
-- -----------------------------------------------------------------------------
create table if not exists public.team_roles (
  role_id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  role_name text not null check (char_length(trim(role_name)) > 0),
  role_description text not null default '',
  required_skills text[] not null default '{}',
  openings integer not null default 1 check (openings >= 1),
  filled_positions integer not null default 0 check (filled_positions >= 0 and filled_positions <= openings),
  is_custom boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_team_roles_team_role_unique
  on public.team_roles (team_id, lower(trim(role_name)));

create index if not exists idx_team_roles_team_id
  on public.team_roles (team_id);

alter table public.team_roles enable row level security;

drop policy if exists "Authenticated users can view team roles" on public.team_roles;
create policy "Authenticated users can view team roles"
  on public.team_roles for select
  to authenticated
  using (true);

drop policy if exists "Team leads can insert team roles" on public.team_roles;
create policy "Team leads can insert team roles"
  on public.team_roles for insert
  to authenticated
  with check (
    exists (
      select 1 from public.teams t
      where t.id = team_roles.team_id
        and t.created_by = auth.uid()
    )
  );

drop policy if exists "Team leads can update team roles" on public.team_roles;
create policy "Team leads can update team roles"
  on public.team_roles for update
  to authenticated
  using (
    exists (
      select 1 from public.teams t
      where t.id = team_roles.team_id
        and t.created_by = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.teams t
      where t.id = team_roles.team_id
        and t.created_by = auth.uid()
    )
  );

drop policy if exists "Team leads can delete team roles" on public.team_roles;
create policy "Team leads can delete team roles"
  on public.team_roles for delete
  to authenticated
  using (
    exists (
      select 1 from public.teams t
      where t.id = team_roles.team_id
        and t.created_by = auth.uid()
    )
  );

-- Backfill team_roles from teams.role_requirements JSONB where not yet present
insert into public.team_roles (team_id, role_name, role_description, required_skills, openings, filled_positions, is_custom)
select
  t.id as team_id,
  trim(req->>'role') as role_name,
  coalesce(trim(req->>'description'), '') as role_description,
  coalesce(
    array(select jsonb_array_elements_text(coalesce(req->'requiredSkills', '[]'::jsonb))),
    '{}'::text[]
  ) as required_skills,
  greatest(1, coalesce((req->>'slots')::integer, 1)) as openings,
  0 as filled_positions,
  coalesce((req->>'isCustom')::boolean, false) as is_custom
from public.teams t
cross join lateral jsonb_array_elements(coalesce(t.role_requirements, '[]'::jsonb)) as req
where nullif(trim(req->>'role'), '') is not null
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 4. CONCURRENCY-SAFE TEAM CAPACITY ENFORCEMENT (Database-level lock)
-- -----------------------------------------------------------------------------
create or replace function public.enforce_team_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max_members integer;
  v_current_count integer;
begin
  -- Lock the team row so concurrent inserts serialize cleanly
  select coalesce(maximum_team_size, max_members)
  into v_max_members
  from public.teams
  where id = new.team_id
  for update;

  if v_max_members is null then
    raise exception 'Team not found.';
  end if;

  select count(*)
  into v_current_count
  from public.team_members
  where team_id = new.team_id;

  if v_current_count >= v_max_members then
    raise exception 'Team is already at maximum capacity (%/% members).', v_current_count, v_max_members
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_team_capacity on public.team_members;
create trigger trg_enforce_team_capacity
  before insert on public.team_members
  for each row execute function public.enforce_team_capacity();

create or replace function public.sync_team_members_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team_id uuid;
  v_count integer;
begin
  v_team_id := coalesce(new.team_id, old.team_id);

  select greatest(1, count(*))
  into v_count
  from public.team_members
  where team_id = v_team_id;

  update public.teams
  set members_count = v_count
  where id = v_team_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_team_members_count on public.team_members;
create trigger trg_sync_team_members_count
  after insert or delete on public.team_members
  for each row execute function public.sync_team_members_count();

create index if not exists idx_team_members_user_id
  on public.team_members (user_id);

-- -----------------------------------------------------------------------------
-- 5. SAFE RPC: ATOMIC ACCEPT APPLICATION (Prevents over-capacity races)
-- -----------------------------------------------------------------------------
create or replace function public.accept_team_application(
  p_team_id uuid,
  p_application_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams%rowtype;
  v_app public.team_applications%rowtype;
  v_applicant public.profiles%rowtype;
  v_current_count integer;
  v_convo_id uuid;
begin
  -- Lock team row for concurrency safety
  select * into v_team
  from public.teams
  where id = p_team_id
  for update;

  if not found then
    raise exception 'Team not found.';
  end if;

  if v_team.created_by <> auth.uid() then
    raise exception 'Only the team leader can accept applicants.'
      using errcode = 'insufficient_privilege';
  end if;

  select * into v_app
  from public.team_applications
  where id = p_application_id
    and team_id = p_team_id
  for update;

  if not found then
    raise exception 'Application not found for this team.';
  end if;

  if v_app.status = 'accepted' then
    return jsonb_build_object(
      'status', 'accepted',
      'members_count', v_team.members_count,
      'max_members', coalesce(v_team.maximum_team_size, v_team.max_members)
    );
  end if;

  select count(*) into v_current_count
  from public.team_members
  where team_id = p_team_id;

  if v_current_count >= coalesce(v_team.maximum_team_size, v_team.max_members) then
    raise exception 'Team is already full (%/% members).',
      v_current_count,
      coalesce(v_team.maximum_team_size, v_team.max_members)
      using errcode = 'check_violation';
  end if;

  select * into v_applicant
  from public.profiles
  where id = v_app.applicant_id;

  insert into public.team_members (team_id, user_id, role, experience_level)
  values (
    p_team_id,
    v_app.applicant_id,
    v_app.applied_role,
    coalesce(v_applicant.experience_level, 'Intermediate')
  )
  on conflict (team_id, user_id) do nothing;

  update public.team_applications
  set status = 'accepted',
      leader_decision_by = auth.uid(),
      decided_at = now()
  where id = p_application_id;

  -- Increment filled_positions on matching team_roles row if within openings
  update public.team_roles
  set filled_positions = least(openings, filled_positions + 1),
      updated_at = now()
  where team_id = p_team_id
    and lower(trim(role_name)) = lower(trim(v_app.applied_role))
    and filled_positions < openings;

  -- Ensure team conversation exists and add accepted member
  select id into v_convo_id
  from public.conversations
  where type = 'team' and team_id = p_team_id
  limit 1;

  if v_convo_id is null then
    insert into public.conversations (type, team_id, title, created_by)
    values ('team', p_team_id, v_team.name || ' · Team Chat', v_team.created_by)
    returning id into v_convo_id;

    insert into public.conversation_participants (conversation_id, user_id)
    values (v_convo_id, v_team.created_by)
    on conflict do nothing;
  end if;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_convo_id, v_app.applicant_id)
  on conflict do nothing;

  select count(*) into v_current_count
  from public.team_members
  where team_id = p_team_id;

  return jsonb_build_object(
    'status', 'accepted',
    'members_count', v_current_count,
    'max_members', coalesce(v_team.maximum_team_size, v_team.max_members),
    'conversation_id', v_convo_id
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. MESSAGING SECURITY HARDENING & SAFE RPCs
-- -----------------------------------------------------------------------------
-- Prevent unauthorized users from self-inserting into arbitrary private conversations!
drop policy if exists "Authorized users can add conversation participants" on public.conversation_participants;
create policy "Authorized users can add conversation participants"
  on public.conversation_participants for insert
  to authenticated
  with check (
    -- Creator of a direct conversation can add participants
    exists (
      select 1 from public.conversations c
      where c.id = conversation_participants.conversation_id
        and c.type = 'direct'
        and c.created_by = auth.uid()
    )
    -- For team conversations, only the team lead or verified team member may be added by the lead or self
    or exists (
      select 1 from public.conversations c
      join public.teams t on t.id = c.team_id
      where c.id = conversation_participants.conversation_id
        and c.type = 'team'
        and (
          t.created_by = auth.uid()
          or (
            conversation_participants.user_id = auth.uid()
            and exists (
              select 1 from public.team_members tm
              where tm.team_id = t.id and tm.user_id = auth.uid()
            )
          )
        )
    )
  );

-- Disallow editing or deleting other users' messages (messages stay tamper-proof)
drop policy if exists "Users can update own messages" on public.messages;
drop policy if exists "Users can delete own messages" on public.messages;

-- Trigger to keep conversations.last_message_at fresh
create or replace function public.bump_conversation_last_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set last_message_at = new.created_at
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists trg_bump_conversation_last_message on public.messages;
create trigger trg_bump_conversation_last_message
  after insert on public.messages
  for each row execute function public.bump_conversation_last_message();

-- RPC: Atomically find or create a 1-on-1 direct conversation (prevents duplicates)
create or replace function public.start_direct_conversation(p_target_user_id uuid)
returns public.conversations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_existing public.conversations%rowtype;
  v_created public.conversations%rowtype;
  v_target_name text;
begin
  if v_caller is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  if p_target_user_id is null or p_target_user_id = v_caller then
    raise exception 'Choose another user to start a conversation.';
  end if;

  -- Check blocks
  if exists (
    select 1 from public.user_blocks
    where (blocker_id = v_caller and blocked_id = p_target_user_id)
       or (blocker_id = p_target_user_id and blocked_id = v_caller)
  ) then
    raise exception 'Cannot message this user.';
  end if;

  -- Reuse existing direct conversation between these two users if present
  select c.* into v_existing
  from public.conversations c
  where c.type = 'direct'
    and exists (
      select 1 from public.conversation_participants cp1
      where cp1.conversation_id = c.id and cp1.user_id = v_caller
    )
    and exists (
      select 1 from public.conversation_participants cp2
      where cp2.conversation_id = c.id and cp2.user_id = p_target_user_id
    )
  order by c.last_message_at desc
  limit 1;

  if found then
    return v_existing;
  end if;

  select full_name into v_target_name
  from public.profiles
  where id = p_target_user_id;

  if not found then
    raise exception 'Recipient profile not found.';
  end if;

  insert into public.conversations (type, title, created_by)
  values ('direct', v_target_name, v_caller)
  returning * into v_created;

  insert into public.conversation_participants (conversation_id, user_id)
  values
    (v_created.id, v_caller),
    (v_created.id, p_target_user_id)
  on conflict do nothing;

  return v_created;
end;
$$;

-- RPC: Ensure a team group conversation exists and caller is authorized to join it
create or replace function public.ensure_team_conversation(p_team_id uuid)
returns public.conversations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_team public.teams%rowtype;
  v_convo public.conversations%rowtype;
  v_is_member boolean;
begin
  if v_caller is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into v_team from public.teams where id = p_team_id;
  if not found then
    raise exception 'Team not found.';
  end if;

  select (
    v_team.created_by = v_caller
    or exists (
      select 1 from public.team_members tm
      where tm.team_id = p_team_id and tm.user_id = v_caller
    )
  ) into v_is_member;

  if not v_is_member then
    raise exception 'Only authorized team members can access this team conversation.'
      using errcode = 'insufficient_privilege';
  end if;

  select * into v_convo
  from public.conversations
  where type = 'team' and team_id = p_team_id
  limit 1;

  if not found then
    insert into public.conversations (type, team_id, title, created_by)
    values ('team', p_team_id, v_team.name || ' · Team Chat', v_team.created_by)
    on conflict (team_id) where type = 'team' and team_id is not null
    do update set title = excluded.title
    returning * into v_convo;
  end if;

  -- Sync all current team members + leader into the conversation
  if v_team.created_by is not null then
    insert into public.conversation_participants (conversation_id, user_id)
    values (v_convo.id, v_team.created_by)
    on conflict do nothing;
  end if;

  insert into public.conversation_participants (conversation_id, user_id)
  select v_convo.id, tm.user_id
  from public.team_members tm
  where tm.team_id = p_team_id
  on conflict do nothing;

  return v_convo;
end;
$$;

-- Helpful indexes for messaging queries
create index if not exists idx_conversation_participants_user
  on public.conversation_participants (user_id);

create index if not exists idx_messages_conversation_created_desc
  on public.messages (conversation_id, created_at desc);

-- Enable Realtime on conversations & conversation_participants too
do $$
begin
  alter publication supabase_realtime add table public.conversations;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.conversation_participants;
exception when duplicate_object then null;
end $$;

-- -----------------------------------------------------------------------------
-- 7. STORAGE POLICY REFINEMENT (Also allow leader of accepted team member with consent)
-- -----------------------------------------------------------------------------
drop policy if exists "Owner or consented team lead can read CV" on storage.objects;
create policy "Owner or consented team lead can read CV"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'resumes'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1
        from public.profiles p
        where p.id::text = (storage.foldername(name))[1]
          and coalesce((p.privacy_settings->>'showCvToLeaders')::boolean, false) = true
          and (
            exists (
              select 1
              from public.team_applications ta
              join public.teams t on t.id = ta.team_id
              where ta.applicant_id = p.id
                and t.created_by = auth.uid()
            )
            or exists (
              select 1
              from public.team_members tm
              join public.teams t on t.id = tm.team_id
              where tm.user_id = p.id
                and t.created_by = auth.uid()
            )
          )
      )
    )
  );
