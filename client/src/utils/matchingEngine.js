import { resolveApplicantGitHubEvidence } from './githubCache.js';

export const EVIDENCE_STATUS = {
  VERIFIED: 'verified',
  PARTIALLY_SUPPORTED: 'partially_supported',
  CLAIMED_ONLY: 'claimed_only',
};

const LEVEL_RANK = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
};

const SKILL_ALIASES = {
  pytorch: ['pytorch', 'torch', 'python'],
  tensorflow: ['tensorflow', 'keras', 'python'],
  fastapi: ['fastapi', 'python', 'rest'],
  react: ['react', 'jsx', 'tsx', 'javascript', 'typescript'],
  typescript: ['typescript', 'ts'],
  javascript: ['javascript', 'js'],
  'node.js': ['node', 'node.js', 'express', 'javascript'],
  postgresql: ['postgresql', 'postgres', 'sql'],
  'tailwind css': ['tailwind', 'tailwindcss', 'css'],
  figma: ['figma', 'ui', 'ux', 'design'],
  flutter: ['flutter', 'dart'],
  python: ['python', 'py'],
};

function normalizeText(value) {
  return String(value ?? '').trim().toLowerCase();
}

function getSkillTokens(skill) {
  const key = normalizeText(skill);
  const aliases = SKILL_ALIASES[key] ?? [];
  return [...new Set([key, ...aliases])];
}

/**
 * Classifies a single skill based on available public repository / project evidence.
 * Explicitly treats GitHub activity as supporting evidence only — never proof of overall skill.
 */
export function classifySkillEvidence(skill, applicant) {
  const normalizedSkill = normalizeText(skill);
  const explicitMap = applicant?.skillEvidence ?? {};
  const explicitEntry =
    explicitMap[skill] ??
    Object.entries(explicitMap).find(
      ([key]) => normalizeText(key) === normalizedSkill
    )?.[1];

  const ghEvidence = resolveApplicantGitHubEvidence(applicant);
  const repos = Array.isArray(ghEvidence?.repos) ? ghEvidence.repos : [];
  const ghLanguages = (ghEvidence?.languages ?? []).map(normalizeText);
  const tokens = getSkillTokens(skill);

  const matchingRepos = repos.filter((repo) => {
    const haystack = [
      repo.name,
      repo.description,
      repo.language,
      ...(repo.topics ?? []),
      ...(repo.skills ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return tokens.some((token) => haystack.includes(token));
  });

  if (explicitEntry?.status) {
    return {
      skill,
      status: explicitEntry.status,
      repos: explicitEntry.repos ?? matchingRepos,
      commitCount:
        typeof explicitEntry.commitCount === 'number'
          ? explicitEntry.commitCount
          : matchingRepos.reduce(
              (sum, repo) =>
                typeof repo.commits === 'number' ? sum + repo.commits : sum,
              0
            ) || null,
      explanation:
        explicitEntry.explanation ??
        buildDefaultEvidenceExplanation(
          explicitEntry.status,
          skill,
          matchingRepos
        ),
    };
  }

  const hasExactLanguageOrTopic =
    matchingRepos.some((repo) => {
      const repoLang = normalizeText(repo.language);
      const repoSkills = (repo.skills ?? []).map(normalizeText);
      const repoTopics = (repo.topics ?? []).map(normalizeText);
      return (
        repoLang === normalizedSkill ||
        repoSkills.includes(normalizedSkill) ||
        repoTopics.includes(normalizedSkill)
      );
    }) || ghLanguages.includes(normalizedSkill);

  const commitCount = matchingRepos.reduce(
    (sum, repo) =>
      typeof repo.commits === 'number' ? sum + repo.commits : sum,
    0
  );

  if (matchingRepos.length >= 1 && hasExactLanguageOrTopic) {
    const status =
      matchingRepos.length >= 2 || commitCount >= 10
        ? EVIDENCE_STATUS.VERIFIED
        : EVIDENCE_STATUS.PARTIALLY_SUPPORTED;
    return {
      skill,
      status,
      repos: matchingRepos,
      commitCount: commitCount > 0 ? commitCount : null,
      explanation: buildDefaultEvidenceExplanation(status, skill, matchingRepos),
    };
  }

  if (matchingRepos.length >= 1 || ghLanguages.some((l) => tokens.includes(l))) {
    return {
      skill,
      status: EVIDENCE_STATUS.PARTIALLY_SUPPORTED,
      repos: matchingRepos,
      commitCount: commitCount > 0 ? commitCount : null,
      explanation: buildDefaultEvidenceExplanation(
        EVIDENCE_STATUS.PARTIALLY_SUPPORTED,
        skill,
        matchingRepos
      ),
    };
  }

  return {
    skill,
    status: EVIDENCE_STATUS.CLAIMED_ONLY,
    repos: [],
    commitCount: null,
    explanation:
      'Self-reported on profile with no matching public repository evidence available yet.',
  };
}

function buildDefaultEvidenceExplanation(status, skill, repos) {
  const repoNames = repos
    .slice(0, 2)
    .map((repo) => repo.name)
    .join(', ');

  if (status === EVIDENCE_STATUS.VERIFIED) {
    return repoNames
      ? `Supported by public project work in ${repoNames} (${skill}).`
      : `Supported by available project evidence for ${skill}.`;
  }
  if (status === EVIDENCE_STATUS.PARTIALLY_SUPPORTED) {
    return repoNames
      ? `Some related public evidence found in ${repoNames}; confirm hands-on depth during kickoff.`
      : `Related language/tooling signal exists, though direct ${skill} project evidence is limited.`;
  }
  return 'Self-reported without supporting public evidence.';
}

function computeTimezoneProximity(applicantTz, teamTz) {
  if (!applicantTz || !teamTz) return { score: 0.75, label: 'Not specified' };
  const a = normalizeText(applicantTz);
  const t = normalizeText(teamTz);
  if (a === t) return { score: 1, label: 'Exact timezone match' };

  const regionA = a.split('/')[0];
  const regionT = t.split('/')[0];
  if (regionA && regionA === regionT) {
    return { score: 0.88, label: 'Same region timezone' };
  }
  return { score: 0.55, label: 'Cross-timezone coordination needed' };
}

function computeModeCompatibility(applicantMode, teamMode) {
  if (!applicantMode || !teamMode) return { score: 0.8, label: 'Flexible / unspecified' };
  if (applicantMode === teamMode) {
    return { score: 1, label: `${applicantMode} match` };
  }
  if (applicantMode === 'Hybrid' || teamMode === 'Hybrid') {
    return { score: 0.9, label: 'Hybrid-compatible' };
  }
  return { score: 0.45, label: `${applicantMode} vs team ${teamMode}` };
}

function getComplementarySkills(applicant, team) {
  const existingMemberSkills = new Set(
    (team.members ?? []).flatMap((member) =>
      (member.skills ?? []).map(normalizeText)
    )
  );
  return (applicant.skills ?? []).filter(
    (skill) => !existingMemberSkills.has(normalizeText(skill))
  );
}

/**
 * Generates a concise mentor brief explaining what to teach, what the beginner
 * can own, and what tasks need additional guidance.
 */
function generateMentorBrief(beginner, mentor, team) {
  const teamSkills = team.skills ?? [];
  const beginnerSkillsLower = new Set(
    (beginner.skills ?? []).map(normalizeText)
  );
  const missingTeamSkills = teamSkills.filter(
    (skill) => !beginnerSkillsLower.has(normalizeText(skill))
  );
  const ownedSkills = (beginner.skills ?? []).filter((skill) =>
    teamSkills.some((t) => normalizeText(t) === normalizeText(skill))
  );
  const appliedRole = beginner.appliedRole ?? 'Contributor';

  const whatToTeach =
    missingTeamSkills.length > 0
      ? `Core team workflow for ${missingTeamSkills.slice(0, 2).join(' and ')}, plus repo branching and API contracts used by ${team.name}.`
      : `How the ${appliedRole} module connects with the rest of ${team.name} and how to ship a scoped MVP quickly.`;

  const whatBeginnerCanOwn =
    ownedSkills.length > 0
      ? `Well-scoped ${appliedRole} deliverables using ${ownedSkills.slice(0, 2).join(', ')}, documentation, test cases, and demo polish.`
      : `A clearly bounded starter slice in ${appliedRole}, structured data prep, component styling, or demo storytelling.`;

  const tasksNeedingGuidance = `Architecture decisions, integration debugging, deployment setup, and final edge-case review with ${
    mentor ? mentor.name : 'an experienced teammate'
  }.`;

  return {
    whatToTeach,
    whatBeginnerCanOwn,
    tasksNeedingGuidance,
  };
}

/**
 * Evaluates a single applicant against a team using explainable, fairness-aware criteria.
 * Beginners are NOT automatically penalized below experienced candidates when a team
 * accepts beginners — learning potential and complementary skills carry real weight.
 */
export function evaluateApplicantForTeam(applicant, team) {
  const acceptsBeginners = team.acceptsBeginners !== false;
  const experienceLevel = applicant.experienceLevel ?? 'Intermediate';
  const isBeginner = experienceLevel === 'Beginner';
  const appliedRole = applicant.appliedRole ?? '';
  const appliedRoleLower = normalizeText(appliedRole);

  // Recognize both predefined roles and organizer-defined custom roles
  const roleReqs = Array.isArray(team.roleRequirements) ? team.roleRequirements : [];
  const teamRolesLower = [
    ...new Set([
      ...(team.neededRoles ?? []).map(normalizeText),
      ...roleReqs.map((req) => normalizeText(req.role ?? req.roleName)),
    ]),
  ].filter(Boolean);

  const exactRoleMatch = appliedRoleLower && teamRolesLower.includes(appliedRoleLower);
  const partialCustomRoleMatch =
    !exactRoleMatch &&
    appliedRoleLower &&
    teamRolesLower.some(
      (role) => role.includes(appliedRoleLower) || appliedRoleLower.includes(role)
    );
  const matchedRequirement = roleReqs.find((req) => {
    const reqRole = normalizeText(req.role ?? req.roleName);
    return reqRole && (reqRole === appliedRoleLower || reqRole.includes(appliedRoleLower) || appliedRoleLower.includes(reqRole));
  });
  const roleMatches = exactRoleMatch || partialCustomRoleMatch;

  // Include role-specific required skills for custom roles alongside team skills
  const teamSkills = [
    ...new Set([
      ...(team.skills ?? []),
      ...(matchedRequirement?.requiredSkills ?? []),
    ]),
  ];
  const applicantSkills = applicant.skills ?? [];
  const skillEvidenceList = applicantSkills.map((skill) =>
    classifySkillEvidence(skill, applicant)
  );

  const matchedSkills = skillEvidenceList.filter((entry) =>
    teamSkills.some((t) => normalizeText(t) === normalizeText(entry.skill))
  );
  const complementarySkills = getComplementarySkills(applicant, team);

  const applicantSkillsLower = new Set(applicantSkills.map(normalizeText));
  const missingTeamSkills = teamSkills.filter(
    (skill) => !applicantSkillsLower.has(normalizeText(skill))
  );

  // Optional sponsor tool compatibility (active only when team.sponsorTools is provided)
  const teamSponsorTools = Array.isArray(team.sponsorTools)
    ? team.sponsorTools.filter(Boolean)
    : [];
  const applicantToolsLower = new Set(
    [
      ...applicantSkills,
      ...(Array.isArray(applicant.sponsorTools) ? applicant.sponsorTools : []),
    ].map(normalizeText)
  );
  const matchedSponsorTools = teamSponsorTools.filter((tool) =>
    applicantToolsLower.has(normalizeText(tool))
  );
  const missingSponsorTools = teamSponsorTools.filter(
    (tool) => !applicantToolsLower.has(normalizeText(tool))
  );
  const sponsorBonus =
    teamSponsorTools.length > 0
      ? Math.round((matchedSponsorTools.length / teamSponsorTools.length) * 5)
      : 0;

  const verifiedCount = skillEvidenceList.filter(
    (e) => e.status === EVIDENCE_STATUS.VERIFIED
  ).length;
  const partialCount = skillEvidenceList.filter(
    (e) => e.status === EVIDENCE_STATUS.PARTIALLY_SUPPORTED
  ).length;
  const claimedOnlyCount = skillEvidenceList.filter(
    (e) => e.status === EVIDENCE_STATUS.CLAIMED_ONLY
  ).length;

  // 1. Role Fit (0–25) — supports predefined and organizer-defined custom roles
  const roleScore = exactRoleMatch ? 25 : partialCustomRoleMatch ? 21 : 10;

  // 2. Skill Overlap & Complementary Value (0–28)
  const overlapRatio =
    teamSkills.length > 0 ? matchedSkills.length / teamSkills.length : 0.6;
  const complementaryBonus = Math.min(8, complementarySkills.length * 2.5);
  const skillScore = Math.min(28, Math.round(overlapRatio * 22 + complementaryBonus));

  // 3. Supporting Evidence Weight (0–15) — deliberately modest so public GitHub
  //    volume alone never dominates real skill or beginner fairness.
  const matchedVerified = matchedSkills.filter(
    (e) => e.status === EVIDENCE_STATUS.VERIFIED
  ).length;
  const matchedPartial = matchedSkills.filter(
    (e) => e.status === EVIDENCE_STATUS.PARTIALLY_SUPPORTED
  ).length;
  const rawEvidenceScore =
    matchedVerified * 5 +
    matchedPartial * 3 +
    Math.min(2, (verifiedCount - matchedVerified) * 1.5);
  const evidenceScore = Math.min(15, Math.round(rawEvidenceScore));

  // 4. Experience, Growth & Beginner Fairness (0–18)
  const hasLearningSignal = Boolean(
    applicant.learningNote && applicant.learningNote.trim().length > 0
  );
  let growthAndLevelScore = 13;
  if (isBeginner) {
    if (acceptsBeginners) {
      growthAndLevelScore =
        11 +
        (hasLearningSignal ? 4 : 0) +
        (complementarySkills.length > 0 ? 2 : 0) +
        (partialCount + verifiedCount > 0 ? 1 : 0);
    } else {
      // Lower alignment when a leader explicitly marked the team as not open to beginners,
      // while still never auto-rejecting the candidate.
      growthAndLevelScore = 6 + (hasLearningSignal ? 2 : 0);
    }
  } else if (experienceLevel === 'Intermediate') {
    growthAndLevelScore = 14 + (hasLearningSignal ? 2 : 0);
  } else {
    growthAndLevelScore = 16 + (team.requiresMentorship ? 2 : 0);
  }
  growthAndLevelScore = Math.min(18, growthAndLevelScore);

  // 5. Availability & Commitment (0–14)
  const availWindows = applicant.availabilityWindows ?? [];
  const tzCheck = computeTimezoneProximity(
    applicant.timezone,
    team.preferredTimezone
  );
  const modeCheck = computeModeCompatibility(
    applicant.workMode,
    team.preferredMode
  );
  let commitmentScore = 0;
  commitmentScore += Math.min(5, availWindows.length >= 3 ? 5 : availWindows.length * 1.8);
  commitmentScore += tzCheck.score * 3;
  commitmentScore += modeCheck.score * 3;
  commitmentScore += applicant.readyToCommit ? 3 : 0.8;
  // Do not harshly penalize missing optional availability info
  if (
    availWindows.length === 0 &&
    !applicant.timezone &&
    !applicant.workMode &&
    !applicant.readyToCommit
  ) {
    commitmentScore = 7;
  }
  commitmentScore = Math.min(14, Math.round(commitmentScore));

  const totalScore = Math.min(
    100,
    Math.max(
      0,
      roleScore +
        skillScore +
        evidenceScore +
        growthAndLevelScore +
        commitmentScore +
        sponsorBonus
    )
  );

  // Build explainable reasons
  const reasons = [];
  if (roleMatches) {
    reasons.push(`Directly matches open ${appliedRole} role.`);
  } else if (appliedRole) {
    reasons.push(`Applied for ${appliedRole}; could add cross-functional support.`);
  }

  if (matchedSkills.length > 0) {
    reasons.push(
      `Matches ${matchedSkills.length}/${teamSkills.length} team stack skills (${matchedSkills
        .map((m) => m.skill)
        .slice(0, 3)
        .join(', ')}).`
    );
  }

  if (verifiedCount > 0) {
    reasons.push(
      `${verifiedCount} skill${verifiedCount === 1 ? '' : 's'} supported by public project evidence${
        partialCount > 0 ? ` and ${partialCount} partially supported` : ''
      }.`
    );
  } else if (partialCount > 0) {
    reasons.push(
      `${partialCount} skill${partialCount === 1 ? '' : 's'} partially supported by public work; activity alone is not full proof of mastery.`
    );
  }

  if (complementarySkills.length > 0) {
    reasons.push(
      `Brings complementary skills not yet covered on the roster (${complementarySkills
        .slice(0, 2)
        .join(', ')}).`
    );
  }

  if (isBeginner && acceptsBeginners) {
    reasons.push(
      hasLearningSignal
        ? 'Beginner-friendly fit with clear motivation and room to grow with mentorship.'
        : 'Beginner-friendly fit — evaluated fairly on complementary skills and learning potential.'
    );
  }

  if (applicant.readyToCommit) {
    reasons.push('Confirmed ready to commit for the full hackathon.');
  }

  if (matchedSponsorTools.length > 0) {
    reasons.push(
      `Supports sponsor tool${matchedSponsorTools.length === 1 ? '' : 's'}: ${matchedSponsorTools.join(', ')}.`
    );
  }

  const supportNeeded = isBeginner
    ? acceptsBeginners
      ? `Pair with a mentor for architecture decisions and integration check-ins; scope one well-defined ${appliedRole || 'starter'} deliverable.`
      : `Team currently prefers non-beginners. If accepted, plan structured onboarding and extra review checkpoints.`
    : null;

  const ghEvidence = resolveApplicantGitHubEvidence(applicant);

  return {
    applicant,
    compatibilityScore: totalScore,
    breakdown: {
      roleFit: { score: roleScore, max: 25, label: 'Role Fit' },
      skillFit: { score: skillScore, max: 28, label: 'Skills & Complementarity' },
      evidence: { score: evidenceScore, max: 15, label: 'Supporting Evidence' },
      growthPotential: {
        score: growthAndLevelScore,
        max: 18,
        label: isBeginner ? 'Growth & Fairness' : 'Level & Readiness',
      },
      commitment: { score: commitmentScore, max: 14, label: 'Availability & Commitment' },
    },
    skillEvidenceList,
    evidenceSummary: {
      verifiedCount,
      partialCount,
      claimedOnlyCount,
      totalCommits: ghEvidence?.totalCommits ?? null,
      cacheHit: ghEvidence?.cacheHit ?? null,
      githubUrl: ghEvidence?.profileUrl ?? null,
      githubUsername: ghEvidence?.username ?? applicant.githubUsername ?? null,
    },
    matchedSkills: matchedSkills.map((m) => m.skill),
    missingTeamSkills,
    complementarySkills,
    sponsorCompatibility: {
      requiredTools: teamSponsorTools,
      matchedTools: matchedSponsorTools,
      missingTools: missingSponsorTools,
      bonusApplied: sponsorBonus,
    },
    reasons,
    beginnerFriendly: isBeginner && acceptsBeginners,
    canGrowIntoRole:
      isBeginner &&
      (hasLearningSignal || matchedSkills.length > 0 || complementarySkills.length > 0),
    supportNeeded,
    availabilityNotes: {
      timezoneLabel: tzCheck.label,
      modeLabel: modeCheck.label,
    },
    mentorAssignment: null,
  };
}

/**
 * SINGLE UNIFIED MATCHING, RANKING & MENTORSHIP PAIRING FUNCTION.
 * Screens and ranks applicants for a team (optionally scoped to a role)
 * AND enforces/reports the mentorship constraint inside the same pipeline.
 * Never automatically rejects applicants based on score.
 */
export function rankApplicantsAndPairMentors(applicants = [], team, roleFilter = 'All') {
  const safeTeam = team ?? {
    neededRoles: [],
    skills: [],
    members: [],
    acceptsBeginners: true,
    requiresMentorship: false,
  };

  const scopedApplicants =
    roleFilter && roleFilter !== 'All'
      ? applicants.filter(
          (app) => normalizeText(app.appliedRole) === normalizeText(roleFilter)
        )
      : applicants;

  const evaluated = scopedApplicants.map((applicant) =>
    evaluateApplicantForTeam(applicant, safeTeam)
  );

  // Rank descending by compatibility score, then tie-break by readyToCommit and name
  evaluated.sort((a, b) => {
    if (b.compatibilityScore !== a.compatibilityScore) {
      return b.compatibilityScore - a.compatibilityScore;
    }
    if (Boolean(b.applicant.readyToCommit) !== Boolean(a.applicant.readyToCommit)) {
      return b.applicant.readyToCommit ? 1 : -1;
    }
    return a.applicant.name.localeCompare(b.applicant.name);
  });

  // --- Mentorship Constraint & Pairing (integrated inside this same matching function) ---
  // Use ALL team applicants (not only roleFilter-scoped ones) so filtering to a
  // single role never hides an available mentor who applied for another role.
  const existingExperiencedMembers = (safeTeam.members ?? []).filter(
    (member) => (LEVEL_RANK[member.experienceLevel] ?? 0) >= 2
  );

  const acceptedExperiencedApplicants = applicants
    .filter(
      (app) =>
        app.status === 'accepted' &&
        (LEVEL_RANK[app.experienceLevel] ?? 0) >= 2
    )
    .map((app) => ({
      id: app.id,
      name: app.name,
      role: app.appliedRole,
      experienceLevel: app.experienceLevel,
      skills: app.skills,
      source: 'accepted-applicant',
    }));

  const candidateMentors = applicants
    .filter(
      (app) =>
        app.status === 'pending' &&
        (LEVEL_RANK[app.experienceLevel] ?? 0) === 3
    )
    .map((app) => ({
      id: app.id,
      name: app.name,
      role: app.appliedRole,
      experienceLevel: app.experienceLevel,
      skills: app.skills,
      source: 'candidate-pool',
    }));

  // Prefer Advanced members as mentors, falling back to Intermediate if none exist
  const confirmedMentorPool = [
    ...existingExperiencedMembers.map((m) => ({ ...m, source: 'current-member' })),
    ...acceptedExperiencedApplicants,
  ].sort(
    (a, b) =>
      (LEVEL_RANK[b.experienceLevel] ?? 0) - (LEVEL_RANK[a.experienceLevel] ?? 0)
  );

  const hasConfirmedMentor = confirmedMentorPool.length > 0;
  const activeMentorPool = hasConfirmedMentor
    ? confirmedMentorPool
    : candidateMentors;

  const beginnerEntries = evaluated.filter(
    (item) => item.applicant.experienceLevel === 'Beginner'
  );

  const pairings = [];
  beginnerEntries.forEach((entry, index) => {
    const mentor =
      activeMentorPool.length > 0
        ? activeMentorPool[index % activeMentorPool.length]
        : null;
    const brief = generateMentorBrief(entry.applicant, mentor, safeTeam);

    const pairing = {
      beginnerId: entry.applicant.id,
      beginnerName: entry.applicant.name,
      beginnerRole: entry.applicant.appliedRole,
      beginnerStatus: entry.applicant.status,
      mentorId: mentor?.id ?? null,
      mentorName: mentor?.name ?? null,
      mentorRole: mentor?.role ?? null,
      mentorExperienceLevel: mentor?.experienceLevel ?? null,
      mentorSource: mentor?.source ?? 'none',
      brief,
    };

    entry.mentorAssignment = pairing;
    pairings.push(pairing);
  });

  const mentorshipRequired = Boolean(safeTeam.requiresMentorship);
  const mentorshipStatus = {
    required: mentorshipRequired,
    hasConfirmedMentor,
    hasCandidateMentor: candidateMentors.length > 0,
    mentorPool: activeMentorPool,
    beginnerCount: beginnerEntries.length,
    constraintSatisfied: !mentorshipRequired || hasConfirmedMentor,
    summaryMessage: !mentorshipRequired
      ? beginnerEntries.length > 0
        ? 'Mentorship is optional for this team. Suggested pairings are shown for beginner applicants.'
        : 'No mentorship pairing needed for the current applicant pool.'
      : hasConfirmedMentor
        ? `Constraint met: ${confirmedMentorPool[0].name} (${confirmedMentorPool[0].experienceLevel}) is available to mentor on this team.`
        : candidateMentors.length > 0
          ? `Action needed: Accept at least one experienced candidate (e.g., ${candidateMentors[0].name}) so every matched beginner has a mentor.`
          : 'Constraint alert: No experienced mentor is currently on the team or in the filtered applicant pool.',
    pairings,
  };

  const ranked = evaluated.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));

  // Team-level missing skills after combining current roster + accepted applicants
  const coveredTeamSkillsSet = new Set(
    [
      ...(safeTeam.members ?? []),
      ...applicants.filter((app) => app.status === 'accepted'),
    ].flatMap((person) => (person.skills ?? []).map(normalizeText))
  );
  const teamMissingSkills = (safeTeam.skills ?? []).filter(
    (skill) => !coveredTeamSkillsSet.has(normalizeText(skill))
  );

  return {
    rankedApplicants: ranked,
    mentorship: mentorshipStatus,
    skillCoverage: {
      coveredSkills: (safeTeam.skills ?? []).filter((skill) =>
        coveredTeamSkillsSet.has(normalizeText(skill))
      ),
      missingSkills: teamMissingSkills,
    },
  };
}

/**
 * Deterministic 4-person balanced team formation helper.
 * Builds a recommended squad optimizing role balance, complementary skills,
 * missing-skill coverage, sponsor tool compatibility, and optional mentorship.
 */
export function formOptimalFourPersonTeam(candidates = [], config = {}) {
  const targetSize = Math.min(4, Math.max(2, Number(config.teamSize ?? 4)));
  const requiredRoles = Array.isArray(config.requiredRoles)
    ? config.requiredRoles
    : ['Frontend', 'Backend', 'UI/UX', 'ML/AI'];
  const requiredSkills = Array.isArray(config.skills) ? config.skills : [];
  const sponsorTools = Array.isArray(config.sponsorTools)
    ? config.sponsorTools
    : [];
  const requiresMentorship = Boolean(config.requiresMentorship);
  const acceptsBeginners = config.acceptsBeginners !== false;

  const available = candidates.filter((c) => c && c.status !== 'rejected');
  if (available.length === 0) {
    return {
      members: [],
      teamScore: 0,
      roleCoverage: { coveredRoles: [], missingRoles: requiredRoles, isBalanced: false },
      skillCoverage: { coveredSkills: [], missingSkills: requiredSkills },
      sponsorCompatibility: { matchedTools: [], missingTools: sponsorTools },
      mentorship: {
        required: requiresMentorship,
        constraintSatisfied: !requiresMentorship,
        pairings: [],
      },
      explanations: ['No eligible candidates available to form a team.'],
    };
  }

  const selected = [];
  const remaining = [...available];

  const pickBestNext = () => {
    const coveredRoles = new Set(
      selected.map((m) => normalizeText(m.appliedRole ?? m.role))
    );
    const coveredSkills = new Set(
      selected.flatMap((m) => (m.skills ?? []).map(normalizeText))
    );
    const coveredTools = new Set(
      selected.flatMap((m) =>
        [...(m.skills ?? []), ...(m.sponsorTools ?? [])].map(normalizeText)
      )
    );
    const hasMentorAlready = selected.some(
      (m) => (LEVEL_RANK[m.experienceLevel] ?? 0) >= 2
    );
    const hasBeginner = selected.some((m) => m.experienceLevel === 'Beginner');

    let bestIdx = 0;
    let bestMarginal = -Infinity;

    for (let i = 0; i < remaining.length; i += 1) {
      const candidate = remaining[i];
      const baseEval = evaluateApplicantForTeam(candidate, {
        neededRoles: requiredRoles,
        skills: requiredSkills,
        sponsorTools,
        acceptsBeginners,
        requiresMentorship,
        preferredMode: config.preferredMode ?? 'Hybrid',
        preferredTimezone: config.preferredTimezone ?? '',
        members: selected,
      });

      const candRole = normalizeText(candidate.appliedRole ?? candidate.role);
      const fillsNewRole = candRole && !coveredRoles.has(candRole);
      const newRequiredSkills = requiredSkills.filter(
        (s) =>
          !coveredSkills.has(normalizeText(s)) &&
          (candidate.skills ?? []).some(
            (cs) => normalizeText(cs) === normalizeText(s)
          )
      );
      const newTools = sponsorTools.filter(
        (t) =>
          !coveredTools.has(normalizeText(t)) &&
          [...(candidate.skills ?? []), ...(candidate.sponsorTools ?? [])].some(
            (ct) => normalizeText(ct) === normalizeText(t)
          )
      );
      const needsMentorSlot =
        requiresMentorship &&
        !hasMentorAlready &&
        (hasBeginner || selected.length === targetSize - 1);
      const isExperienced = (LEVEL_RANK[candidate.experienceLevel] ?? 0) >= 2;

      let marginal = baseEval.compatibilityScore;
      if (fillsNewRole) marginal += 18;
      marginal += newRequiredSkills.length * 7;
      marginal += newTools.length * 6;
      if (needsMentorSlot && isExperienced) marginal += 24;

      if (marginal > bestMarginal) {
        bestMarginal = marginal;
        bestIdx = i;
      }
    }

    const [picked] = remaining.splice(bestIdx, 1);
    selected.push(picked);
  };

  while (selected.length < targetSize && remaining.length > 0) {
    pickBestNext();
  }

  const coveredRolesList = [
    ...new Set(selected.map((m) => m.appliedRole ?? m.role).filter(Boolean)),
  ];
  const missingRoles = requiredRoles.filter(
    (role) =>
      !coveredRolesList.some((c) => normalizeText(c) === normalizeText(role))
  );
  const coveredSkillsSet = new Set(
    selected.flatMap((m) => (m.skills ?? []).map(normalizeText))
  );
  const coveredSkills = requiredSkills.filter((s) =>
    coveredSkillsSet.has(normalizeText(s))
  );
  const missingSkills = requiredSkills.filter(
    (s) => !coveredSkillsSet.has(normalizeText(s))
  );
  const coveredToolsSet = new Set(
    selected.flatMap((m) =>
      [...(m.skills ?? []), ...(m.sponsorTools ?? [])].map(normalizeText)
    )
  );
  const matchedTools = sponsorTools.filter((t) =>
    coveredToolsSet.has(normalizeText(t))
  );
  const missingTools = sponsorTools.filter(
    (t) => !coveredToolsSet.has(normalizeText(t))
  );

  const mentors = selected.filter(
    (m) => (LEVEL_RANK[m.experienceLevel] ?? 0) >= 2
  );
  const beginners = selected.filter((m) => m.experienceLevel === 'Beginner');
  const pairings = beginners.map((beginner, index) => {
    const mentor = mentors.length > 0 ? mentors[index % mentors.length] : null;
    return {
      beginnerId: beginner.id,
      beginnerName: beginner.name,
      mentorId: mentor?.id ?? null,
      mentorName: mentor?.name ?? null,
      brief: generateMentorBrief(beginner, mentor, {
        name: config.name ?? 'Recommended Squad',
        skills: requiredSkills,
      }),
    };
  });

  const mentorshipSatisfied =
    !requiresMentorship || mentors.length > 0;
  const roleRatio =
    requiredRoles.length > 0
      ? (requiredRoles.length - missingRoles.length) / requiredRoles.length
      : coveredRolesList.length / targetSize;
  const skillRatio =
    requiredSkills.length > 0 ? coveredSkills.length / requiredSkills.length : 1;
  const toolRatio =
    sponsorTools.length > 0 ? matchedTools.length / sponsorTools.length : 1;

  const teamScore = Math.min(
    100,
    Math.round(
      roleRatio * 40 +
        skillRatio * 35 +
        toolRatio * 10 +
        (mentorshipSatisfied ? 15 : 0)
    )
  );

  const explanations = [
    `Covered ${coveredRolesList.length} distinct role${coveredRolesList.length === 1 ? '' : 's'} (${coveredRolesList.join(', ')}).`,
    requiredSkills.length > 0
      ? `Covers ${coveredSkills.length}/${requiredSkills.length} target skills${missingSkills.length ? `; missing ${missingSkills.join(', ')}` : ''}.`
      : 'No required skill list specified; prioritized role balance.',
    sponsorTools.length > 0
      ? `Matches ${matchedTools.length}/${sponsorTools.length} sponsor tools${matchedTools.length ? ` (${matchedTools.join(', ')})` : ''}.`
      : 'No sponsor tools specified.',
    mentorshipSatisfied
      ? mentors.length > 0
        ? `Mentorship ready: ${mentors[0].name} (${mentors[0].experienceLevel}) can guide beginners.`
        : 'No mentor constraint violated.'
      : 'Mentorship alert: Add at least one Intermediate/Advanced teammate to satisfy mentorship requirement.',
  ];

  return {
    members: selected,
    teamScore,
    roleCoverage: {
      coveredRoles: coveredRolesList,
      missingRoles,
      isBalanced: missingRoles.length === 0 && coveredRolesList.length >= Math.min(3, targetSize),
    },
    skillCoverage: {
      coveredSkills,
      missingSkills,
    },
    sponsorCompatibility: {
      matchedTools,
      missingTools,
    },
    mentorship: {
      required: requiresMentorship,
      constraintSatisfied: mentorshipSatisfied,
      pairings,
    },
    explanations,
  };
}
