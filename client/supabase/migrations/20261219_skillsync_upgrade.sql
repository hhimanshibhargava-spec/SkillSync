-- =============================================================================
-- SkillSync Upgrade Migration (Additive, Idempotent)
-- =============================================================================
-- File: supabase/migrations/20261219_skillsync_upgrade.sql
--
-- IMPORTANT:
-- - This migration preserves existing tables, columns, and records from
--   `supabase/proposed_ai_matching_schema.sql`.
-- - Review all policies carefully in your Supabase SQL Editor before executing.
-- - Do NOT assume any of these tables have already been created in production.
-- =============================================================================

-- Ensure pgcrypto/gen_random_uuid support
create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. EXTENDED PROFILES (LinkedIn, CV metadata, Skills, Projects, Privacy)
-- -----------------------------------------------------------------------------
alter table if exists public.profiles
  add column if not exists avatar_url text,
  add column if not exists branch_course text not null default '',
  add column if not exists location text not null default '',
  add column if not exists bio text not null default '',
  add column if not exists programming_languages text[] not null default '{}',
  add column if not exists frameworks text[] not null default '{}',
  add column if not exists non_technical_skills text[] not null default '{}',
  add column if not exists skill_proficiencies jsonb not null default '{}'::jsonb,
  add column if not exists projects jsonb not null default '[]'::jsonb,
  add column if not exists portfolio_links jsonb not null default '[]'::jsonb,
  add column if not exists linkedin_url text,
  add column if not exists cv_storage_path text,
  add column if not exists cv_file_name text,
  add column if not exists cv_file_size integer,
  add column if not exists cv_updated_at timestamptz,
  add column if not exists idea_domain text not null default '',
  add column if not exists private_idea_notes text not null default '',
  add column if not exists open_to_invites boolean not null default true,
  add column if not exists privacy_settings jsonb not null default '{
    "profileVisibility": "public_members",
    "showLinkedInToLeaders": true,
    "showCvToLeaders": false,
    "showEmailToMembers": false,
    "showPrivateIdea": false
  }'::jsonb;

-- Note: Check existing profiles select policy so privacy settings are enforced.
drop policy if exists "Authenticated users can view profiles" on public.profiles;
create policy "Authenticated users can view permitted profiles"
  on public.profiles for select
  to authenticated
  using (
    auth.uid() = id
    or coalesce(privacy_settings->>'profileVisibility', 'public_members') = 'public_members'
    or (
      coalesce(privacy_settings->>'profileVisibility', 'public_members') = 'teams_only'
      and (
        -- Team leader reviewing an application from this user
        exists (
          select 1
          from public.team_applications ta
          join public.teams t on t.id = ta.team_id
          where ta.applicant_id = profiles.id
            and t.created_by = auth.uid()
        )
        -- Shares a team roster with this user
        or exists (
          select 1
          from public.team_members tm_self
          join public.team_members tm_other on tm_self.team_id = tm_other.team_id
          where tm_self.user_id = auth.uid()
            and tm_other.user_id = profiles.id
        )
        -- Invited by a team leader
        or exists (
          select 1
          from public.team_invitations ti
          join public.teams t on t.id = ti.team_id
          where ti.invitee_id = profiles.id
            and t.created_by = auth.uid()
        )
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 2. TEAMS: FLEXIBLE TEAM SIZE, DOMAIN CONFIDENTIALITY, CUSTOM REQUIREMENTS
-- -----------------------------------------------------------------------------
do $$
begin
  -- Remove hardcoded <= 6 check constraints if present from earlier migration
  if exists (
    select 1 from pg_constraint
    where conname = 'teams_members_count_check'
      and conrelid = 'public.teams'::regclass
  ) then
    alter table public.teams drop constraint teams_members_count_check;
  end if;

  if exists (
    select 1 from pg_constraint
    where conname = 'teams_max_members_check'
      and conrelid = 'public.teams'::regclass
  ) then
    alter table public.teams drop constraint teams_max_members_check;
  end if;
exception
  when undefined_table then
    null;
end $$;

alter table if exists public.teams
  add column if not exists domain text not null default 'AI/ML',
  add column if not exists share_idea_publicly boolean not null default false,
  add column if not exists event_max_members integer,
  add column if not exists custom_skills text[] not null default '{}',
  add column if not exists role_requirements jsonb not null default '[]'::jsonb;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'teams') then
    alter table public.teams
      drop constraint if exists teams_members_count_flexible_check;
    alter table public.teams
      add constraint teams_members_count_flexible_check
      check (members_count >= 1 and members_count <= max_members);

    alter table public.teams
      drop constraint if exists teams_max_members_flexible_check;
    alter table public.teams
      add constraint teams_max_members_flexible_check
      check (
        max_members >= 1
        and (event_max_members is null or max_members <= event_max_members)
      );
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 3. TEAM APPLICATIONS: ADD 'hold' STATUS, INTAKE SNAPSHOT, NO DUPLICATES
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'team_applications') then
    alter table public.team_applications
      drop constraint if exists team_applications_status_check;

    alter table public.team_applications
      add constraint team_applications_status_check
      check (status in ('pending', 'hold', 'accepted', 'rejected'));
  end if;
end $$;

alter table if exists public.team_applications
  add column if not exists requirement_id text,
  add column if not exists intake_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists decision_note text,
  add column if not exists notified_at timestamptz;

-- Allow applicants to withdraw/update their own pending application
drop policy if exists "Applicants can delete own pending applications" on public.team_applications;
create policy "Applicants can delete own pending applications"
  on public.team_applications for delete
  to authenticated
  using (auth.uid() = applicant_id and status in ('pending', 'hold'));

-- -----------------------------------------------------------------------------
-- 4. TEAM INVITATIONS
-- -----------------------------------------------------------------------------
create table if not exists public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invitee_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'Member',
  message text,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'revoked')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (team_id, invitee_id)
);

alter table public.team_invitations enable row level security;

drop policy if exists "Participants can view relevant invitations" on public.team_invitations;
create policy "Participants can view relevant invitations"
  on public.team_invitations for select
  to authenticated
  using (
    auth.uid() = invitee_id
    or auth.uid() = inviter_id
    or exists (
      select 1 from public.teams t
      where t.id = team_invitations.team_id
        and t.created_by = auth.uid()
    )
  );

drop policy if exists "Team leads can create invitations" on public.team_invitations;
create policy "Team leads can create invitations"
  on public.team_invitations for insert
  to authenticated
  with check (
    auth.uid() = inviter_id
    and exists (
      select 1 from public.teams t
      where t.id = team_invitations.team_id
        and t.created_by = auth.uid()
    )
  );

drop policy if exists "Invitee or lead can update invitation" on public.team_invitations;
create policy "Invitee or lead can update invitation"
  on public.team_invitations for update
  to authenticated
  using (
    auth.uid() = invitee_id
    or exists (
      select 1 from public.teams t
      where t.id = team_invitations.team_id
        and t.created_by = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 5. NOTIFICATIONS (Accept / Reject / Hold / Invite / Message alerts)
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;

drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users update own notifications" on public.notifications;
create policy "Users update own notifications"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Authenticated users can send notifications" on public.notifications;
create policy "Authenticated users can send notifications"
  on public.notifications for insert
  to authenticated
  with check (true);

-- -----------------------------------------------------------------------------
-- 6. INTEGRATED MESSAGING (Direct Chats + Team Group Chats + Realtime)
-- -----------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'direct' check (type in ('direct', 'team')),
  team_id uuid references public.teams(id) on delete cascade,
  title text,
  created_by uuid references public.profiles(id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create unique index if not exists idx_conversations_team_unique
  on public.conversations (team_id)
  where type = 'team' and team_id is not null;

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default '1970-01-01T00:00:00Z'::timestamptz,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) > 0 and char_length(body) <= 4000),
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation_created
  on public.messages (conversation_id, created_at asc);

alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;

-- Helper function to check conversation membership without RLS recursion
create or replace function public.is_conversation_member(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = p_user_id
  );
$$;

drop policy if exists "Members can view conversations" on public.conversations;
create policy "Members can view conversations"
  on public.conversations for select
  to authenticated
  using (public.is_conversation_member(id, auth.uid()) or created_by = auth.uid());

drop policy if exists "Authenticated users can create conversations" on public.conversations;
create policy "Authenticated users can create conversations"
  on public.conversations for insert
  to authenticated
  with check (auth.uid() = created_by);

drop policy if exists "Members can view conversation participants" on public.conversation_participants;
create policy "Members can view conversation participants"
  on public.conversation_participants for select
  to authenticated
  using (public.is_conversation_member(conversation_id, auth.uid()));

drop policy if exists "Authorized users can add conversation participants" on public.conversation_participants;
create policy "Authorized users can add conversation participants"
  on public.conversation_participants for insert
  to authenticated
  with check (
    auth.uid() = user_id
    or exists (
      select 1 from public.conversations c
      where c.id = conversation_participants.conversation_id
        and c.created_by = auth.uid()
    )
  );

drop policy if exists "Members can update own read cursor" on public.conversation_participants;
create policy "Members can update own read cursor"
  on public.conversation_participants for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Members can read conversation messages" on public.messages;
create policy "Members can read conversation messages"
  on public.messages for select
  to authenticated
  using (public.is_conversation_member(conversation_id, auth.uid()));

drop policy if exists "Members can send messages" on public.messages;
create policy "Members can send messages"
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and public.is_conversation_member(conversation_id, auth.uid())
  );

-- Enable Supabase Realtime for messages & notifications (safe if already added)
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end $$;

-- -----------------------------------------------------------------------------
-- 7. USER BLOCKS & REPORTS (Safety inside Messaging)
-- -----------------------------------------------------------------------------
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved')),
  created_at timestamptz not null default now()
);

alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;

drop policy if exists "Users manage own blocks" on public.user_blocks;
create policy "Users manage own blocks"
  on public.user_blocks for all
  to authenticated
  using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id);

drop policy if exists "Users submit own reports" on public.user_reports;
create policy "Users submit own reports"
  on public.user_reports for insert
  to authenticated
  with check (auth.uid() = reporter_id);

drop policy if exists "Users view own submitted reports" on public.user_reports;
create policy "Users view own submitted reports"
  on public.user_reports for select
  to authenticated
  using (auth.uid() = reporter_id);

-- -----------------------------------------------------------------------------
-- 8. PRIVATE STORAGE BUCKET FOR CVs / RESUMES (PDF only, consent-gated RLS)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes',
  'resumes',
  false,
  5242880, -- 5 MB
  array['application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['application/pdf'];

-- Storage path convention: resumes/<user_id>/<timestamp>-<sanitized-filename>.pdf
drop policy if exists "Owners can upload own CV" on storage.objects;
create policy "Owners can upload own CV"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners can update own CV" on storage.objects;
create policy "Owners can update own CV"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners can delete own CV" on storage.objects;
create policy "Owners can delete own CV"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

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
        join public.team_applications ta on ta.applicant_id = p.id
        join public.teams t on t.id = ta.team_id
        where p.id::text = (storage.foldername(name))[1]
          and t.created_by = auth.uid()
          and coalesce((p.privacy_settings->>'showCvToLeaders')::boolean, false) = true
      )
    )
  );
