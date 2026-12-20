"use client";

import React, { useState, useEffect } from 'react';
import { usePlayer } from '@/context/PlayerContext';
import { usePlaylist } from '@/context/PlaylistContext';
import { Track } from '@/types';
import { formatTime } from '@/lib/utils';
import { isCacheableTrack } from '@/lib/offlineCache';
import Image from 'next/image';
import {
  Search as SearchIcon,
  Play,
  Pause,
  Plus,
  Heart,
  Loader2,
  Check,
  X,
  Download,
  CheckCircle2,
  ListPlus,
} from 'lucide-react';
import AudioVisualizerBars from '@/components/visuals/AudioVisualizerBars';

const QUICK_MOOD_TAGS = [
  { label: 'Chill Lo-Fi', tag: 'chillout+relax' },
  { label: 'Ambient Focus', tag: 'ambient' },
  { label: 'Gentle Rain', tag: 'rain+nature' },
  { label: 'Deep Meditation', tag: 'meditation' },
  { label: 'Nocturnal Piano', tag: 'piano+calm' },
  { label: 'Downtempo', tag: 'downtempo' },
];

export default function SearchPage() {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    addToQueue,
    isOffline,
    offlineEntries,
    isTrackCached,
    downloadingTrackIds,
    saveTrackOffline,
    removeTrackOffline,
    recordLikeSignal,
  } = usePlayer();
  const { openAddToPlaylistModal } = usePlaylist();

  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState('chillout+relax');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [addedTrackId, setAddedTrackId] = useState<string | null>(null);
  const [likedTrackIds, setLikedTrackIds] = useState<Set<string>>(new Set());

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
    if (willLike) nextSet.add(track.id);
    else nextSet.delete(track.id);
    setLikedTrackIds(nextSet);
    recordLikeSignal(track, willLike);
    try {
      localStorage.setItem('calm_music_likes', JSON.stringify(Array.from(nextSet)));
    } catch {}
  };

  useEffect(() => {
    if (isOffline) {
      const q = query.trim().toLowerCase();
      const cached = offlineEntries.map((e) => e.track);
      setTracks(
        q
          ? cached.filter(
              (t) =>
                t.title.toLowerCase().includes(q) ||
                t.artistName.toLowerCase().includes(q)
            )
          : cached
      );
      setLoading(false);
      return;
    }

    const handler = setTimeout(() => {
      fetchTracks(query, activeTag);
    }, 280);

    return () => clearTimeout(handler);
  }, [query, activeTag, isOffline, offlineEntries]);

  const fetchTracks = async (searchQuery: string, tag: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      else if (tag) params.set('tag', tag);

      const res = await fetch(`/api/music/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setTracks(data.tracks || []);
      }
    } catch (err) {
      console.error('Failed to load tracks:', err);
    } finally {
      setLoading(false);
    }
  };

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

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Search
        </h1>
        <p className="text-xs sm:text-sm text-[#9ca3af] mt-1">
          {isOffline
            ? 'Offline mode — searching your cached audio tracks.'
            : 'Find calm soundscapes, artists, or playlists.'}
        </p>

        {/* Search Input */}
        <div className="mt-4 relative max-w-xl">
          <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9ca3af]" />
          <input
            id="search-page-input"
            name="search"
            type="text"
            aria-label="What do you want to listen to?"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value) setActiveTag('');
            }}
            placeholder="What do you want to listen to?"
            className="w-full pl-11 pr-11 py-3 rounded-full bg-[#171a21] hover:bg-[#1e222b] focus:bg-[#1e222b] text-white placeholder-[#6b7280] text-sm border border-white/[0.06] focus:border-[#52b788]/50 focus:outline-none transition-colors"
          />
          {loading ? (
            <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#52b788] animate-spin" />
          ) : query ? (
            <button
              onClick={() => {
                setQuery('');
                setActiveTag('chillout+relax');
              }}
              className="absolute right-4 top-1/2 -translate-y-1/2 p-0.5 text-[#9ca3af] hover:text-white"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        {/* Category Pills */}
        {!isOffline && (
          <div className="flex items-center gap-2 mt-4 overflow-x-auto pb-1 scrollbar-none">
            {QUICK_MOOD_TAGS.map((item) => {
              const isTagActive = activeTag === item.tag && !query;
              return (
                <button
                  key={item.tag}
                  onClick={() => {
                    setQuery('');
                    setActiveTag(item.tag);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                    isTagActive
                      ? 'bg-[#52b788] text-[#08120c] font-semibold'
                      : 'bg-[#171a21] text-[#d1d5db] hover:bg-[#222631] border border-white/[0.05]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Results */}
      {loading && tracks.length === 0 ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-[#14161b] animate-pulse" />
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div className="text-center py-16 rounded-2xl bg-[#14161b] border border-white/[0.06] max-w-md mx-auto">
          <p className="text-sm font-semibold text-white">No tracks found</p>
          <p className="text-xs text-[#9ca3af] mt-1">
            Try searching for another artist or vibe.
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
                onClick={() => playTrack(track, tracks)}
                className={`group flex items-center justify-between gap-3 px-3 sm:px-4 py-2.5 cursor-pointer transition-colors ${
                  isCurrent ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="relative w-11 h-11 rounded-lg overflow-hidden flex-shrink-0 bg-[#1e222b]">
                    <Image
                      src={track.coverUrl}
                      alt={track.title}
                      fill
                      sizes="44px"
                      className="object-cover"
                    />
                    <div
                      className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity ${
                        isCurrent && isPlaying
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {isCurrent && isPlaying ? (
                        <Pause className="w-4 h-4 text-white fill-white" />
                      ) : (
                        <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3
                        className={`text-sm font-medium truncate ${
                          isCurrent ? 'text-[#74d3a4]' : 'text-white'
                        }`}
                      >
                        {track.title}
                      </h3>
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
                    title={isLiked ? 'Unlike' : 'Like'}
                    className={`p-2 rounded-lg transition-colors ${
                      isLiked
                        ? 'text-[#52b788]'
                        : 'text-[#9ca3af] hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openAddToPlaylistModal(track);
                    }}
                    title="Add to playlist"
                    className="p-2 rounded-lg text-[#9ca3af] hover:text-white hover:bg-white/[0.08] hidden sm:inline-flex"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>

                  <button
                    onClick={(e) => handleAddToQueue(track, e)}
                    title="Add to queue"
                    className="p-2 rounded-lg text-[#9ca3af] hover:text-white hover:bg-white/[0.08]"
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
    </div>
  );
}
