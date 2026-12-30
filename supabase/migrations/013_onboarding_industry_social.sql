-- Professional signup questions: field/industry + specific social referral sources.
alter table public.profiles
  add column if not exists onboarding_industry text;
alter table public.profiles
  drop constraint if exists profiles_onboarding_industry_check,
  add constraint profiles_onboarding_industry_check
    check (onboarding_industry is null or onboarding_industry in ('technology','marketing_media','healthcare','education','retail_ecommerce','construction_realestate','finance','hospitality','other')),
  drop constraint if exists profiles_onboarding_referral_check,
  add constraint profiles_onboarding_referral_check
    check (onboarding_referral_source is null or onboarding_referral_source in ('instagram','whatsapp','snapchat','tiktok','friend','search','social_media','colleague','video','event','other','prefer_not_to_say'));
comment on column public.profiles.onboarding_industry is 'Optional first-run industry selection; informational only, never used for authorization.';
