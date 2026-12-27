-- First-run personalization answers. These fields customize tips and starter guidance only;
-- they never grant workspace permissions or alter security roles.
alter table public.profiles
  add column if not exists onboarding_persona text,
  add column if not exists onboarding_use_case text,
  add column if not exists onboarding_interests text[] not null default '{}',
  add column if not exists onboarding_team_size text,
  add column if not exists onboarding_referral_source text,
  add column if not exists onboarding_completed_at timestamptz;

alter table public.profiles
  drop constraint if exists profiles_onboarding_persona_check,
  add constraint profiles_onboarding_persona_check
    check (onboarding_persona is null or onboarding_persona in ('founder_owner','executive','manager','team_lead','employee','educator','student','individual')),
  drop constraint if exists profiles_onboarding_use_case_check,
  add constraint profiles_onboarding_use_case_check
    check (onboarding_use_case is null or onboarding_use_case in ('company','education','personal','client_services')),
  drop constraint if exists profiles_onboarding_interests_check,
  add constraint profiles_onboarding_interests_check
    check (
      cardinality(onboarding_interests) <= 4
      and onboarding_interests <@ array['task_tracking','daily_updates','evidence_approvals','team_visibility','reports','permissions','s4_assistant','deadlines']::text[]
    ),
  drop constraint if exists profiles_onboarding_team_size_check,
  add constraint profiles_onboarding_team_size_check
    check (onboarding_team_size is null or onboarding_team_size in ('just_me','2_10','11_50','51_200','201_plus')),
  drop constraint if exists profiles_onboarding_referral_check,
  add constraint profiles_onboarding_referral_check
    check (onboarding_referral_source is null or onboarding_referral_source in ('search','social_media','colleague','video','event','other','prefer_not_to_say'));

comment on column public.profiles.onboarding_persona is 'Optional first-run persona selection; informational only, never used for authorization.';
comment on column public.profiles.onboarding_use_case is 'Optional first-run use case selection; informational only, never used for authorization.';
comment on column public.profiles.onboarding_interests is 'Selected product areas for onboarding guidance; informational only.';
comment on column public.profiles.onboarding_completed_at is 'Timestamp when the account completed E2M first-run questions.';
