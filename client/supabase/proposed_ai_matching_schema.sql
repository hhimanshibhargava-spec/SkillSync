-- =============================================================================
-- SkillSync — PROPOSED Supabase Schema Migration (NOT EXECUTED)
-- =============================================================================
-- This file documents the exact backend tables and columns needed when
-- connecting the SkillSync React frontend to Supabase / Postgres.
-- It does NOT assume any of these tables or columns already exist in production.
-- Review and adjust RLS policies before running in your Supabase project.
-- =============================================================================

-- 1. Extend planned `teams` table (matching client/src/utils/teamUtils.js)
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  hackathon text not null default 'Open Hackathon · General Track',
  description text not null,
  members_count integer not null default 1 check (members_count >= 1 and members_count <= 6),
  max_members integer not null default 6 check (max_members >= 2 and max_members <= 6),
  needed_roles text[] not null default '{}',
  skills text[] not null default '{}',
  match_score numeric default 95,
  lead_name text not null default 'Team Lead',
  created_by uuid references auth.users(id) on delete set null,
  -- New fields for beginner-friendly matching, mentorship & availability
  accepts_beginners boolean not null default true,
  requires_mentorship boolean not null default false,
  preferred_mode text check (preferred_mode in ('In-person', 'Remote', 'Hybrid')) default 'Hybrid',
  preferred_timezone text default '',
  created_at timestamptz not null default now()
);

-- If `teams` already exists in your database, run these additive alters instead:
-- alter table public.teams add column if not exists accepts_beginners boolean not null default true;
-- alter table public.teams add column if not exists requires_mentorship boolean not null default false;
-- alter table public.teams add column if not exists preferred_mode text check (preferred_mode in ('In-person', 'Remote', 'Hybrid')) default 'Hybrid';
-- alter table public.teams add column if not exists preferred_timezone text default '';

-- 2. Participant profiles (skills, experience level, availability & commitment)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  preferred_role text,
  experience_level text not null default 'Intermediate'
    check (experience_level in ('Beginner', 'Intermediate', 'Advanced')),
  skills text[] not null default '{}',
  github_username text,
  learning_note text,
  availability_windows text[] not null default '{}',
  timezone text,
  work_mode text check (work_mode in ('In-person', 'Remote', 'Hybrid')),
  ready_to_commit boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 3. Server-side GitHub public evidence cache (avoids unnecessary repeat fetches)
create table if not exists public.github_evidence_cache (
  github_username text primary key,
  profile_url text,
  public_repos jsonb not null default '[]'::jsonb,
  languages text[] not null default '{}',
  total_commits integer,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '12 hours')
);

-- 4. Team applications (manual leader selection — never auto-rejected by AI score)
create table if not exists public.team_applications (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  applied_role text not null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected')),
  leader_decision_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (team_id, applicant_id)
);

-- 5. Normalized team roster with mentorship pairing support
create table if not exists public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null,
  experience_level text not null
    check (experience_level in ('Beginner', 'Intermediate', 'Advanced')),
  is_mentor boolean not null default false,
  mentee_user_id uuid references public.profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

-- 6. Cached explainable AI recommendations & mentor briefs
create table if not exists public.ai_recommendations_cache (
  team_id uuid not null references public.teams(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  applied_role text not null,
  compatibility_score numeric not null,
  score_breakdown jsonb not null default '{}'::jsonb,
  reasons jsonb not null default '[]'::jsonb,
  beginner_friendly boolean not null default false,
  support_needed text,
  mentor_brief jsonb,
  model_version text not null default 'deterministic-v1',
  generated_at timestamptz not null default now(),
  primary key (team_id, applicant_id)
);

create index if not exists idx_team_applications_team_role
  on public.team_applications (team_id, applied_role, status);

create index if not exists idx_github_evidence_expires
  on public.github_evidence_cache (expires_at);
