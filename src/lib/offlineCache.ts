import { OfflineEntry, OfflineStats, Track } from '@/types';

export const APP_CACHE_NAME = 'calm-music-v6';
export const AUDIO_CACHE_NAME = 'calm-music-audio-v1';
export const ART_CACHE_NAME = 'calm-music-art-v1';

export const OFFLINE_INDEX_KEY = 'calm_music_offline_index';
export const MAX_OFFLINE_TRACKS = 20;
export const MAX_OFFLINE_BYTES = 120 * 1024 * 1024; // 120 MB soft cap

// Deduplicate concurrent downloads of the same track
const inFlightDownloads = new Map<string, Promise<CacheTrackResult>>();

export interface CacheTrackResult {
  ok: boolean;
  bytes: number;
  alreadyCached?: boolean;
  reason?: string;
}

/**
 * Only direct HTTP audio streams can be legally and technically cached in browser Cache API.
 * Embedded YouTube IFrame streams cannot be cached offline by a browser or Service Worker.
 */
export function isCacheableTrack(track: Track | null | undefined): boolean {
  if (!track || !track.audioUrl) return false;
  if (track.source === 'youtube' || track.source === 'local') return false;
  if (track.youtubeId && !track.audioUrl.startsWith('http')) return false;
  if (/youtube\.com|youtu\.be|googlevideo\.com/i.test(track.audioUrl)) return false;
  return track.audioUrl.startsWith('https://') || track.audioUrl.startsWith('http://');
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getOfflineIndex(): Record<string, OfflineEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(OFFLINE_INDEX_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveOfflineIndex(index: Record<string, OfflineEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OFFLINE_INDEX_KEY, JSON.stringify(index));
  } catch {
    // Storage quota full — silently skip metadata write
  }
}

export function getOfflineEntries(): OfflineEntry[] {
  const index = getOfflineIndex();
  return Object.values(index).sort((a, b) => b.cachedAt - a.cachedAt);
}

export function getOfflineTrackIds(): Set<string> {
  return new Set(Object.keys(getOfflineIndex()));
}

export function isTrackIndexedOffline(trackId: string): boolean {
  const index = getOfflineIndex();
  return Boolean(index[trackId]);
}

export function getOfflineStats(): OfflineStats {
  const entries = getOfflineEntries();
  const totalBytes = entries.reduce((sum, e) => sum + (e.bytes || 0), 0);
  return {
    count: entries.length,
    totalBytes,
    maxTracks: MAX_OFFLINE_TRACKS,
    maxBytes: MAX_OFFLINE_BYTES,
  };
}

/**
 * Evicts least-recently-accessed offline entries when over track count or byte cap.
 */
export async function enforceOfflineBudget(
  index: Record<string, OfflineEntry>,
  protectTrackId?: string
): Promise<Record<string, OfflineEntry>> {
  const entries = Object.values(index).sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
  let totalBytes = entries.reduce((sum, e) => sum + (e.bytes || 0), 0);
  let count = entries.length;

  const canUseCaches = typeof window !== 'undefined' && 'caches' in window;
  const audioCache = canUseCaches ? await caches.open(AUDIO_CACHE_NAME).catch(() => null) : null;

  const next = { ...index };
  for (const entry of entries) {
    if (count <= MAX_OFFLINE_TRACKS && totalBytes <= MAX_OFFLINE_BYTES) break;
    if (protectTrackId && entry.track.id === protectTrackId) continue;

    if (audioCache) {
      await audioCache.delete(entry.track.audioUrl).catch(() => {});
    }
    delete next[entry.track.id];
    count -= 1;
    totalBytes -= entry.bytes || 0;
  }

  return next;
}

/**
 * Downloads and stores a direct-audio track (plus its cover art) in browser Cache API.
 * Safe for background prefetching and manual "Save Offline" clicks.
 */
export async function cacheTrackAudio(
  track: Track,
  options?: { signal?: AbortSignal }
): Promise<CacheTrackResult> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { ok: false, bytes: 0, reason: 'Offline storage not supported in this browser.' };
  }

  if (!isCacheableTrack(track)) {
    return {
      ok: false,
      bytes: 0,
      reason:
        track.source === 'youtube'
          ? 'YouTube streams cannot be saved offline in browsers.'
          : 'This audio source cannot be cached offline.',
    };
  }

  const existingPromise = inFlightDownloads.get(track.id);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<CacheTrackResult> => {
    try {
      const audioCache = await caches.open(AUDIO_CACHE_NAME);
      const existingResp = await audioCache.match(track.audioUrl);

      if (existingResp) {
        const index = getOfflineIndex();
        const prev = index[track.id];
        const sizeHeader = Number(existingResp.headers.get('content-length') || 0);
        const bytes = prev?.bytes || sizeHeader || 0;
        index[track.id] = {
          track,
          bytes,
          cachedAt: prev?.cachedAt || Date.now(),
          lastAccessedAt: Date.now(),
        };
        saveOfflineIndex(index);
        return { ok: true, bytes, alreadyCached: true };
      }

      const response = await fetch(track.audioUrl, {
        mode: 'cors',
        credentials: 'omit',
        signal: options?.signal,
      });

      if (!response.ok) {
        return { ok: false, bytes: 0, reason: `Download failed (${response.status}).` };
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        return { ok: false, bytes: 0, reason: 'Invalid audio response.' };
      }

      // Measure size via clone blob so we store accurate byte counts
      const cloneForCache = response.clone();
      const blob = await response.blob();
      const bytes = blob.size || Number(cloneForCache.headers.get('content-length') || 0);

      if (bytes === 0) {
        return { ok: false, bytes: 0, reason: 'Empty audio file.' };
      }

      await audioCache.put(track.audioUrl, cloneForCache);

      // Best-effort cache cover art so offline tracks still show crisp artwork
      if (track.coverUrl && track.coverUrl.startsWith('http')) {
        caches
          .open(ART_CACHE_NAME)
          .then((artCache) =>
            artCache.match(track.coverUrl).then((hit) => {
              if (!hit) {
                return fetch(track.coverUrl, { mode: 'cors', credentials: 'omit' })
                  .then((imgResp) => (imgResp.ok ? artCache.put(track.coverUrl, imgResp) : undefined))
                  .catch(() => {});
              }
            })
          )
          .catch(() => {});
      }

      let index = getOfflineIndex();
      index[track.id] = {
        track,
        bytes,
        cachedAt: Date.now(),
        lastAccessedAt: Date.now(),
      };
      index = await enforceOfflineBudget(index, track.id);
      saveOfflineIndex(index);

      return { ok: true, bytes };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { ok: false, bytes: 0, reason: 'Cancelled.' };
      }
      return { ok: false, bytes: 0, reason: 'Source blocked offline download (CORS or network).' };
    } finally {
      inFlightDownloads.delete(track.id);
    }
  })();

  inFlightDownloads.set(track.id, task);
  return task;
}

/**
 * Returns a playable blob: object URL if the track is cached in Cache API.
 * Caller is responsible for revoking the URL when switching tracks.
 */
export async function getCachedAudioObjectUrl(track: Track): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  if (!track.audioUrl || !isCacheableTrack(track)) return null;

  try {
    const audioCache = await caches.open(AUDIO_CACHE_NAME);
    const match = await audioCache.match(track.audioUrl);
    if (!match) return null;

    const blob = await match.blob();
    if (!blob || blob.size === 0) return null;

    // Update LRU timestamp
    const index = getOfflineIndex();
    if (index[track.id]) {
      index[track.id].lastAccessedAt = Date.now();
      saveOfflineIndex(index);
    }

    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function removeCachedTrack(trackId: string): Promise<void> {
  const index = getOfflineIndex();
  const entry = index[trackId];
  if (!entry) return;

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const audioCache = await caches.open(AUDIO_CACHE_NAME);
      await audioCache.delete(entry.track.audioUrl);
    } catch {}
  }

  delete index[trackId];
  saveOfflineIndex(index);
}

export async function clearAllOfflineAudio(): Promise<void> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    await caches.delete(AUDIO_CACHE_NAME).catch(() => {});
  }
  saveOfflineIndex({});
}
