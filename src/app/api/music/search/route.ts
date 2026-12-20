import { NextResponse } from 'next/server';
import {
  searchSaavn,
  searchYouTube,
  CURATED_AMBIENT_TRACKS,
} from '@/services/musicService';
import { Track } from '@/types';
import { rankSearchResults } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim() || '';
  const tag = searchParams.get('tag')?.trim() || '';

  try {
    const effectiveQuery = query || (tag ? tag.replace(/\+/g, ' ').trim() : 'chill acoustic lofi');

    // Search JioSaavn (320kbps direct background audio, offline-cacheable) & YouTube only
    const [saavnTracks, ytTracks] = await Promise.all([
      searchSaavn(effectiveQuery, 16).catch((err) => {
        console.warn('Saavn search fallback:', err);
        return [] as Track[];
      }),
      searchYouTube(effectiveQuery, 12).catch((err) => {
        console.warn('YouTube search fallback:', err);
        return [] as Track[];
      }),
    ]);

    let tracks: Track[] = rankSearchResults([...saavnTracks, ...ytTracks], effectiveQuery);

    if (tracks.length === 0) {
      if (query) {
        const lowerQ = query.toLowerCase();
        tracks = CURATED_AMBIENT_TRACKS.filter(
          (t) =>
            t.title.toLowerCase().includes(lowerQ) ||
            t.artistName.toLowerCase().includes(lowerQ) ||
            (t.albumName && t.albumName.toLowerCase().includes(lowerQ))
        );
      } else {
        tracks = CURATED_AMBIENT_TRACKS;
      }
    }

    return NextResponse.json({
      tracks,
      total: tracks.length,
      source: tracks.length > 0 && (saavnTracks.length > 0 || ytTracks.length > 0) ? 'saavn+youtube' : 'curated',
    });
  } catch (error) {
    console.error('Music search route notice:', error);
    return NextResponse.json({
      tracks: CURATED_AMBIENT_TRACKS,
      total: CURATED_AMBIENT_TRACKS.length,
      source: 'curated',
    });
  }
}
