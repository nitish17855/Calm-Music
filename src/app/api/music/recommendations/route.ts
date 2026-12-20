import { NextResponse } from 'next/server';
import {
  searchSaavn,
  searchYouTube,
  getSaavnRecommendations,
  getYouTubeMixRecommendations,
  CURATED_AMBIENT_TRACKS,
} from '@/services/musicService';
import { Track } from '@/types';
import { normalizeTrackTitle } from '@/lib/utils';

export const dynamic = 'force-dynamic';

function dedupeTracks(tracks: Track[]): Track[] {
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const out: Track[] = [];

  for (const track of tracks) {
    if (!track || !track.id || !track.title) continue;
    if (seenIds.has(track.id)) continue;
    const norm = normalizeTrackTitle(track.title);
    if (norm && seenTitles.has(norm)) continue;
    seenIds.add(track.id);
    if (norm) seenTitles.add(norm);
    out.push(track);
  }
  return out;
}

/**
 * Native-first recommendation endpoint (JioSaavn + YouTube only — Jamendo & Audius dropped).
 * 1. If saavnId is passed -> JioSaavn reco.getreco (direct 320kbps, offline-cacheable)
 * 2. If youtubeId is passed (or Saavn reco empty) -> YouTube native RD<videoId> Mix
 * 3. Otherwise (Home feed / cold start) -> Saavn + YouTube multi-seed queries
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const saavnId = searchParams.get('saavnId')?.trim() || '';
  const youtubeId = searchParams.get('youtubeId')?.trim() || '';
  const queriesParam = searchParams.get('queries') || '';
  const seed = searchParams.get('seed')?.trim() || '';

  const queries = queriesParam
    .split('|')
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, 3);

  if (queries.length === 0 && seed) {
    queries.push(seed);
  }

  try {
    let collected: Track[] = [];
    let sourceLabel = 'multi-seed';

    // 1. JioSaavn native song-radio (best quality + 320kbps direct offline audio)
    if (saavnId) {
      const saavnReco = await getSaavnRecommendations(saavnId, 16);
      if (saavnReco.length > 0) {
        collected.push(...saavnReco);
        sourceLabel = 'saavn-reco';
      }
    }

    // 2. YouTube native RD Mix radio (when seed is YouTube OR Saavn reco needs more variety)
    if (youtubeId && collected.length < 10) {
      const ytMix = await getYouTubeMixRecommendations(youtubeId, 25);
      if (ytMix.length > 0) {
        collected.push(...ytMix);
        sourceLabel = collected.length === ytMix.length ? 'youtube-mix' : 'saavn-reco+youtube-mix';
      }
    }

    // 3. Multi-seed Saavn + YouTube search fallback (for Home feed or sparse radio)
    if (collected.length < 6) {
      const effectiveQueries = queries.length > 0 ? queries : ['lofi midnight chill unplugged'];
      const batches = await Promise.all(
        effectiveQueries.map(async (q, idx) => {
          const perQuery = idx === 0 ? 12 : 8;
          const [saavn, yt] = await Promise.all([
            searchSaavn(q, perQuery).catch(() => [] as Track[]),
            // Only pull YouTube on primary query when no Saavn reco was found
            idx === 0 && !saavnId ? searchYouTube(q, 8).catch(() => [] as Track[]) : Promise.resolve([] as Track[]),
          ]);
          return [...saavn, ...yt];
        })
      );
      collected.push(...batches.flat());
    }

    const deduped = dedupeTracks(collected);
    const finalTracks = deduped.length > 0 ? deduped : CURATED_AMBIENT_TRACKS;

    return NextResponse.json({
      tracks: finalTracks,
      total: finalTracks.length,
      queriesUsed: queries,
      source: deduped.length > 0 ? sourceLabel : 'curated',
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
