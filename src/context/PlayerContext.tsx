"use client";

import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import { Track, RepeatMode, OfflineEntry, TasteProfile } from '@/types';
import { CURATED_AMBIENT_TRACKS } from '@/services/musicService';
import { normalizeTrackTitle, extractPrimarySinger } from '@/lib/utils';
import {
  cacheTrackAudio,
  clearAllOfflineAudio,
  getCachedAudioObjectUrl,
  getOfflineEntries,
  getOfflineStats,
  getOfflineTrackIds,
  isCacheableTrack,
  removeCachedTrack,
} from '@/lib/offlineCache';
import {
  buildRecommendationQueries,
  createEmptyTasteProfile,
  loadTasteProfile,
  rankRecommendations,
  recordPlayEvent,
  recordSkipEvent,
  saveTasteProfile,
} from '@/lib/recommendations';

interface PlayerContextType {
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  repeatMode: RepeatMode;
  isShuffle: boolean;
  isAutoplay: boolean;
  queue: Track[];
  queueIndex: number;
  autoplayPool: Track[];
  audioEnergy: number;
  frequencyData: number[];
  bufferedPercent: number;

  // Offline & caching
  isOffline: boolean;
  offlineTrackIds: Set<string>;
  offlineEntries: OfflineEntry[];
  offlineStorageBytes: number;
  downloadingTrackIds: Set<string>;
  isTrackCached: (trackId: string) => boolean;
  saveTrackOffline: (track: Track) => Promise<{ ok: boolean; reason?: string }>;
  removeTrackOffline: (trackId: string) => Promise<void>;
  clearOfflineCache: () => Promise<void>;

  // Smart recommendations & history
  recentTracks: Track[];
  recommendedTracks: Track[];
  recommendationsLoading: boolean;
  refreshRecommendations: (seed?: Track | null) => Promise<void>;
  recordLikeSignal: (track: Track, isLiked: boolean) => void;
  recordPlaylistSignal: (track: Track) => void;

  playTrack: (track: Track, newQueue?: Track[], newAutoplayPool?: Track[]) => void;
  playCustomStream: (url: string, title?: string, artist?: string) => void;
  playLocalFile: (file: File) => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  setVolume: (val: number) => void;
  toggleMute: () => void;
  toggleRepeat: () => void;
  toggleShuffle: () => void;
  toggleAutoplay: () => void;
  setAutoplayPool: (tracks: Track[]) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
}

const PlayerContext = createContext<PlayerContextType | undefined>(undefined);

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: any;
  }
}

function extractYouTubeId(track: Track): string | null {
  if (track.youtubeId) return track.youtubeId;
  if (!track.audioUrl) return null;
  const match = track.audioUrl.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

// 44-byte silent WAV data URI to keep mobile OS audio pipeline active for YouTube background playback
const SILENT_AUDIO_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [currentTrack, setCurrentTrack] = useState<Track | null>(CURATED_AMBIENT_TRACKS[0]);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(CURATED_AMBIENT_TRACKS[0].duration);
  const [bufferedPercent, setBufferedPercent] = useState<number>(0);
  const [volume, setVolumeState] = useState<number>(0.8);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [isAutoplay, setIsAutoplay] = useState<boolean>(true);
  const [autoplayPool, setAutoplayPoolState] = useState<Track[]>([]);
  const [queue, setQueue] = useState<Track[]>(CURATED_AMBIENT_TRACKS);
  const [queueIndex, setQueueIndex] = useState<number>(0);
  const [audioEnergy, setAudioEnergy] = useState<number>(0);
  const [frequencyData, setFrequencyData] = useState<number[]>(new Array(16).fill(0.1));

  // Offline caching state
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [offlineTrackIds, setOfflineTrackIds] = useState<Set<string>>(new Set());
  const [offlineEntries, setOfflineEntries] = useState<OfflineEntry[]>([]);
  const [offlineStorageBytes, setOfflineStorageBytes] = useState<number>(0);
  const [downloadingTrackIds, setDownloadingTrackIds] = useState<Set<string>>(new Set());

  // Smart recommendation & taste profile state
  const [tasteProfile, setTasteProfile] = useState<TasteProfile>(createEmptyTasteProfile());
  const [recommendedTracks, setRecommendedTracks] = useState<Track[]>(CURATED_AMBIENT_TRACKS);
  const [recommendationsLoading, setRecommendationsLoading] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);

  // YouTube IFrame Player refs
  const ytPlayerRef = useRef<any>(null);
  const isYtReadyRef = useRef<boolean>(false);
  const pendingYtVideoIdRef = useRef<string | null>(null);
  const ytPollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Latest-state refs for async callbacks
  const nextTrackRef = useRef<() => void>(() => {});
  const repeatModeRef = useRef<RepeatMode>(repeatMode);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const currentTrackRef = useRef<Track | null>(currentTrack);
  const currentTimeRef = useRef<number>(currentTime);
  const durationRef = useRef<number>(duration);
  const isAutoplayRef = useRef<boolean>(isAutoplay);
  const autoplayPoolRef = useRef<Track[]>([]);
  const queueRef = useRef<Track[]>(queue);
  const queueIndexRef = useRef<number>(queueIndex);
  const isShuffleRef = useRef<boolean>(isShuffle);
  const isOfflineRef = useRef<boolean>(isOffline);
  const offlineIdsRef = useRef<Set<string>>(offlineTrackIds);
  const offlineEntriesRef = useRef<OfflineEntry[]>(offlineEntries);
  const tasteProfileRef = useRef<TasteProfile>(tasteProfile);
  const isPrefetchingRef = useRef<boolean>(false);
  const prefetchedAudioIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => { repeatModeRef.current = repeatMode; }, [repeatMode]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);
  useEffect(() => { currentTimeRef.current = currentTime; }, [currentTime]);
  useEffect(() => { durationRef.current = duration; }, [duration]);
  useEffect(() => { isAutoplayRef.current = isAutoplay; }, [isAutoplay]);
  useEffect(() => { autoplayPoolRef.current = autoplayPool; }, [autoplayPool]);
  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { queueIndexRef.current = queueIndex; }, [queueIndex]);
  useEffect(() => { isShuffleRef.current = isShuffle; }, [isShuffle]);
  useEffect(() => { isOfflineRef.current = isOffline; }, [isOffline]);
  useEffect(() => { offlineIdsRef.current = offlineTrackIds; }, [offlineTrackIds]);
  useEffect(() => { offlineEntriesRef.current = offlineEntries; }, [offlineEntries]);
  useEffect(() => { tasteProfileRef.current = tasteProfile; }, [tasteProfile]);

  const syncOfflineState = useCallback(() => {
    const ids = getOfflineTrackIds();
    const entries = getOfflineEntries();
    const stats = getOfflineStats();
    setOfflineTrackIds(ids);
    setOfflineEntries(entries);
    setOfflineStorageBytes(stats.totalBytes);
    offlineIdsRef.current = ids;
    offlineEntriesRef.current = entries;
  }, []);

  // Load initial offline index, taste profile, and online/offline listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOffline(!navigator.onLine);
    syncOfflineState();
    const loadedProfile = loadTasteProfile();
    setTasteProfile(loadedProfile);
    tasteProfileRef.current = loadedProfile;

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncOfflineState]);

  const updateProfile = useCallback((updater: (prev: TasteProfile) => TasteProfile) => {
    setTasteProfile((prev) => {
      const next = updater(prev);
      tasteProfileRef.current = next;
      saveTasteProfile(next);
      return next;
    });
  }, []);

  const recordLikeSignal = useCallback(
    (track: Track, isLiked: boolean) => {
      if (!isLiked) {
        updateProfile((prev) => ({
          ...prev,
          likedTrackIds: prev.likedTrackIds.filter((id) => id !== track.id),
        }));
        return;
      }
      updateProfile((prev) => recordPlayEvent(prev, track, { liked: true, weight: 0.5 }));
    },
    [updateProfile]
  );

  const recordPlaylistSignal = useCallback(
    (track: Track) => {
      updateProfile((prev) => recordPlayEvent(prev, track, { addedToPlaylist: true, weight: 0.5 }));
    },
    [updateProfile]
  );

  const isTrackCached = useCallback(
    (trackId: string) => offlineTrackIds.has(trackId),
    [offlineTrackIds]
  );

  const saveTrackOffline = useCallback(
    async (track: Track): Promise<{ ok: boolean; reason?: string }> => {
      if (!isCacheableTrack(track)) {
        return {
          ok: false,
          reason:
            track.source === 'youtube'
              ? 'YouTube streams cannot be downloaded offline in browsers.'
              : 'Track source cannot be cached offline.',
        };
      }

      setDownloadingTrackIds((prev) => {
        const next = new Set(prev);
        next.add(track.id);
        return next;
      });

      try {
        const result = await cacheTrackAudio(track);
        syncOfflineState();
        return { ok: result.ok, reason: result.reason };
      } finally {
        setDownloadingTrackIds((prev) => {
          const next = new Set(prev);
          next.delete(track.id);
          return next;
        });
      }
    },
    [syncOfflineState]
  );

  const removeTrackOffline = useCallback(
    async (trackId: string) => {
      await removeCachedTrack(trackId);
      prefetchedAudioIdsRef.current.delete(trackId);
      syncOfflineState();
    },
    [syncOfflineState]
  );

  const clearOfflineCache = useCallback(async () => {
    await clearAllOfflineAudio();
    prefetchedAudioIdsRef.current.clear();
    syncOfflineState();
  }, [syncOfflineState]);

  /**
   * Spotify-like background lookahead: silently downloads the next 2 cacheable tracks
   * in queue/autoplay so switching or losing internet keeps playback uninterrupted.
   */
  const prefetchUpcomingAudio = useCallback(
    (activeTrack: Track, explicitQueue?: Track[], explicitPool?: Track[]) => {
      if (typeof window === 'undefined' || !navigator.onLine) return;

      const q = explicitQueue ?? queueRef.current;
      const pool = explicitPool ?? autoplayPoolRef.current;
      const activeIdx = q.findIndex((t) => t.id === activeTrack.id);

      const lookahead: Track[] = [];
      if (isCacheableTrack(activeTrack)) lookahead.push(activeTrack);
      if (activeIdx !== -1) {
        for (let i = activeIdx + 1; i < q.length && lookahead.length < 3; i++) {
          if (isCacheableTrack(q[i])) lookahead.push(q[i]);
        }
      }
      for (let i = 0; i < pool.length && lookahead.length < 3; i++) {
        if (isCacheableTrack(pool[i]) && !lookahead.some((t) => t.id === pool[i].id)) {
          lookahead.push(pool[i]);
        }
      }

      // Trigger delayed sequential background caching so playback start & backgrounding never contend for bandwidth
      window.setTimeout(() => {
        if (!navigator.onLine) return;
        (async () => {
          for (const candidate of lookahead) {
            if (offlineIdsRef.current.has(candidate.id)) continue;
            if (prefetchedAudioIdsRef.current.has(candidate.id)) continue;
            prefetchedAudioIdsRef.current.add(candidate.id);
            try {
              const res = await cacheTrackAudio(candidate);
              if (res.ok) {
                syncOfflineState();
              }
            } catch {
              // Silent background failure
            }
          }
        })();
      }, 2500);
    },
    [syncOfflineState]
  );

  const toggleAutoplay = useCallback(() => {
    setIsAutoplay((prev) => !prev);
  }, []);

  const setAutoplayPool = useCallback((tracks: Track[]) => {
    autoplayPoolRef.current = tracks;
    setAutoplayPoolState(tracks);
  }, []);

  // Keep background audio active when screen turns off or app minimizes
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && isPlayingRef.current) {
        if (currentTrackRef.current?.source === 'youtube' && ytPlayerRef.current) {
          setTimeout(() => {
            try {
              if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
                ytPlayerRef.current.playVideo();
              }
              if (audioRef.current && audioRef.current.paused) {
                audioRef.current.play().catch(() => {});
              }
            } catch (e) {}
          }, 80);
        } else if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
          // Prevent background AudioContext suspension from muting direct <audio> playback
          audioContextRef.current.resume().catch(() => {});
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Load YouTube IFrame API script once
  useEffect(() => {
    if (typeof window === 'undefined') return;

    function initYouTubePlayer() {
      if (ytPlayerRef.current || !window.YT || !window.YT.Player) return;
      try {
        ytPlayerRef.current = new window.YT.Player('calm-yt-player', {
          height: '100%',
          width: '100%',
          playerVars: {
            playsinline: 1,
            controls: 0,
            disablekb: 1,
            enablejsapi: 1,
            modestbranding: 1,
            rel: 0,
            origin: typeof window !== 'undefined' ? window.location.origin : '',
          },
          events: {
            onReady: () => {
              isYtReadyRef.current = true;
              try {
                ytPlayerRef.current.setVolume(volume * 100);
              } catch (e) {}
              if (pendingYtVideoIdRef.current) {
                const vid = pendingYtVideoIdRef.current;
                pendingYtVideoIdRef.current = null;
                try {
                  ytPlayerRef.current.loadVideoById(vid);
                  ytPlayerRef.current.playVideo();
                  setIsPlaying(true);
                } catch (e) {}
              } else if (currentTrackRef.current?.source === 'youtube') {
                const initId = extractYouTubeId(currentTrackRef.current);
                if (initId && typeof ytPlayerRef.current.cueVideoById === 'function') {
                  try {
                    ytPlayerRef.current.cueVideoById(initId);
                  } catch (e) {}
                }
              }
            },
            onStateChange: (event: any) => {
              if (event.data === 1) {
                setIsPlaying(true);
                if (audioRef.current && audioRef.current.paused) {
                  audioRef.current.play().catch(() => {});
                }
              } else if (event.data === 2) {
                if (
                  isPlayingRef.current &&
                  typeof document !== 'undefined' &&
                  document.visibilityState === 'hidden'
                ) {
                  try {
                    ytPlayerRef.current.playVideo();
                    return;
                  } catch (e) {}
                }
                setIsPlaying(false);
              } else if (event.data === 0) {
                if (currentTrackRef.current) {
                  updateProfile((prev) =>
                    recordPlayEvent(prev, currentTrackRef.current!, { completed: true })
                  );
                }
                if (repeatModeRef.current === 'one') {
                  try {
                    ytPlayerRef.current.seekTo(0, true);
                    ytPlayerRef.current.playVideo();
                  } catch (e) {}
                } else {
                  nextTrackRef.current();
                }
              }
            },
            onError: (event: any) => {
              console.warn('YouTube playback event notice:', event.data);
              if (event.data === 101 || event.data === 150) {
                nextTrackRef.current();
              }
            },
          },
        });
      } catch (err) {
        console.warn('YT initialization notice:', err);
      }
    }

    function checkAndInit() {
      if (ytPlayerRef.current) return;
      if (window.YT && window.YT.Player) {
        initYouTubePlayer();
      } else {
        setTimeout(checkAndInit, 150);
      }
    }

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') {
        try { prevReady(); } catch (e) {}
      }
      initYouTubePlayer();
    };

    if (window.YT && window.YT.Player) {
      initYouTubePlayer();
    } else {
      const existingScript = document.querySelector('script[src*="youtube.com/iframe_api"]');
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        const firstScriptTag = document.getElementsByTagName('script')[0];
        firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);
      }
      checkAndInit();
    }

    return () => {
      if (ytPollIntervalRef.current) clearInterval(ytPollIntervalRef.current);
    };
  }, [volume, updateProfile]);

  // Track YouTube player progress
  useEffect(() => {
    if (currentTrack?.source === 'youtube' && isPlaying) {
      ytPollIntervalRef.current = setInterval(() => {
        if (ytPlayerRef.current && typeof ytPlayerRef.current.getCurrentTime === 'function') {
          try {
            const curr = ytPlayerRef.current.getCurrentTime() || 0;
            const dur = ytPlayerRef.current.getDuration() || 0;
            const frac =
              typeof ytPlayerRef.current.getVideoLoadedFraction === 'function'
                ? ytPlayerRef.current.getVideoLoadedFraction() || 0
                : 0;
            setCurrentTime(curr);
            setBufferedPercent(Math.round(Math.min(100, frac * 100)));
            if (dur > 0 && !isNaN(dur)) {
              setDuration(dur);
            }
          } catch (e) {}
        }
      }, 500);
    } else if (ytPollIntervalRef.current) {
      clearInterval(ytPollIntervalRef.current);
      ytPollIntervalRef.current = null;
    }

    return () => {
      if (ytPollIntervalRef.current) {
        clearInterval(ytPollIntervalRef.current);
        ytPollIntervalRef.current = null;
      }
    };
  }, [currentTrack, isPlaying]);

  // Load Queue & Current Track from browser localStorage
  useEffect(() => {
    try {
      const savedQueue = localStorage.getItem('calm_music_queue');
      if (savedQueue) {
        const parsed = JSON.parse(savedQueue);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setQueue(parsed);
          setCurrentTrack(parsed[0]);
          if (parsed[0].duration) setDuration(parsed[0].duration);
        }
      }
    } catch (e) {}
  }, []);

  // Save Queue to browser localStorage
  useEffect(() => {
    try {
      if (queue.length > 0) {
        localStorage.setItem('calm_music_queue', JSON.stringify(queue));
      }
    } catch (e) {}
  }, [queue]);

  // Initialize Web Audio API Analyser
  const initAudioContext = useCallback(() => {
    if (!audioRef.current || audioContextRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.82;

      const source = ctx.createMediaElementSource(audioRef.current);
      source.connect(analyser);
      analyser.connect(ctx.destination);

      audioContextRef.current = ctx;
      analyserRef.current = analyser;
      sourceNodeRef.current = source;
    } catch (e) {
      console.warn('Web Audio Analyser setup notice:', e);
    }
  }, []);

  // Audio-reactive visualizer loop
  useEffect(() => {
    if (!isPlaying) {
      setAudioEnergy(0);
      setFrequencyData(new Array(16).fill(0.08));
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      return;
    }

    const updateVisualizer = () => {
      if (analyserRef.current) {
        const bufferLength = analyserRef.current.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        const bars: number[] = [];
        const step = Math.max(1, Math.floor(bufferLength / 16));

        for (let i = 0; i < 16; i++) {
          const val = dataArray[i * step] || 0;
          bars.push(Math.max(0.08, val / 255));
          sum += val;
        }

        const avg = sum / (bufferLength * 255);
        setAudioEnergy(avg);
        setFrequencyData(bars);
      } else {
        const t = Date.now() / 250;
        const simulated = Array.from({ length: 16 }, (_, i) => {
          return 0.15 + Math.abs(Math.sin(t + i * 0.4)) * 0.7;
        });
        setFrequencyData(simulated);
        setAudioEnergy(0.28 + Math.sin(t * 1.5) * 0.2);
      }

      animationFrameRef.current = requestAnimationFrame(updateVisualizer);
    };

    animationFrameRef.current = requestAnimationFrame(updateVisualizer);
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isPlaying]);

  // Multi-seed smart recommendations fetcher
  const fetchSimilarTracks = useCallback(async (track: Track | null): Promise<Track[]> => {
    const profile = tasteProfileRef.current;
    const offlineIds = offlineIdsRef.current;
    const offlinePool = offlineEntriesRef.current.map((e) => e.track);

    // Offline fallback: rank cached songs by taste profile
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return rankRecommendations(offlinePool, profile, {
        seedTrack: track,
        offlineIds,
        isOffline: true,
        limit: 15,
      });
    }

    try {
      const queries = buildRecommendationQueries(track, profile);
      const params = new URLSearchParams();
      if (queries.length > 0) params.set('queries', queries.join('|'));
      if (track) {
        if (track.source === 'saavn' || track.id.startsWith('saavn-')) {
          params.set('saavnId', track.id.replace(/^saavn-/, ''));
        }
        const ytId = extractYouTubeId(track);
        if (ytId) {
          params.set('youtubeId', ytId);
        }
      }
      const res = await fetch(`/api/music/recommendations?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();
      const candidates: Track[] = [...(data.tracks || []), ...offlinePool];

      const recentArtists = profile.recentTracks
        .slice(0, 4)
        .map((t) => extractPrimarySinger(t.artistName).toLowerCase().trim())
        .filter(Boolean);

      const excludeIds = new Set(queueRef.current.map((t) => t.id));
      const excludeNormTitles = new Set<string>();
      if (track) {
        excludeIds.add(track.id);
        const norm = normalizeTrackTitle(track.title);
        if (norm) excludeNormTitles.add(norm);
      }

      return rankRecommendations(candidates, profile, {
        seedTrack: track,
        recentArtists,
        excludeIds,
        excludeNormTitles,
        offlineIds,
        isOffline: false,
        limit: 16,
      });
    } catch (err) {
      console.warn('Smart recommendations fallback:', err);
      const fallbackPool = [...offlinePool, ...CURATED_AMBIENT_TRACKS];
      return rankRecommendations(fallbackPool, profile, {
        seedTrack: track,
        offlineIds,
        isOffline: !navigator.onLine,
        limit: 12,
      });
    }
  }, []);

  const refreshRecommendations = useCallback(
    async (seed?: Track | null) => {
      setRecommendationsLoading(true);
      try {
        const recs = await fetchSimilarTracks(seed ?? currentTrackRef.current);
        if (recs.length > 0) {
          setRecommendedTracks(recs);
        } else if (CURATED_AMBIENT_TRACKS.length > 0) {
          setRecommendedTracks(CURATED_AMBIENT_TRACKS);
        }
      } finally {
        setRecommendationsLoading(false);
      }
    },
    [fetchSimilarTracks]
  );

  // Load initial personalized recommendations on startup (once profile loads)
  useEffect(() => {
    refreshRecommendations(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Background prefetch: loads smart ranked songs into autoplayPool while current track plays
  const prefetchSimilarTracks = useCallback(
    async (track: Track) => {
      if (isPrefetchingRef.current) return;
      isPrefetchingRef.current = true;
      try {
        const similar = await fetchSimilarTracks(track);
        if (similar.length > 0) {
          const currentPool = autoplayPoolRef.current;
          const poolIds = new Set(currentPool.map((t) => t.id));
          const trackNorm = normalizeTrackTitle(track.title);

          const distinctNew = similar.filter((t) => {
            if (poolIds.has(t.id)) return false;
            const candNorm = normalizeTrackTitle(t.title);
            return candNorm.length === 0 || candNorm !== trackNorm;
          });

          if (distinctNew.length > 0) {
            const merged = [...currentPool, ...distinctNew].slice(0, 18);
            autoplayPoolRef.current = merged;
            setAutoplayPoolState(merged);
            setRecommendedTracks(similar);
            prefetchUpcomingAudio(track, queueRef.current, merged);
          }
        }
      } catch (e) {
        console.warn('Prefetch similar error:', e);
      } finally {
        isPrefetchingRef.current = false;
      }
    },
    [fetchSimilarTracks, prefetchUpcomingAudio]
  );

  // Revoke any temporary blob: object URL cleanly before replacing audio src
  const revokeActiveObjectUrl = () => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  };

  // Handle Play Track (synchronous play() to preserve user gesture & mobile background playback!)
  const playTrack = useCallback(
    (track: Track, newQueue?: Track[], newAutoplayPool?: Track[]) => {
      // Update ref synchronously BEFORE any async work so races never abort the new track
      currentTrackRef.current = track;
      setCurrentTrack(track);
      setBufferedPercent(offlineIdsRef.current.has(track.id) ? 100 : 0);
      setCurrentTime(0);

      // Update taste profile on play start
      updateProfile((prev) => recordPlayEvent(prev, track, { weight: 1 }));

      let nextPoolRef = autoplayPoolRef.current;
      if (newAutoplayPool) {
        const trackNorm = normalizeTrackTitle(track.title);
        const cleanedPool = newAutoplayPool.filter((t) => {
          if (t.id === track.id) return false;
          const candNorm = normalizeTrackTitle(t.title);
          return candNorm.length === 0 || candNorm !== trackNorm;
        });

        autoplayPoolRef.current = cleanedPool;
        setAutoplayPoolState(cleanedPool);
        nextPoolRef = cleanedPool;

        if (isAutoplayRef.current && cleanedPool.length < 3) {
          prefetchSimilarTracks(track);
        }
      } else if (isAutoplayRef.current && autoplayPoolRef.current.length < 3) {
        prefetchSimilarTracks(track);
      }

      if (newQueue && newQueue.length > 0) {
        setQueue(newQueue);
        const idx = newQueue.findIndex((t) => t.id === track.id);
        setQueueIndex(idx !== -1 ? idx : 0);
      } else {
        setQueue((prev) => {
          const existingIdx = prev.findIndex((t) => t.id === track.id);
          if (existingIdx !== -1) {
            setQueueIndex(existingIdx);
            return prev;
          }
          setQueueIndex(prev.length);
          return [...prev, track];
        });
      }

      const isYouTubeTrack = track.source === 'youtube' || !!extractYouTubeId(track);

      if (isYouTubeTrack) {
        revokeActiveObjectUrl();
        if (audioRef.current) {
          if (audioRef.current.src !== SILENT_AUDIO_URI) {
            audioRef.current.src = SILENT_AUDIO_URI;
          }
          audioRef.current.loop = true;
          audioRef.current.play().catch(() => {});
        }

        const ytId = extractYouTubeId(track);
        if (ytId) {
          if (
            isYtReadyRef.current &&
            ytPlayerRef.current &&
            typeof ytPlayerRef.current.loadVideoById === 'function'
          ) {
            try {
              ytPlayerRef.current.loadVideoById(ytId);
              ytPlayerRef.current.playVideo();
              setIsPlaying(true);
            } catch (e) {
              console.warn('YT play notice:', e);
            }
          } else {
            pendingYtVideoIdRef.current = ytId;
            setIsPlaying(true);
          }
        }
        prefetchUpcomingAudio(track, newQueue, nextPoolRef);
        return;
      }

      // Direct audio stream (Saavn / Audius / Jamendo / Local / Custom)
      if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch (e) {}
      }

      if (audioRef.current) {
        initAudioContext();
        if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
          audioContextRef.current.resume().catch(() => {});
        }
        audioRef.current.loop = false;

        const playFromOfflineCache = () => {
          getCachedAudioObjectUrl(track).then((cachedUrl) => {
            if (!cachedUrl) {
              setIsPlaying(false);
              return;
            }
            if (currentTrackRef.current?.id !== track.id) {
              URL.revokeObjectURL(cachedUrl);
              return;
            }
            revokeActiveObjectUrl();
            activeObjectUrlRef.current = cachedUrl;
            setBufferedPercent(100);
            if (audioRef.current) {
              audioRef.current.src = cachedUrl;
              audioRef.current
                .play()
                .then(() => setIsPlaying(true))
                .catch(() => setIsPlaying(false));
            }
          });
        };

        // When strictly offline, play straight from Cache API blob URL
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          playFromOfflineCache();
        } else {
          // Online: assign src & call play() SYNCHRONOUSLY to preserve mobile user-gesture
          // and uninterrupted lock-screen / background MediaSession playback!
          revokeActiveObjectUrl();
          audioRef.current.src = track.audioUrl;
          audioRef.current
            .play()
            .then(() => {
              setIsPlaying(true);
            })
            .catch((e) => {
              console.warn('Playback notice, trying offline cache:', e);
              if (offlineIdsRef.current.has(track.id)) {
                playFromOfflineCache();
              } else {
                setIsPlaying(false);
              }
            });
        }
      }

      // Trigger silent background caching for current + next 2 queue/autoplay songs
      prefetchUpcomingAudio(track, newQueue, nextPoolRef);
    },
    [initAudioContext, prefetchSimilarTracks, prefetchUpcomingAudio, updateProfile]
  );

  const playCustomStream = useCallback(
    (url: string, title?: string, artist?: string) => {
      const customTrack: Track = {
        id: `custom-${Date.now()}`,
        title: title || 'Custom Web Stream',
        artistName: artist || 'Web Audio Source',
        albumName: 'Live Web Stream',
        duration: 0,
        audioUrl: url,
        coverUrl:
          'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=400&q=80',
        source: 'custom',
      };
      playTrack(customTrack);
    },
    [playTrack]
  );

  const playLocalFile = useCallback(
    (file: File) => {
      const objectUrl = URL.createObjectURL(file);
      const fileName = file.name.replace(/\.[^/.]+$/, '');
      const localTrack: Track = {
        id: `local-${Date.now()}`,
        title: fileName,
        artistName: 'Local Audio File',
        albumName: 'Device Library',
        duration: 0,
        audioUrl: objectUrl,
        coverUrl:
          'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=400&q=80',
        source: 'local',
      };
      playTrack(localTrack);
    },
    [playTrack]
  );

  const togglePlay = useCallback(() => {
    const isYt =
      currentTrack?.source === 'youtube' ||
      (currentTrack ? !!extractYouTubeId(currentTrack) : false);

    if (isYt) {
      if (isPlaying) {
        if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
          try {
            ytPlayerRef.current.pauseVideo();
          } catch (e) {}
        }
        if (audioRef.current) {
          audioRef.current.pause();
        }
        setIsPlaying(false);
      } else {
        const ytId = currentTrack ? extractYouTubeId(currentTrack) : null;
        if (audioRef.current) {
          if (audioRef.current.src !== SILENT_AUDIO_URI) {
            audioRef.current.src = SILENT_AUDIO_URI;
          }
          audioRef.current.loop = true;
          audioRef.current.play().catch(() => {});
        }
        if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
          try {
            const currentUrl =
              typeof ytPlayerRef.current.getVideoUrl === 'function'
                ? ytPlayerRef.current.getVideoUrl()
                : '';
            if (ytId && (!currentUrl || !currentUrl.includes(ytId))) {
              ytPlayerRef.current.loadVideoById(ytId);
            }
            ytPlayerRef.current.playVideo();
            setIsPlaying(true);
          } catch (e) {
            console.warn('YT togglePlay notice:', e);
          }
        } else if (ytId) {
          pendingYtVideoIdRef.current = ytId;
          setIsPlaying(true);
        }
      }
      return;
    }

    if (!audioRef.current) return;
    initAudioContext();
    if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      if (!audioRef.current.src && currentTrack && currentTrack.source !== 'youtube') {
        audioRef.current.src = currentTrack.audioUrl;
      }
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch((err) => console.warn('Audio play error:', err));
    }
  }, [isPlaying, currentTrack, initAudioContext]);

  const seek = useCallback(
    (seconds: number) => {
      if (currentTrack?.source === 'youtube') {
        if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
          try {
            ytPlayerRef.current.seekTo(seconds, true);
            setCurrentTime(seconds);
          } catch (e) {}
        }
      } else if (audioRef.current) {
        audioRef.current.currentTime = seconds;
        setCurrentTime(seconds);
      }
    },
    [currentTrack]
  );

  const setVolume = useCallback(
    (val: number) => {
      const clamped = Math.max(0, Math.min(1, val));
      setVolumeState(clamped);
      if (ytPlayerRef.current && typeof ytPlayerRef.current.setVolume === 'function') {
        try {
          ytPlayerRef.current.setVolume(clamped * 100);
        } catch (e) {}
      }
      if (audioRef.current) {
        audioRef.current.volume = clamped;
      }
      if (clamped > 0 && isMuted) {
        setIsMuted(false);
      }
    },
    [isMuted]
  );

  const toggleMute = useCallback(() => {
    if (isMuted) {
      if (ytPlayerRef.current && typeof ytPlayerRef.current.unMute === 'function') {
        try { ytPlayerRef.current.unMute(); } catch (e) {}
      }
      if (audioRef.current) audioRef.current.volume = volume;
      setIsMuted(false);
    } else {
      if (ytPlayerRef.current && typeof ytPlayerRef.current.mute === 'function') {
        try { ytPlayerRef.current.mute(); } catch (e) {}
      }
      if (audioRef.current) audioRef.current.volume = 0;
      setIsMuted(true);
    }
  }, [isMuted, volume]);

  const nextTrack = useCallback(
    async (isManualSkip = false) => {
      // Record skip signal if user manually jumped away early
      const cur = currentTrackRef.current;
      if (isManualSkip && cur && durationRef.current > 0) {
        const ratio = currentTimeRef.current / durationRef.current;
        updateProfile((prev) => recordSkipEvent(prev, cur, ratio));
      }

      const currentQ = queueRef.current;
      const offlineIds = offlineIdsRef.current;
      const currentlyOffline = typeof navigator !== 'undefined' && !navigator.onLine;

      if (currentlyOffline && currentQ.length > 0) {
        // When offline, advance to the next cached track in queue (or offline library)
        for (let offset = 1; offset <= currentQ.length; offset++) {
          const idx = (queueIndexRef.current + offset) % currentQ.length;
          const cand = currentQ[idx];
          if (cand && offlineIds.has(cand.id) && cand.id !== cur?.id) {
            setQueueIndex(idx);
            playTrack(cand);
            return;
          }
        }
        const cachedFallback = offlineEntriesRef.current
          .map((e) => e.track)
          .find((t) => t.id !== cur?.id);
        if (cachedFallback) {
          playTrack(cachedFallback);
          return;
        }
      }

      if (currentQ.length === 0) return;
      let nextIdx = queueIndexRef.current + 1;

      if (isShuffleRef.current) {
        nextIdx = Math.floor(Math.random() * currentQ.length);
      } else if (nextIdx >= currentQ.length) {
        if (repeatModeRef.current === 'all') {
          nextIdx = 0;
        } else if (isAutoplayRef.current) {
          // Step 1: Pick highest-ranked unplayed song from smart autoplay pool
          const pool = autoplayPoolRef.current;
          const currentTitleNorm = normalizeTrackTitle(cur?.title || '');

          let chosenIdx = -1;
          for (let i = 0; i < pool.length; i++) {
            const candNorm = normalizeTrackTitle(pool[i].title);
            if (!candNorm || candNorm !== currentTitleNorm) {
              chosenIdx = i;
              break;
            }
          }

          if (chosenIdx !== -1) {
            const nextT = pool[chosenIdx];
            const remaining = pool.slice(chosenIdx + 1);
            autoplayPoolRef.current = remaining;
            setAutoplayPoolState(remaining);

            setQueue((prev) => [...prev, nextT]);
            setQueueIndex((prev) => prev + 1);
            playTrack(nextT);

            if (remaining.length < 3) {
              prefetchSimilarTracks(nextT);
            }
            return;
          }

          // Step 2: Multi-seed recommendation API fallback
          if (cur) {
            const similar = await fetchSimilarTracks(cur);
            if (similar.length > 0) {
              const [firstT, ...restT] = similar;
              autoplayPoolRef.current = restT;
              setAutoplayPoolState(restT);

              setQueue((prev) => [...prev, firstT]);
              setQueueIndex((prev) => prev + 1);
              playTrack(firstT);
              return;
            }
          }

          setIsPlaying(false);
          return;
        } else {
          setIsPlaying(false);
          return;
        }
      }

      const nextT = currentQ[nextIdx];
      if (nextT) {
        setQueueIndex(nextIdx);
        playTrack(nextT);
      }
    },
    [playTrack, fetchSimilarTracks, prefetchSimilarTracks, updateProfile]
  );

  useEffect(() => {
    nextTrackRef.current = () => {
      nextTrack(false);
    };
  }, [nextTrack]);

  const prevTrack = useCallback(() => {
    if (currentTime > 3) {
      seek(0);
      return;
    }

    if (queue.length === 0) return;
    let prevIdx = queueIndex - 1;
    if (prevIdx < 0) {
      prevIdx = repeatMode === 'all' ? queue.length - 1 : 0;
    }

    const prevT = queue[prevIdx];
    if (prevT) {
      setQueueIndex(prevIdx);
      playTrack(prevT);
    }
  }, [queue, queueIndex, repeatMode, playTrack, seek, currentTime]);

  const toggleRepeat = useCallback(() => {
    setRepeatMode((prev) => {
      if (prev === 'off') return 'all';
      if (prev === 'all') return 'one';
      return 'off';
    });
  }, []);

  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => !prev);
  }, []);

  const addToQueue = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        const updated = [...prev, track];
        if (currentTrackRef.current) {
          prefetchUpcomingAudio(currentTrackRef.current, updated, autoplayPoolRef.current);
        }
        return updated;
      });
    },
    [prefetchUpcomingAudio]
  );

  const removeFromQueue = useCallback((index: number) => {
    setQueue((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearQueue = useCallback(() => {
    if (currentTrack) {
      setQueue([currentTrack]);
      setQueueIndex(0);
    } else {
      setQueue([]);
      setQueueIndex(-1);
    }
  }, [currentTrack]);

  // Cleanup any blob URL on unmount
  useEffect(() => {
    return () => {
      revokeActiveObjectUrl();
    };
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        return;
      }

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowRight':
          e.preventDefault();
          seek(currentTime + 5);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          seek(Math.max(0, currentTime - 5));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setVolume(Math.min(1, volume + 0.1));
          break;
        case 'ArrowDown':
          e.preventDefault();
          setVolume(Math.max(0, volume - 0.1));
          break;
        case 'KeyM':
          e.preventDefault();
          toggleMute();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, seek, currentTime, setVolume, volume, toggleMute]);

  // Media Session API for lock-screen & headphone controls
  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator) || !currentTrack) {
      return;
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artistName,
        album: currentTrack.albumName || 'Calm Music',
        artwork: [
          { src: currentTrack.coverUrl, sizes: '96x96', type: 'image/jpeg' },
          { src: currentTrack.coverUrl, sizes: '128x128', type: 'image/jpeg' },
          { src: currentTrack.coverUrl, sizes: '192x192', type: 'image/jpeg' },
          { src: currentTrack.coverUrl, sizes: '256x256', type: 'image/jpeg' },
          { src: currentTrack.coverUrl, sizes: '384x384', type: 'image/jpeg' },
          { src: currentTrack.coverUrl, sizes: '512x512', type: 'image/jpeg' },
        ],
      });

      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => togglePlay());
      navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
      navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack(true));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined && details.seekTime !== null) {
          seek(details.seekTime);
        }
      });
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const skipTime = details.seekOffset || 10;
        seek(Math.max(0, (audioRef.current?.currentTime || 0) - skipTime));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const skipTime = details.seekOffset || 10;
        seek(Math.min(duration, (audioRef.current?.currentTime || 0) + skipTime));
      });
    } catch (err) {
      console.warn('MediaSession initialization warning:', err);
    }
  }, [currentTrack, isPlaying, duration, togglePlay, prevTrack, nextTrack, seek]);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('mediaSession' in navigator) ||
      !duration ||
      isNaN(duration)
    ) {
      return;
    }
    try {
      if ('setPositionState' in navigator.mediaSession) {
        navigator.mediaSession.setPositionState({
          duration: Math.max(0, duration),
          playbackRate: 1.0,
          position: Math.max(0, Math.min(currentTime, duration)),
        });
      }
    } catch (e) {}
  }, [currentTime, duration]);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        isPlaying,
        currentTime,
        duration,
        volume,
        isMuted,
        repeatMode,
        isShuffle,
        isAutoplay,
        queue,
        queueIndex,
        autoplayPool,
        audioEnergy,
        frequencyData,
        bufferedPercent,
        isOffline,
        offlineTrackIds,
        offlineEntries,
        offlineStorageBytes,
        downloadingTrackIds,
        isTrackCached,
        saveTrackOffline,
        removeTrackOffline,
        clearOfflineCache,
        recentTracks: tasteProfile.recentTracks,
        recommendedTracks,
        recommendationsLoading,
        refreshRecommendations,
        recordLikeSignal,
        recordPlaylistSignal,
        playTrack,
        playCustomStream,
        playLocalFile,
        togglePlay,
        seek,
        setVolume,
        toggleMute,
        toggleRepeat,
        toggleShuffle,
        toggleAutoplay,
        setAutoplayPool,
        nextTrack: () => nextTrack(true),
        prevTrack,
        addToQueue,
        removeFromQueue,
        clearQueue,
      }}
    >
      {/* Persistent HTML5 Audio with preload="auto" for Spotify-like ahead buffering */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        preload="auto"
        onTimeUpdate={() => {
          if (audioRef.current && currentTrack?.source !== 'youtube') {
            setCurrentTime(audioRef.current.currentTime);
          }
        }}
        onProgress={() => {
          const el = audioRef.current;
          if (!el || currentTrack?.source === 'youtube' || !el.duration || isNaN(el.duration)) return;
          if (el.buffered.length > 0) {
            const bufferedEnd = el.buffered.end(el.buffered.length - 1);
            setBufferedPercent(Math.round(Math.min(100, (bufferedEnd / el.duration) * 100)));
          }
        }}
        onDurationChange={() => {
          if (
            audioRef.current &&
            currentTrack?.source !== 'youtube' &&
            !isNaN(audioRef.current.duration)
          ) {
            setDuration(audioRef.current.duration);
          }
        }}
        onEnded={() => {
          if (currentTrack?.source === 'youtube') return;
          if (currentTrack) {
            updateProfile((prev) => recordPlayEvent(prev, currentTrack, { completed: true }));
          }
          if (repeatMode === 'one') {
            if (audioRef.current) {
              audioRef.current.currentTime = 0;
              audioRef.current.play().catch(() => {});
            }
          } else {
            nextTrack(false);
          }
        }}
        onError={() => {
          // If network dropped mid-stream and we have a cached copy, switch to it seamlessly
          const cur = currentTrackRef.current;
          if (!cur || cur.source === 'youtube' || activeObjectUrlRef.current) return;
          if (offlineIdsRef.current.has(cur.id)) {
            getCachedAudioObjectUrl(cur).then((cachedUrl) => {
              if (!cachedUrl || currentTrackRef.current?.id !== cur.id || !audioRef.current) {
                if (cachedUrl) URL.revokeObjectURL(cachedUrl);
                return;
              }
              activeObjectUrlRef.current = cachedUrl;
              audioRef.current.src = cachedUrl;
              audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
            });
          }
        }}
      />

      {/* Active YouTube IFrame Player (minimal footprint to prevent OS background culling) */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: 1,
          height: 1,
          pointerEvents: 'none',
          opacity: 0.001,
          overflow: 'hidden',
          zIndex: -999,
        }}
        aria-hidden="true"
      >
        <div id="calm-yt-player" style={{ width: '100%', height: '100%' }} />
      </div>

      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (!context) {
    throw new Error('usePlayer must be used within a PlayerProvider');
  }
  return context;
}
