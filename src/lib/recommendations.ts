import { TasteProfile, Track } from '@/types';
import { extractPrimarySinger, normalizeTrackTitle } from '@/lib/utils';

export const TASTE_PROFILE_KEY = 'calm_music_taste_profile_v1';
const MAX_RECENT_IDS = 40;
const MAX_RECENT_TRACKS = 20;

const VIBE_KEYWORDS = [
  'lofi',
  'lo-fi',
  'chill',
  'piano',
  'rain',
  'ambient',
  'acoustic',
  'instrumental',
  'slowed',
  'reverb',
  'unplugged',
  'focus',
  'study',
  'sleep',
  'meditation',
  'calm',
  'soft',
  'night',
  'synth',
  'synthwave',
  'flute',
  'guitar',
  'jazz',
  'hindi',
  'ghazal',
  'sufi',
  'nature',
  'ocean',
  'forest',
  'alpha',
  'relax',
];

export type TimeOfDayVibe = 'morning' | 'afternoon' | 'evening' | 'night';

export function getTimeOfDayVibe(hour: number = new Date().getHours()): {
  period: TimeOfDayVibe;
  greeting: string;
  defaultQuery: string;
  moodLabel: string;
  keywords: string[];
} {
  if (hour >= 5 && hour < 12) {
    return {
      period: 'morning',
      greeting: 'Good morning',
      defaultQuery: 'soft acoustic morning chill',
      moodLabel: 'Soft Morning Calm',
      keywords: ['acoustic', 'piano', 'morning', 'calm', 'flute', 'guitar'],
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      period: 'afternoon',
      greeting: 'Good afternoon',
      defaultQuery: 'lofi hip hop chill beats',
      moodLabel: 'Deep Focus Flow',
      keywords: ['lofi', 'lo-fi', 'focus', 'study', 'instrumental', 'ambient'],
    };
  }
  if (hour >= 17 && hour < 22) {
    return {
      period: 'evening',
      greeting: 'Good evening',
      defaultQuery: 'hindi unplugged chill acoustic',
      moodLabel: 'Evening Unwind',
      keywords: ['unplugged', 'chill', 'soft', 'hindi', 'acoustic', 'jazz'],
    };
  }
  return {
    period: 'night',
    greeting: 'Good night',
    defaultQuery: 'lofi midnight chill unplugged',
    moodLabel: 'Midnight Sanctuary',
    keywords: ['night', 'rain', 'sleep', 'piano', 'slowed', 'reverb', 'ambient'],
  };
}

export function createEmptyTasteProfile(): TasteProfile {
  return {
    artistScores: {},
    keywordScores: {},
    recentTrackIds: [],
    recentNormTitles: [],
    recentTracks: [],
    skippedTrackCounts: {},
    likedTrackIds: [],
    totalPlays: 0,
  };
}

export function loadTasteProfile(): TasteProfile {
  if (typeof window === 'undefined') return createEmptyTasteProfile();
  try {
    const raw = localStorage.getItem(TASTE_PROFILE_KEY);
    if (!raw) return createEmptyTasteProfile();
    const parsed = JSON.parse(raw);
    return {
      ...createEmptyTasteProfile(),
      ...parsed,
      artistScores: parsed.artistScores || {},
      keywordScores: parsed.keywordScores || {},
      recentTrackIds: Array.isArray(parsed.recentTrackIds) ? parsed.recentTrackIds : [],
      recentNormTitles: Array.isArray(parsed.recentNormTitles) ? parsed.recentNormTitles : [],
      recentTracks: Array.isArray(parsed.recentTracks) ? parsed.recentTracks : [],
      skippedTrackCounts: parsed.skippedTrackCounts || {},
      likedTrackIds: Array.isArray(parsed.likedTrackIds) ? parsed.likedTrackIds : [],
      totalPlays: typeof parsed.totalPlays === 'number' ? parsed.totalPlays : 0,
    };
  } catch {
    return createEmptyTasteProfile();
  }
}

export function saveTasteProfile(profile: TasteProfile): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TASTE_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function extractKeywords(track: Track): string[] {
  const haystack = `${track.title} ${track.albumName || ''} ${track.artistName}`.toLowerCase();
  const found = new Set<string>();
  for (const kw of VIBE_KEYWORDS) {
    if (haystack.includes(kw)) {
      found.add(kw === 'lo-fi' ? 'lofi' : kw);
    }
  }
  return Array.from(found);
}

function clampScore(value: number, min = -15, max = 30): number {
  return Math.max(min, Math.min(max, value));
}

function getArtistKey(track: Track): string {
  return extractPrimarySinger(track.artistName).toLowerCase().trim();
}

/**
 * Pure updater for when a user plays, finishes, likes, or adds a track to a playlist.
 */
export function recordPlayEvent(
  profile: TasteProfile,
  track: Track,
  options?: { weight?: number; liked?: boolean; completed?: boolean; addedToPlaylist?: boolean }
): TasteProfile {
  const artistKey = getArtistKey(track);
  const delta =
    (options?.weight ?? 1) +
    (options?.completed ? 2 : 0) +
    (options?.liked ? 4 : 0) +
    (options?.addedToPlaylist ? 3 : 0);

  const artistScores = { ...profile.artistScores };
  if (artistKey) {
    artistScores[artistKey] = clampScore((artistScores[artistKey] || 0) + delta);
  }

  const keywordScores = { ...profile.keywordScores };
  for (const kw of extractKeywords(track)) {
    keywordScores[kw] = clampScore((keywordScores[kw] || 0) + Math.max(0.5, delta * 0.5));
  }

  const normTitle = normalizeTrackTitle(track.title);
  const recentTrackIds = [
    track.id,
    ...profile.recentTrackIds.filter((id) => id !== track.id),
  ].slice(0, MAX_RECENT_IDS);

  const recentNormTitles = normTitle
    ? [normTitle, ...profile.recentNormTitles.filter((t) => t !== normTitle)].slice(
        0,
        MAX_RECENT_IDS
      )
    : profile.recentNormTitles;

  const recentTracks = [
    track,
    ...profile.recentTracks.filter((t) => t.id !== track.id),
  ].slice(0, MAX_RECENT_TRACKS);

  const likedTrackIds = options?.liked
    ? Array.from(new Set([track.id, ...profile.likedTrackIds]))
    : profile.likedTrackIds;

  return {
    ...profile,
    artistScores,
    keywordScores,
    recentTrackIds,
    recentNormTitles,
    recentTracks,
    likedTrackIds,
    totalPlays: profile.totalPlays + 1,
  };
}

/**
 * Pure updater for when a user skips a track early (<25% played).
 */
export function recordSkipEvent(
  profile: TasteProfile,
  track: Track,
  completionRatio: number
): TasteProfile {
  // Skipping near the end (>= 60%) counts as basically finishing, not a dislike
  if (completionRatio >= 0.6) {
    return recordPlayEvent(profile, track, { weight: 0.5, completed: true });
  }
  if (completionRatio >= 0.25) {
    return profile;
  }

  const artistKey = getArtistKey(track);
  const artistScores = { ...profile.artistScores };
  if (artistKey) {
    artistScores[artistKey] = clampScore((artistScores[artistKey] || 0) - 1.5);
  }

  const skippedTrackCounts = {
    ...profile.skippedTrackCounts,
    [track.id]: (profile.skippedTrackCounts[track.id] || 0) + 1,
  };

  return {
    ...profile,
    artistScores,
    skippedTrackCounts,
  };
}

export function getTopArtists(profile: TasteProfile, limit = 3): string[] {
  return Object.entries(profile.artistScores)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([artist]) => artist);
}

export function getTopKeywords(profile: TasteProfile, limit = 3): string[] {
  return Object.entries(profile.keywordScores)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([kw]) => kw);
}

export interface ScoreOptions {
  seedTrack?: Track | null;
  recentArtists?: string[];
  excludeIds?: Set<string>;
  excludeNormTitles?: Set<string>;
  offlineIds?: Set<string>;
  isOffline?: boolean;
  hour?: number;
}

// Penalize generic SEO-spam tracks ("Dog Music", "Baby Sleep", "Spa Meditation", etc.)
const SPAM_PATTERNS =
  /\b(dog music|cat music|puppy|pet sleep|baby sleep|para niños|niños|lullaby|white noise|brown noise|pink noise|fan noise|vacuum|hair dryer|spa meditation|massage music|chakra|healing frequency|432\s?hz|528\s?hz|binaural)\b/i;

export function scoreTrack(
  track: Track,
  profile: TasteProfile,
  options: ScoreOptions = {}
): { score: number; reason: string } {
  const artistKey = getArtistKey(track);
  const seedArtist = options.seedTrack ? getArtistKey(options.seedTrack) : '';
  const keywords = extractKeywords(track);
  const timeVibe = getTimeOfDayVibe(options.hour);

  let score = 0;
  const reasons: Array<{ weight: number; label: string }> = [];

  if (SPAM_PATTERNS.test(`${track.title} ${track.artistName} ${track.albumName || ''}`)) {
    score -= 45;
  }

  // 1. Seed artist match (when building autoplay radio from current song)
  if (seedArtist && artistKey && artistKey === seedArtist) {
    score += 28;
    const displayArtist = extractPrimarySinger(options.seedTrack!.artistName);
    reasons.push({ weight: 28, label: `More from ${displayArtist}` });
  }

  // 2. Learned artist affinity
  const artistAffinity = artistKey ? profile.artistScores[artistKey] || 0 : 0;
  if (artistAffinity > 0) {
    const bonus = Math.min(28, artistAffinity * 3.5);
    score += bonus;
    const displayArtist = extractPrimarySinger(track.artistName);
    reasons.push({ weight: bonus, label: `Matches your taste • ${displayArtist}` });
  } else if (artistAffinity < 0) {
    score += Math.max(-22, artistAffinity * 2.5);
  }

  // 3. Learned keyword / vibe affinity
  let kwScore = 0;
  let matchedKw = '';
  for (const kw of keywords) {
    const s = profile.keywordScores[kw] || 0;
    if (s > 0) {
      kwScore += Math.min(6, s * 1.5);
      if (!matchedKw) matchedKw = kw;
    }
  }
  if (kwScore > 0) {
    const capped = Math.min(18, kwScore);
    score += capped;
    reasons.push({ weight: capped, label: `Matches your ${matchedKw} vibe` });
  }

  // 4. Time-of-day calm vibe gentle nudge
  const timeMatch = keywords.find((kw) => timeVibe.keywords.includes(kw));
  if (timeMatch) {
    score += 5;
    reasons.push({ weight: 5, label: timeVibe.moodLabel });
  }

  // 5. Direct-audio & native radio reliability bonus
  if (track.source === 'saavn') {
    score += 12;
  } else if (track.source === 'youtube') {
    score += 4;
  }

  if (track.reason === 'Similar song radio') {
    score += 22;
    reasons.push({ weight: 22, label: 'Similar song radio' });
  } else if (track.reason === 'YouTube Mix radio') {
    score += 18;
    reasons.push({ weight: 18, label: 'YouTube Mix radio' });
  }

  // Popularity boost so well-known songs beat obscure uploads
  if (track.playCount && track.playCount > 0) {
    score += Math.min(24, Math.log10(track.playCount + 1) * 3);
  }

  // 6. Offline readiness bonus
  const isCached = options.offlineIds?.has(track.id) ?? false;
  if (options.isOffline) {
    if (isCached) {
      score += 100;
      reasons.push({ weight: 100, label: 'Available offline' });
    } else {
      score -= 100;
    }
  } else if (isCached) {
    score += 4;
  }

  // 7. Skip penalty (strong negative signal)
  const skipCount = profile.skippedTrackCounts[track.id] || 0;
  if (skipCount > 0) {
    score -= skipCount * 22;
  }

  // 8. Recency penalty so autoplay feels fresh
  const recencyIdx = profile.recentTrackIds.indexOf(track.id);
  if (recencyIdx !== -1 && recencyIdx < 12) {
    score -= 24 - recencyIdx * 1.5;
  }

  // 9. Diversity penalty if artist played immediately before
  if (options.recentArtists && options.recentArtists.length > 0 && artistKey) {
    const lastArtist = options.recentArtists[0];
    if (artistKey === lastArtist) {
      score -= 10;
    }
    const recentCount = options.recentArtists.slice(0, 3).filter((a) => a === artistKey).length;
    if (recentCount >= 2) {
      score -= 18;
    }
  }

  reasons.sort((a, b) => b.weight - a.weight);
  return {
    score,
    reason: reasons[0]?.label || track.reason || timeVibe.moodLabel,
  };
}

/**
 * Deduplicates, scores, and applies artist diversity interleaving to return smart recommendations.
 */
export function rankRecommendations(
  candidates: Track[],
  profile: TasteProfile,
  options: ScoreOptions & { limit?: number } = {}
): Track[] {
  const limit = options.limit ?? 15;
  const excludeIds = new Set(options.excludeIds || []);
  const excludeNorms = new Set(options.excludeNormTitles || []);

  if (options.seedTrack) {
    excludeIds.add(options.seedTrack.id);
    const seedNorm = normalizeTrackTitle(options.seedTrack.title);
    if (seedNorm) excludeNorms.add(seedNorm);
  }

  // First pass: deduplicate and filter excluded/offline-unavailable tracks
  const seenIds = new Set<string>();
  const seenNorms = new Set<string>();
  const seenCovers = new Set<string>();
  const scored: Array<{ track: Track; score: number; artistKey: string }> = [];

  for (const track of candidates) {
    if (!track || !track.id || !track.title) continue;
    if (excludeIds.has(track.id) || seenIds.has(track.id)) continue;

    if (options.isOffline && options.offlineIds && !options.offlineIds.has(track.id)) {
      continue;
    }

    const norm = normalizeTrackTitle(track.title);
    if (norm && (excludeNorms.has(norm) || seenNorms.has(norm))) continue;

    // Avoid flooding "Made for you" with 3 tracks from the exact same compilation album art
    const coverKey = track.coverUrl && !track.coverUrl.includes('unsplash.com') ? track.coverUrl : '';
    if (coverKey && seenCovers.has(coverKey)) continue;

    seenIds.add(track.id);
    if (norm) seenNorms.add(norm);
    if (coverKey) seenCovers.add(coverKey);

    const { score, reason } = scoreTrack(track, profile, options);
    scored.push({
      track: { ...track, reason },
      score,
      artistKey: getArtistKey(track),
    });
  }

  // Second pass: greedy selection with artist spacing — never promote skipped/poor tracks just for diversity
  const remaining = scored.sort((a, b) => b.score - a.score);
  const picked: Track[] = [];
  const lastArtists: string[] = [];

  while (picked.length < limit && remaining.length > 0) {
    const topScore = remaining[0].score;
    // Only prefer a different artist when the candidate isn't heavily skipped and is reasonably close in score
    let bestIdx = remaining.findIndex(
      (item) =>
        (!item.artistKey || !lastArtists.slice(-2).includes(item.artistKey)) &&
        (profile.skippedTrackCounts[item.track.id] || 0) === 0 &&
        topScore - item.score <= 25
    );
    if (bestIdx === -1) bestIdx = 0;

    const [chosen] = remaining.splice(bestIdx, 1);
    picked.push(chosen.track);
    lastArtists.push(chosen.artistKey);
  }

  return picked;
}

/**
 * Generates up to 3 diverse search queries for the recommendation API based on seed + taste profile.
 */
export function buildRecommendationQueries(
  seedTrack: Track | null,
  profile: TasteProfile,
  hour: number = new Date().getHours()
): string[] {
  const queries: string[] = [];
  const addUnique = (q: string | undefined) => {
    const clean = q?.trim();
    if (!clean) return;
    if (!queries.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
      queries.push(clean);
    }
  };

  if (seedTrack) {
    const singer = extractPrimarySinger(seedTrack.artistName);
    if (singer && singer.length > 2) addUnique(singer);
    const seedKws = extractKeywords(seedTrack);
    if (seedKws.length > 0) addUnique(`${seedKws.slice(0, 2).join(' ')} chill`);
  }

  for (const artist of getTopArtists(profile, 2)) {
    addUnique(artist);
    if (queries.length >= 3) break;
  }

  const topKws = getTopKeywords(profile, 2);
  if (queries.length < 3 && topKws.length > 0) {
    addUnique(`${topKws.join(' ')} calm`);
  }

  if (queries.length < 3) {
    addUnique(getTimeOfDayVibe(hour).defaultQuery);
  }

  return queries.slice(0, 3);
}
