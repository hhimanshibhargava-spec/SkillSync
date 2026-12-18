import { hydrateGitHubCacheFromApplicants } from '../utils/githubCache.js';
import { rankApplicantsAndPairMentors } from '../utils/matchingEngine.js';

/**
 * Frontend service facade for SkillSync AI applicant screening.
 * Currently operates on local/mock state because no backend API exists yet.
 * When Supabase / backend endpoints are added, replace the internals of these
 * functions without changing the dashboard UI components.
 */
export const IS_PREVIEW_MODE = true;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function screenApplicantsForRole({
  team,
  applicants,
  roleFilter = 'All',
  simulateError = false,
  delayMs = 280,
}) {
  if (delayMs > 0) {
    await wait(delayMs);
  }

  if (simulateError) {
    throw new Error(
      'Unable to run AI screening right now. Please retry in a moment.'
    );
  }

  if (!team) {
    return {
      rankedApplicants: [],
      mentorship: {
        required: false,
        hasConfirmedMentor: false,
        constraintSatisfied: true,
        summaryMessage: 'Select a team to screen applicants.',
        pairings: [],
        mentorPool: [],
      },
      dataSource: 'local-preview',
    };
  }

  // Reuse already-stored GitHub evidence via local cache so we never re-fetch unnecessarily
  hydrateGitHubCacheFromApplicants(applicants);

  const result = rankApplicantsAndPairMentors(applicants, team, roleFilter);

  return {
    ...result,
    dataSource: 'local-preview',
    screenedAt: new Date().toISOString(),
  };
}
