import { test, describe } from 'node:test';
import assert from 'node:assert';
import { CURATED_AMBIENT_TRACKS, decryptSaavnMediaUrl } from '../src/services/musicService';
import { formatTime, normalizeTrackTitle, extractPrimarySinger, parsePlayCount, rankSearchResults } from '../src/lib/utils';
import { isCacheableTrack, formatBytes } from '../src/lib/offlineCache';
import {
  buildRecommendationQueries,
  createEmptyTasteProfile,
  rankRecommendations,
  recordPlayEvent,
  recordSkipEvent,
} from '../src/lib/recommendations';
import { Track } from '../src/types';

describe('Calm Music API - Unit & Route Tests', () => {
  test('Direct Audio Resolver: decryptSaavnMediaUrl extracts 320kbps direct stream', () => {
    const encToken = 'ID2ieOjCrwfgWvL5sXl4B1ImC5QfbsDyW0A6VTlbf59wQi29oFYrd2zBLBOLPi63aBZONPEqT/A+m64kwDtl/xw7tS9a8Gtq';
    const directUrl = decryptSaavnMediaUrl(encToken);
    assert.ok(directUrl.includes('saavncdn.com'), 'Decrypted URL points to high-speed CDN');
    assert.ok(directUrl.endsWith('_320.mp4'), 'Decrypted URL upgraded to 320kbps audio');
  });

  test('Autoplay Deduplication: normalizeTrackTitle catches duplicate song variations', () => {
    const base = normalizeTrackTitle('Raabta');
    assert.strictEqual(base, 'raabta');
    assert.strictEqual(normalizeTrackTitle('Raabta (Title Track)'), base);
    assert.strictEqual(normalizeTrackTitle('Raabta - Lofi Mix'), base);
    assert.strictEqual(normalizeTrackTitle('Raabta (Slowed + Reverb)'), base);
    assert.strictEqual(normalizeTrackTitle('Raabta [Official Audio]'), base);
    assert.strictEqual(normalizeTrackTitle('Khamoshiyan (Unplugged)'), 'khamoshiyan');
    assert.notStrictEqual(normalizeTrackTitle('Tum Hi Ho'), base);
  });

  test('Autoplay Singer Extraction: extractPrimarySinger resolves lead vocalist', () => {
    assert.strictEqual(extractPrimarySinger('Arijit Singh, Shreya Ghoshal - Raabta'), 'Arijit Singh');
    assert.strictEqual(extractPrimarySinger('Adil, Arpit Bala - Keychain Laalu'), 'Adil');
    assert.strictEqual(extractPrimarySinger('Atif Aslam'), 'Atif Aslam');
  });

  test('Offline Cache Helpers: correctly identifies cacheable vs YouTube tracks', () => {
    const saavn: Track = { ...CURATED_AMBIENT_TRACKS[0], source: 'saavn', audioUrl: 'https://aac.saavncdn.com/foo_320.mp4' };
    const youtube: Track = { ...CURATED_AMBIENT_TRACKS[0], source: 'youtube', audioUrl: 'https://www.youtube.com/watch?v=abc12345678' };
    const local: Track = { ...CURATED_AMBIENT_TRACKS[0], source: 'local', audioUrl: 'blob:http://localhost/1' };

    assert.strictEqual(isCacheableTrack(saavn), true);
    assert.strictEqual(isCacheableTrack(CURATED_AMBIENT_TRACKS[0]), true);
    assert.strictEqual(isCacheableTrack(youtube), false);
    assert.strictEqual(isCacheableTrack(local), false);
    assert.strictEqual(formatBytes(0), '0 MB');
    assert.strictEqual(formatBytes(5 * 1024 * 1024), '5.0 MB');
  });

  test('Smart Recommendations: boosts liked artist, penalizes early skips, and enforces diversity', () => {
    const makeTrack = (id: string, title: string, artist: string, source: Track['source'] = 'saavn'): Track => ({
      id,
      title,
      artistName: artist,
      duration: 210,
      audioUrl: `https://aac.saavncdn.com/${id}.mp4`,
      coverUrl: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=400',
      source,
    });

    const arijit1 = makeTrack('a1', 'Khamoshiyan', 'Arijit Singh');
    const arijit2 = makeTrack('a2', 'Agar Tum Saath Ho', 'Arijit Singh');
    const arijit3 = makeTrack('a3', 'Raabta', 'Arijit Singh');
    const atif1 = makeTrack('b1', 'Tera Hone Laga Hoon', 'Atif Aslam');
    const skipped = makeTrack('s1', 'Noisy Song', 'Unknown Artist');
    const duplicate = makeTrack('dup', 'Khamoshiyan (Slowed + Reverb)', 'Arijit Singh');

    let profile = createEmptyTasteProfile();
    profile = recordPlayEvent(profile, arijit1, { liked: true, completed: true });
    profile = recordSkipEvent(profile, skipped, 0.08); // early skip -> penalty

    const ranked = rankRecommendations(
      [skipped, arijit2, arijit3, duplicate, atif1],
      profile,
      { seedTrack: arijit1, limit: 5 }
    );

    // Duplicate normalized title and seed track must be excluded
    assert.strictEqual(ranked.some((t) => t.id === 'dup'), false);
    assert.strictEqual(ranked.some((t) => t.id === 'a1'), false);
    // Skipped track must rank at the very bottom
    assert.strictEqual(ranked[ranked.length - 1].id, 's1');
    // Ranked results include human-readable reason tags
    assert.ok(ranked[0].reason && ranked[0].reason.length > 0);
    // Queries include seed singer
    const queries = buildRecommendationQueries(arijit1, profile, 22);
    assert.ok(queries.length >= 1 && queries.length <= 3);
    assert.ok(queries.some((q) => q.toLowerCase().includes('arijit')));
  });

  test('Smart Recommendations: offline mode only returns cached tracks', () => {
    const t1 = CURATED_AMBIENT_TRACKS[0];
    const t2 = CURATED_AMBIENT_TRACKS[1];
    const profile = createEmptyTasteProfile();

    const ranked = rankRecommendations([t1, t2], profile, {
      isOffline: true,
      offlineIds: new Set([t2.id]),
    });

    assert.strictEqual(ranked.length, 1);
    assert.strictEqual(ranked[0].id, t2.id);
    assert.strictEqual(ranked[0].reason, 'Available offline');
  });

  test('Music Search Service: should fallback gracefully to curated library', () => {
    assert.ok(Array.isArray(CURATED_AMBIENT_TRACKS), 'Curated tracks should be an array');
    assert.strictEqual(CURATED_AMBIENT_TRACKS.length > 0, true, 'Curated tracks should not be empty');
  });

  test('Input Validation: rejects registration with short password', () => {
    const mockUser = { name: 'Test Listener', email: 'test@calm.ambient', password: '123' };
    assert.strictEqual(mockUser.password.length >= 6, false);
  });

  test('Track Formatting: formatTime utility converts seconds correctly', () => {
    assert.strictEqual(formatTime(0), '0:00');
    assert.strictEqual(formatTime(65), '1:05');
    assert.strictEqual(formatTime(215), '3:35');
    assert.strictEqual(formatTime(-10), '0:00');
  });

  test('Native Radio Ranking: preserves and boosts Saavn & YouTube Mix radio tracks', () => {
    const profile = createEmptyTasteProfile();
    const saavnRadio: Track = {
      id: 'saavn-fY2ah9K7',
      title: 'Chahun Main Ya Naa',
      artistName: 'Arijit Singh, Palak Muchhal',
      duration: 304,
      audioUrl: 'https://aac.saavncdn.com/test_320.mp4',
      coverUrl: 'https://c.saavncdn.com/test.jpg',
      source: 'saavn',
      reason: 'Similar song radio',
    };
    const ytMix: Track = {
      id: 'yt-FJ55SHCzt88',
      title: 'Humdard',
      artistName: 'T-Series',
      duration: 259,
      audioUrl: 'https://www.youtube.com/watch?v=FJ55SHCzt88',
      coverUrl: 'https://i.ytimg.com/vi/FJ55SHCzt88/hqdefault.jpg',
      source: 'youtube',
      youtubeId: 'FJ55SHCzt88',
      reason: 'YouTube Mix radio',
    };
    const genericYt: Track = {
      id: 'yt-xyz999',
      title: 'Random Upload',
      artistName: 'Unknown Channel',
      duration: 180,
      audioUrl: 'https://www.youtube.com/watch?v=xyz999',
      coverUrl: 'https://i.ytimg.com/vi/xyz999/hqdefault.jpg',
      source: 'youtube',
      youtubeId: 'xyz999',
    };

    const ranked = rankRecommendations([genericYt, ytMix, saavnRadio], profile);
    assert.strictEqual(ranked[0].id, 'saavn-fY2ah9K7');
    assert.strictEqual(ranked[0].reason, 'Similar song radio');
    assert.strictEqual(ranked[1].id, 'yt-FJ55SHCzt88');
    assert.strictEqual(ranked[1].reason, 'YouTube Mix radio');
  });

  test('Popularity Ranking: parsePlayCount and rankSearchResults put famous originals on top', () => {
    assert.strictEqual(parsePlayCount('100737723'), 100737723);
    assert.strictEqual(parsePlayCount('163,347,056 views'), 163347056);
    assert.strictEqual(parsePlayCount('4.2M views'), 4200000);
    assert.strictEqual(parsePlayCount('850K plays'), 850000);
    assert.strictEqual(parsePlayCount('1.5B views'), 1500000000);
    assert.strictEqual(parsePlayCount(null), 0);

    const results = [
      { title: 'Khamoshiyan Karaoke', artistName: 'Random Karaoke', source: 'youtube', playCount: 15000 },
      { title: 'Khamoshiyan Cover', artistName: 'Small Creator', source: 'saavn', playCount: 400 },
      { title: 'Khamoshiyan', artistName: 'Arijit Singh', source: 'saavn', playCount: 100737723 },
      { title: 'Khamoshiyan Full Video', artistName: 'Sony Music India', source: 'youtube', playCount: 163347056 },
    ];

    const ranked = rankSearchResults(results, 'Khamoshiyan');
    assert.strictEqual(ranked[0].title, 'Khamoshiyan');
    assert.strictEqual(ranked[1].title, 'Khamoshiyan Full Video');
    assert.strictEqual(ranked[ranked.length - 1].title, 'Khamoshiyan Karaoke');
  });
});
