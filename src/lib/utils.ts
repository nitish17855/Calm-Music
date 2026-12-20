import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

/**
 * Normalizes a track title by removing parentheses, bracketed tags (Remix, Lofi, Slowed, etc.),
 * subtitles, punctuation, and converting to lowercase alphanumeric string.
 * Used for instant duplicate detection in autoplay.
 */
export function normalizeTrackTitle(title: string): string {
  if (!title) return '';
  return title
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, '') // Remove (Lofi Mix), [Official Audio], etc.
    .replace(/[-–—].*$/, '') // Remove "- From Movie", "- Lofi Version"
    .replace(/[^a-z0-9]/g, '') // Keep alphanumeric only
    .trim();
}

/**
 * Extracts the primary singer from an artist string.
 * e.g. "Pritam, Arijit Singh - Agent Vinod" -> "Arijit Singh"
 * e.g. "Adil, Arpit Bala - Keychain Laalu" -> "Adil"
 */
export function extractPrimarySinger(rawArtist: string): string {
  if (!rawArtist) return '';
  const beforeDash = rawArtist.split(' - ')[0] || rawArtist;
  const parts = beforeDash
    .split(/[,&/]| ft\.? | feat\.? | with /i)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);

  // Filter out composer / generic tags if possible
  const preferred = parts.filter(
    (name) =>
      !/^(various artists|solo artist|official|original|soundtrack|unknown|composer)$/i.test(
        name
      )
  );

  return preferred[0] || parts[0] || beforeDash.trim();
}

/**
 * Parses JioSaavn numeric play_count ("100737723") or YouTube viewCountText
 * ("163,347,056 views", "4.2M views", "850K views") into a numeric count.
 */
export function parsePlayCount(raw?: string | number | null): number {
  if (typeof raw === 'number' && !isNaN(raw) && raw > 0) return Math.round(raw);
  if (!raw || typeof raw !== 'string') return 0;

  const cleaned = raw.toLowerCase().replace(/views?|plays?|,/g, '').trim();
  const suffixMatch = cleaned.match(/^([\d.]+)\s*([kmb])?$/i);
  if (!suffixMatch) {
    const digits = cleaned.replace(/[^\d]/g, '');
    return digits ? parseInt(digits, 10) || 0 : 0;
  }

  const num = parseFloat(suffixMatch[1]);
  if (isNaN(num)) return 0;

  const mult =
    suffixMatch[2] === 'b'
      ? 1_000_000_000
      : suffixMatch[2] === 'm'
      ? 1_000_000
      : suffixMatch[2] === 'k'
      ? 1_000
      : 1;

  return Math.round(num * mult);
}

const OBSCURE_VERSION_WORDS = [
  'karaoke',
  'ringtone',
  'whatsapp status',
  'status video',
  '8d audio',
  'bass boosted',
  'sped up',
  'chipmunk',
  'nightcore',
  'cover version',
  'piano cover',
  'guitar cover',
  'flute cover',
  'tribute',
  'instrumental version',
];

/**
 * Ranks search results combining:
 *  - Query relevance (exact / prefix / token match)
 *  - Log-scale popularity (playCount / YouTube views) so famous songs sit on top
 *  - Penalty for karaoke / ringtone / cover / status uploads unless explicitly queried
 *  - Small tie-breaker for direct 320kbps offline-cacheable Saavn streams
 */
export function rankSearchResults<
  T extends { title: string; artistName: string; source: string; playCount?: number }
>(tracks: T[], query: string): T[] {
  const qRaw = (query || '').toLowerCase().trim();
  const qNorm = normalizeTrackTitle(qRaw);
  const qTokens = qRaw.split(/\s+/).filter((t) => t.length > 1);

  return [...tracks].sort((a, b) => {
    const scoreOf = (track: T): number => {
      const titleLower = (track.title || '').toLowerCase();
      const artistLower = (track.artistName || '').toLowerCase();
      const combined = `${titleLower} ${artistLower}`;
      const titleNorm = normalizeTrackTitle(track.title);

      let score = 0;

      // 1. Relevance
      if (qNorm && titleNorm === qNorm) {
        score += 65;
      } else if (qNorm && titleNorm.startsWith(qNorm)) {
        score += 40;
      } else if (qRaw && titleLower.includes(qRaw)) {
        score += 32;
      }

      if (qTokens.length > 0) {
        let matched = 0;
        for (const tok of qTokens) {
          if (combined.includes(tok)) matched++;
        }
        score += matched * 8;
        if (matched === qTokens.length) score += 18;
      }

      // 2. Log-scale popularity boost (famous 100M+ hits get ~64 pts vs ~16 pts for 100 plays)
      const plays = track.playCount || 0;
      if (plays > 0) {
        score += Math.min(72, Math.log10(plays + 1) * 8);
      }

      // 3. Penalize low-value versions unless user explicitly searched for them
      for (const word of OBSCURE_VERSION_WORDS) {
        if (titleLower.includes(word) && !qRaw.includes(word)) {
          score -= 30;
          break;
        }
      }

      // 4. Slight bonus for direct 320kbps offline-cacheable Saavn originals
      if (track.source === 'saavn') {
        score += 8;
      }

      return score;
    };

    return scoreOf(b) - scoreOf(a);
  });
}
