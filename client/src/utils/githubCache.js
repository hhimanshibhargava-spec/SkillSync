const CACHE_PREFIX = 'skillsync_gh_evidence_v1:';
const DEFAULT_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

const memoryCache = new Map();

function normalizeUsername(username) {
  return String(username ?? '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
}

function readFromStorage(key) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeToStorage(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function isFresh(entry, ttlMs = DEFAULT_TTL_MS) {
  if (!entry || !entry.fetchedAt) return false;
  const age = Date.now() - new Date(entry.fetchedAt).getTime();
  return Number.isFinite(age) && age >= 0 && age < ttlMs;
}

/**
 * Returns cached GitHub evidence for a username if still fresh.
 * Checks in-memory cache first, then localStorage.
 */
export function getCachedGitHubEvidence(username, ttlMs = DEFAULT_TTL_MS) {
  const normalized = normalizeUsername(username);
  if (!normalized) return null;

  const memEntry = memoryCache.get(normalized);
  if (isFresh(memEntry, ttlMs)) {
    return { ...memEntry, cacheHit: 'memory' };
  }

  const storedEntry = readFromStorage(`${CACHE_PREFIX}${normalized}`);
  if (isFresh(storedEntry, ttlMs)) {
    memoryCache.set(normalized, storedEntry);
    return { ...storedEntry, cacheHit: 'storage' };
  }

  return null;
}

/**
 * Persists already-available GitHub evidence so it is reused without re-fetching.
 */
export function setCachedGitHubEvidence(username, evidence) {
  const normalized = normalizeUsername(username);
  if (!normalized || !evidence) return null;

  const entry = {
    username: evidence.username ?? normalized,
    profileUrl: evidence.profileUrl ?? `https://github.com/${normalized}`,
    repos: Array.isArray(evidence.repos) ? evidence.repos : [],
    languages: Array.isArray(evidence.languages) ? evidence.languages : [],
    totalCommits:
      typeof evidence.totalCommits === 'number' ? evidence.totalCommits : null,
    fetchedAt: evidence.fetchedAt ?? new Date().toISOString(),
  };

  memoryCache.set(normalized, entry);
  writeToStorage(`${CACHE_PREFIX}${normalized}`, entry);
  return entry;
}

/**
 * Pre-populates the cache from applicant records that already include stored
 * GitHub data, preventing unnecessary repeat fetches.
 */
export function hydrateGitHubCacheFromApplicants(applicants = []) {
  for (const applicant of applicants) {
    const gh = applicant?.githubEvidence;
    if (gh?.username && !getCachedGitHubEvidence(gh.username)) {
      setCachedGitHubEvidence(gh.username, gh);
    }
  }
}

export function resolveApplicantGitHubEvidence(applicant) {
  const stored = applicant?.githubEvidence;
  const username = stored?.username ?? applicant?.githubUsername ?? '';
  if (!username) return null;

  const cached = getCachedGitHubEvidence(username);
  if (cached) {
    return cached;
  }

  if (stored) {
    if (isFresh(stored)) {
      return {
        ...setCachedGitHubEvidence(username, stored),
        cacheHit: 'seeded',
      };
    }

    // Reuse older stored evidence (stale-while-revalidate) rather than
    // silently dropping previously verified repos to "Claimed only".
    return {
      username: stored.username ?? normalizeUsername(username),
      profileUrl:
        stored.profileUrl ??
        `https://github.com/${normalizeUsername(username)}`,
      repos: Array.isArray(stored.repos) ? stored.repos : [],
      languages: Array.isArray(stored.languages) ? stored.languages : [],
      totalCommits:
        typeof stored.totalCommits === 'number' ? stored.totalCommits : null,
      fetchedAt: stored.fetchedAt ?? null,
      isStale: true,
      cacheHit: 'stored-stale',
    };
  }

  return null;
}
