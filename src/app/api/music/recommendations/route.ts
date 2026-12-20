import { NextResponse } from 'next/server';
import {
  searchSaavn,
  searchJamendo,
  searchAudius,
  getJamendoByTag,
  CURATED_AMBIENT_TRACKS,
} from '@/services/musicService';
import { Track } from '@/types';
import { normalizeTrackTitle } from '@/lib/utils';

export const dynamic = 'force-dynamic';

/**
 * Multi-seed recommendation candidate endpoint.
 * Queries up to 3 diverse queries in parallel across direct-audio sources
 * (Saavn, Jamendo, Audius) so autoplay and "Made For You" stay fresh and offline-cacheable.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const queriesParam = searchParams.get('queries') || '';
  const seed = searchParams.get('seed')?.trim() || '';
  const mood = searchParams.get('mood')?.trim() || 'chill+ambient';

  const queries = queriesParam
    .split('|')
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, 3);

  if (queries.length === 0 && seed) {
    queries.push(seed);
  }

  try {
    const batches = await Promise.all(
      queries.length > 0
        ? queries.map(async (q, idx) => {
            const perSource = idx === 0 ? 10 : 6;
            const [saavn, jamendo, audius] = await Promise.all([
              searchSaavn(q, perSource).catch(() => [] as Track[]),
              searchJamendo(q, Math.max(4, perSource - 2)).catch(() => [] as Track[]),
              searchAudius(q, Math.max(4, perSource - 2)).catch(() => [] as Track[]),
            ]);
            return [...saavn, ...jamendo, ...audius];
          })
        : [getJamendoByTag(mood, 20).catch(() => [] as Track[])]
    );

    const raw = batches.flat();
    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();
    const deduped: Track[] = [];

    for (const track of raw) {
      if (!track || !track.id || !track.title) continue;
      if (seenIds.has(track.id)) continue;
      const norm = normalizeTrackTitle(track.title);
      if (norm && seenTitles.has(norm)) continue;
      seenIds.add(track.id);
      if (norm) seenTitles.add(norm);
      deduped.push(track);
    }

    const finalTracks = deduped.length > 0 ? deduped : CURATED_AMBIENT_TRACKS;

    return NextResponse.json({
      tracks: finalTracks,
      total: finalTracks.length,
      queriesUsed: queries,
      source: deduped.length > 0 ? 'multi-seed' : 'curated',
    });
  } catch (error) {
    console.error('Recommendations route error:', error);
    return NextResponse.json({
      tracks: CURATED_AMBIENT_TRACKS,
      total: CURATED_AMBIENT_TRACKS.length,
      queriesUsed: queries,
      source: 'curated',
    });
  }
}
