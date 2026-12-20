"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { usePlayer } from '@/context/PlayerContext';
import { usePlaylist } from '@/context/PlaylistContext';
import { Track } from '@/types';
import { formatTime, normalizeTrackTitle } from '@/lib/utils';
import { formatBytes, isCacheableTrack } from '@/lib/offlineCache';
import { getTimeOfDayVibe } from '@/lib/recommendations';
import AudioVisualizerBars from '@/components/visuals/AudioVisualizerBars';
import TrackCover from '@/components/ui/TrackCover';
import {
  Search as SearchIcon,
  Play,
  Pause,
  Plus,
  Heart,
  Check,
  Loader2,
  X,
  ListPlus,
  Download,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  Clock,
  WifiOff,
} from 'lucide-react';

const CALM_COLLECTIONS = [
  {
    id: 'lofi-focus',
    title: 'Lo-Fi Focus',
    subtitle: 'Soft beats for coding & study',
    query: 'chill lofi study beats',
    accent: 'from-[#1f3b31] to-[#111519]',
  },
  {
    id: 'rain-piano',
    title: 'Rain & Piano',
    subtitle: 'Gentle keys over soft rain',
    query: 'gentle rain piano calm',
    accent: 'from-[#1e2f3d] to-[#111519]',
  },
  {
    id: 'hindi-unplugged',
    title: 'Hindi Unplugged',
    subtitle: 'Warm acoustic late-evening songs',
    query: 'hindi acoustic unplugged chill',
    accent: 'from-[#3a2626] to-[#111519]',
  },
  {
    id: 'midnight-ambient',
    title: 'Midnight Ambient',
    subtitle: 'Peaceful nocturnal soundscapes',
    query: 'ambient night sleep relaxing',
    accent: 'from-[#26233b] to-[#111519]',
  },
  {
    id: 'acoustic-morning',
    title: 'Acoustic Mornings',
    subtitle: 'Light guitar & serene starts',
    query: 'calm acoustic guitar morning',
    accent: 'from-[#332c1d] to-[#111519]',
  },
  {
    id: 'deep-meditation',
    title: 'Deep Stillness',
    subtitle: 'Breathe, slow down, unwind',
    query: 'meditation flute calm zen',
    accent: 'from-[#1b332d] to-[#111519]',
  },
];

export default function HeroSection() {
  const { data: session } = useSession();
  const {
    currentTrack,
    isPlaying,
    playTrack,
    addToQueue,
    togglePlay,
    isOffline,
    offlineEntries,
    offlineStorageBytes,
    downloadingTrackIds,
    isTrackCached,
    saveTrackOffline,
    removeTrackOffline,
    recentTracks,
    recommendedTracks,
    recommendationsLoading,
    refreshRecommendations,
    recordLikeSignal,
  } = usePlayer();
  const { openAddToPlaylistModal } = usePlaylist();

  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [addedTrackId, setAddedTrackId] = useState<string | null>(null);
  const [likedTrackIds, setLikedTrackIds] = useState<Set<string>>(new Set());

  const timeVibe = useMemo(() => getTimeOfDayVibe(), []);
  const firstName = session?.user?.name?.split(' ')[0];

  useEffect(() => {
    try {
      const stored = localStorage.getItem('calm_music_likes');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) setLikedTrackIds(new Set(parsed));
      }
    } catch {}
  }, []);

  const toggleLike = (track: Track, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextSet = new Set(likedTrackIds);
    const willLike = !nextSet.has(track.id);
    if (willLike) {
      nextSet.add(track.id);
    } else {
      nextSet.delete(track.id);
    }
    setLikedTrackIds(nextSet);
    recordLikeSignal(track, willLike);
    try {
      localStorage.setItem('calm_music_likes', JSON.stringify(Array.from(nextSet)));
    } catch {}
  };

  // Debounced live search (filters cached tracks when offline!)
  useEffect(() => {
    if (!query.trim()) {
      setTracks([]);
      setLoading(false);
      return;
    }

    if (isOffline) {
      const q = query.trim().toLowerCase();
      const hits = offlineEntries
        .map((e) => e.track)
        .filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artistName.toLowerCase().includes(q) ||
            (t.albumName && t.albumName.toLowerCase().includes(q))
        );
      setTracks(hits);
      setLoading(false);
      return;
    }

    const handler = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ q: query.trim() });
        const res = await fetch(`/api/music/search?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setTracks(data.tracks || []);
        }
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => clearTimeout(handler);
  }, [query, isOffline, offlineEntries]);

  const handleAddToQueue = (track: Track, e: React.MouseEvent) => {
    e.stopPropagation();
    addToQueue(track);
    setAddedTrackId(track.id);
    setTimeout(() => setAddedTrackId(null), 1200);
  };

  const handleOfflineClick = async (track: Track, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isTrackCached(track.id)) {
      await removeTrackOffline(track.id);
    } else {
      await saveTrackOffline(track);
    }
  };

  const handlePlayFromList = (track: Track, list: Track[]) => {
    if (currentTrack?.id === track.id) {
      togglePlay();
      return;
    }
    const currentNorm = normalizeTrackTitle(track.title);
    const distinctSiblings = list.filter((t) => {
      if (t.id === track.id) return false;
      const candNorm = normalizeTrackTitle(t.title);
      return candNorm.length === 0 || candNorm !== currentNorm;
    });
    playTrack(track, undefined, distinctSiblings);
  };

  const offlineTracks = offlineEntries.map((e) => e.track);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-8 space-y-9">
      {/* --------------------------------------------------------------- */}
      {/* TOP BAR: Greeting + Inline Search                               */}
      {/* --------------------------------------------------------------- */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {firstName ? `${timeVibe.greeting}, ${firstName}` : timeVibe.greeting}
          </h1>
          <p className="text-xs sm:text-sm text-[#9ca3af] mt-1">
            {isOffline
              ? 'Offline mode active — playing from your saved tracks.'
              : `${timeVibe.moodLabel} • Smart radio adapts as you listen.`}
          </p>
        </div>

        {/* Clean Spotify-style search bar */}
        <div className="relative w-full md:w-80 lg:w-96 flex-shrink-0">
          <SearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9ca3af]" />
          <input
            id="home-search-input"
            name="search"
            type="text"
            aria-label="Search songs, artists, or moods"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isOffline
                ? 'Search saved offline tracks...'
                : 'Search songs, artists, or moods...'
            }
            className="w-full pl-10 pr-10 py-2.5 rounded-full bg-[#171a21] hover:bg-[#1e222b] focus:bg-[#1e222b] text-white placeholder-[#6b7280] text-sm border border-white/[0.06] focus:border-[#52b788]/50 focus:outline-none transition-colors"
          />
          {loading ? (
            <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#52b788] animate-spin" />
          ) : query ? (
            <button
              onClick={() => {
                setQuery('');
                setTracks([]);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#9ca3af] hover:text-white"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>
      </section>

      {/* --------------------------------------------------------------- */}
      {/* ACTIVE SEARCH RESULTS                                           */}
      {/* --------------------------------------------------------------- */}
      {query && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              Results for &ldquo;{query}&rdquo;
            </h2>
            <button
              onClick={() => {
                setQuery('');
                setTracks([]);
              }}
              className="text-xs text-[#9ca3af] hover:text-white"
            >
              Clear
            </button>
          </div>

          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-16 rounded-xl bg-[#14161b] animate-pulse border border-white/[0.04]"
                />
              ))}
            </div>
          ) : tracks.length === 0 ? (
            <div className="py-12 text-center rounded-2xl bg-[#14161b] border border-white/[0.06]">
              <p className="text-sm text-white font-medium">No tracks found</p>
              <p className="text-xs text-[#9ca3af] mt-1">
                {isOffline
                  ? 'You are offline. Only cached tracks are searchable right now.'
                  : 'Try another title, artist, or mood keyword.'}
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#121419] border border-white/[0.06] divide-y divide-white/[0.04] overflow-hidden">
              {tracks.map((track) => {
                const isCurrent = currentTrack?.id === track.id;
                const isLiked = likedTrackIds.has(track.id);
                const cached = isTrackCached(track.id);
                const downloading = downloadingTrackIds.has(track.id);
                const canCache = isCacheableTrack(track);

                return (
                  <div
                    key={track.id}
                    onClick={() => handlePlayFromList(track, tracks)}
                    className={`group flex items-center justify-between gap-3 px-3 sm:px-4 py-2.5 cursor-pointer transition-colors ${
                      isCurrent ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="relative w-11 h-11 rounded-lg overflow-hidden flex-shrink-0 bg-[#1e222b]">
                        <TrackCover src={track.coverUrl} alt={track.title} sizes="44px" />
                        <div
                          className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity ${
                            isCurrent && isPlaying
                              ? 'opacity-100'
                              : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          {isCurrent && isPlaying ? (
                            <Pause className="w-4 h-4 fill-white text-white" />
                          ) : (
                            <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                          )}
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4
                            className={`text-sm font-medium truncate ${
                              isCurrent ? 'text-[#74d3a4]' : 'text-white'
                            }`}
                          >
                            {track.title}
                          </h4>
                          {cached && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#52b788] flex-shrink-0" />
                          )}
                          {isCurrent && isPlaying && (
                            <AudioVisualizerBars barCount={4} height={12} compact />
                          )}
                        </div>
                        <p className="text-xs text-[#9ca3af] truncate mt-0.5">
                          {track.artistName}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-shrink-0">
                      <span className="text-xs font-mono text-[#6b7280] hidden sm:inline mr-2">
                        {formatTime(track.duration)}
                      </span>

                      <button
                        onClick={(e) => handleOfflineClick(track, e)}
                        title={
                          cached
                            ? 'Saved offline (click to remove)'
                            : canCache
                            ? 'Save offline'
                            : 'YouTube streams cannot be saved offline'
                        }
                        className={`p-2 rounded-lg transition-colors ${
                          cached
                            ? 'text-[#52b788]'
                            : canCache
                            ? 'text-[#9ca3af] hover:text-white hover:bg-white/[0.08]'
                            : 'text-[#4b5563] cursor-not-allowed'
                        }`}
                      >
                        {downloading ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#52b788]" />
                        ) : cached ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        onClick={(e) => toggleLike(track, e)}
                        className={`p-2 rounded-lg transition-colors ${
                          isLiked
                            ? 'text-[#52b788]'
                            : 'text-[#9ca3af] hover:text-white hover:bg-white/[0.08]'
                        }`}
                        title={isLiked ? 'Remove like' : 'Like'}
                      >
                        <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openAddToPlaylistModal(track);
                        }}
                        className="p-2 rounded-lg text-[#9ca3af] hover:text-white hover:bg-white/[0.08] hidden sm:inline-flex"
                        title="Add to playlist"
                      >
                        <ListPlus className="w-4 h-4" />
                      </button>

                      <button
                        onClick={(e) => handleAddToQueue(track, e)}
                        className="p-2 rounded-lg text-[#9ca3af] hover:text-white hover:bg-white/[0.08]"
                        title="Add to queue"
                      >
                        {addedTrackId === track.id ? (
                          <Check className="w-4 h-4 text-[#52b788]" />
                        ) : (
                          <Plus className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* --------------------------------------------------------------- */}
      {/* IDLE SPOTIFY-STYLE HOME FEED                                    */}
      {/* --------------------------------------------------------------- */}
      {!query && (
        <>
          {/* Quick Picks Grid (2x3 Spotify-style tiles) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {CALM_COLLECTIONS.map((col) => (
              <button
                key={col.id}
                onClick={() => setQuery(col.query)}
                className="group flex items-center gap-3 pr-3 rounded-xl bg-[#161920] hover:bg-[#1f232d] border border-white/[0.05] overflow-hidden text-left transition-colors"
              >
                <div
                  className={`w-14 h-14 flex-shrink-0 bg-gradient-to-br ${col.accent} flex items-center justify-center`}
                >
                  <Sparkles className="w-4 h-4 text-[#74d3a4]/80" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">
                    {col.title}
                  </p>
                  <p className="text-[11px] text-[#9ca3af] truncate">
                    {col.subtitle}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-full bg-[#52b788] text-[#08120c] flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all shadow-md flex-shrink-0">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </div>
              </button>
            ))}
          </section>

          {/* Made For You (Smart Recommendations) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <span>Made for you</span>
                </h2>
                <p className="text-xs text-[#9ca3af] mt-0.5">
                  Personalized from your listening habits, likes & skips
                </p>
              </div>
              <button
                onClick={() => refreshRecommendations(currentTrack)}
                disabled={recommendationsLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-[#d1d5db] transition-colors disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${recommendationsLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
              {recommendedTracks.slice(0, 10).map((track) => {
                const isCurrent = currentTrack?.id === track.id;
                const cached = isTrackCached(track.id);
                const downloading = downloadingTrackIds.has(track.id);
                const canCache = isCacheableTrack(track);

                return (
                  <div
                    key={track.id}
                    onClick={() => handlePlayFromList(track, recommendedTracks)}
                    className="group p-3 rounded-2xl bg-[#14161b] hover:bg-[#1c1f27] border border-white/[0.05] cursor-pointer transition-colors flex flex-col"
                  >
                    <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-[#1e222b] mb-3">
                      <TrackCover
                        src={track.coverUrl}
                        alt={track.title}
                        sizes="(max-width: 640px) 45vw, 220px"
                        className="group-hover:scale-[1.03] transition-transform duration-300"
                      />

                      {/* Floating Play button */}
                      <div
                        className={`absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[#52b788] text-[#08120c] flex items-center justify-center shadow-lg transition-all ${
                          isCurrent && isPlaying
                            ? 'opacity-100 translate-y-0'
                            : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
                        }`}
                      >
                        {isCurrent && isPlaying ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </div>

                      {/* Offline badge */}
                      {cached && (
                        <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded-full bg-black/70 backdrop-blur-md text-[10px] text-[#74d3a4] flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Offline</span>
                        </div>
                      )}
                    </div>

                    <h3
                      className={`text-sm font-semibold truncate ${
                        isCurrent ? 'text-[#74d3a4]' : 'text-white'
                      }`}
                    >
                      {track.title}
                    </h3>
                    <p className="text-xs text-[#9ca3af] truncate mt-0.5">
                      {track.artistName}
                    </p>

                    <div className="mt-2 pt-2 border-t border-white/[0.04] flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[#74d3a4]/90 truncate">
                        {track.reason || timeVibe.moodLabel}
                      </span>
                      {canCache && (
                        <button
                          onClick={(e) => handleOfflineClick(track, e)}
                          title={cached ? 'Saved offline' : 'Download offline'}
                          className="p-1 text-[#9ca3af] hover:text-white flex-shrink-0"
                        >
                          {downloading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#52b788]" />
                          ) : cached ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#52b788]" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Saved Offline Section */}
          {offlineTracks.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-[#52b788]" />
                  <h2 className="text-lg font-bold text-white">Ready offline</h2>
                  <span className="text-xs font-mono text-[#9ca3af]">
                    {offlineTracks.length} • {formatBytes(offlineStorageBytes)}
                  </span>
                </div>
                <Link
                  href="/library?tab=offline"
                  className="text-xs font-medium text-[#9ca3af] hover:text-white"
                >
                  Manage
                </Link>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none">
                {offlineTracks.slice(0, 8).map((track) => (
                  <button
                    key={track.id}
                    onClick={() => playTrack(track, offlineTracks)}
                    className="w-40 flex-shrink-0 p-2.5 rounded-2xl bg-[#14161b] hover:bg-[#1c1f27] border border-white/[0.05] text-left transition-colors"
                  >
                    <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-[#1e222b] mb-2">
                      <TrackCover src={track.coverUrl} alt={track.title} sizes="160px" />
                    </div>
                    <p className="text-xs font-semibold text-white truncate">
                      {track.title}
                    </p>
                    <p className="text-[11px] text-[#9ca3af] truncate mt-0.5">
                      {track.artistName}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Recently Played Section */}
          {recentTracks.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#9ca3af]" />
                <h2 className="text-lg font-bold text-white">Jump back in</h2>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none">
                {recentTracks.slice(0, 8).map((track) => (
                  <button
                    key={track.id}
                    onClick={() => handlePlayFromList(track, recentTracks)}
                    className="w-40 flex-shrink-0 p-2.5 rounded-2xl bg-[#14161b] hover:bg-[#1c1f27] border border-white/[0.05] text-left transition-colors"
                  >
                    <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-[#1e222b] mb-2">
                      <TrackCover src={track.coverUrl} alt={track.title} sizes="160px" />
                    </div>
                    <p className="text-xs font-semibold text-white truncate">
                      {track.title}
                    </p>
                    <p className="text-[11px] text-[#9ca3af] truncate mt-0.5">
                      {track.artistName}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
