'use strict';

const { bad } = require('./validate');

const PERSONAS = Object.freeze(['founder_owner', 'executive', 'manager', 'team_lead', 'employee', 'educator', 'student', 'individual']);
const USE_CASES = Object.freeze(['company', 'education', 'personal', 'client_services']);
const INTERESTS = Object.freeze(['task_tracking', 'daily_updates', 'evidence_approvals', 'team_visibility', 'reports', 'permissions', 's4_assistant', 'deadlines']);
const TEAM_SIZES = Object.freeze(['just_me', '2_10', '11_50', '51_200', '201_plus']);
const INDUSTRIES = Object.freeze(['technology', 'marketing_media', 'healthcare', 'education', 'retail_ecommerce', 'construction_realestate', 'finance', 'hospitality', 'other']);
const REFERRAL_SOURCES = Object.freeze(['instagram', 'whatsapp', 'snapchat', 'tiktok', 'friend', 'search', 'social_media', 'colleague', 'video', 'event', 'other', 'prefer_not_to_say']);

function choice(value, allowed, label) {
  if (typeof value !== 'string' || !allowed.includes(value)) throw bad(`Choose a valid ${label}.`);
  return value;
}

function validateOnboardingPreferences(input, options = {}) {
  if (input == null && options.optional) return null;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw bad('Complete the short E2M setup questions to continue.');
  const industry = input.industry == null ? null : choice(input.industry, INDUSTRIES, 'field');
  const persona = choice(input.persona, PERSONAS, 'role');
  const useCase = choice(input.useCase, USE_CASES, 'use case');
  const teamSize = choice(input.teamSize, TEAM_SIZES, 'team size');
  const referralSource = choice(input.referralSource, REFERRAL_SOURCES, 'referral source');
  if (!Array.isArray(input.interests)) throw bad('Choose at least one area you are interested in.');
  const interests = [...new Set(input.interests)];
  if (interests.length < 1 || interests.length > 4 || interests.some((v) => typeof v !== 'string' || !INTERESTS.includes(v))) {
    throw bad('Choose between one and four valid interests.');
  }
  return { industry, persona, useCase, interests, teamSize, referralSource };
}

function toProfileColumns(value) {
  return {
    onboarding_industry: value.industry || null,
    onboarding_persona: value.persona,
    onboarding_use_case: value.useCase,
    onboarding_interests: value.interests,
    onboarding_team_size: value.teamSize,
    onboarding_referral_source: value.referralSource,
    onboarding_completed_at: new Date().toISOString(),
  };
}

module.exports = {
  PERSONAS, USE_CASES, INTERESTS, TEAM_SIZES, REFERRAL_SOURCES, INDUSTRIES,
  validateOnboardingPreferences, toProfileColumns,
};
