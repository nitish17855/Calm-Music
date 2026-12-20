"use client";

import React, { useState, useEffect } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { usePlayer } from '@/context/PlayerContext';
import { usePlaylist } from '@/context/PlaylistContext';
import { Track } from '@/types';
import { formatTime } from '@/lib/utils';
import { formatBytes, MAX_OFFLINE_BYTES, MAX_OFFLINE_TRACKS } from '@/lib/offlineCache';
import Image from 'next/image';
import Link from 'next/link';
import {
  Heart,
  ListMusic,
  Plus,
  Play,
  Pause,
  Trash2,
  FolderHeart,
  ChevronDown,
  ChevronUp,
  X,
  Search,
  Download,
  HardDrive,
  CheckCircle2,
} from 'lucide-react';

type LibraryTab = 'playlists' | 'likes' | 'offline';

export default function LibraryPage() {
  const { data: session, status } = useSession();
  const {
    currentTrack,
    isPlaying,
    playTrack,
    offlineEntries,
    offlineStorageBytes,
    removeTrackOffline,
    clearOfflineCache,
  } = usePlayer();
  const {
    playlists,
    createPlaylist,
    deletePlaylist,
    playPlaylist,
    removeTrackFromPlaylist,
  } = usePlaylist();

  const [activeTab, setActiveTab] = useState<LibraryTab>('playlists');
  const [likedTracks, setLikedTracks] = useState<Track[]>([]);
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam === 'likes') setActiveTab('likes');
      else if (tabParam === 'offline') setActiveTab('offline');
      else if (tabParam === 'playlists') setActiveTab('playlists');
    }
  }, []);

  useEffect(() => {
    if (status === 'authenticated') {
      fetchLikes();
    }
  }, [status]);

  const fetchLikes = async () => {
    try {
      const likesRes = await fetch('/api/likes');
      if (likesRes.ok) {
        const likesData = await likesRes.json();
        setLikedTracks(
          (likesData.likedTracks || []).map((t: any) => ({
            id: t.trackId,
            title: t.title,
            artistName: t.artistName,
            albumName: t.albumName,
            duration: t.duration,
            audioUrl: t.audioUrl,
            coverUrl: t.coverUrl,
            source: t.source,
          }))
        );
      }
    } catch (err) {
      console.warn('Failed to load server likes:', err);
    }
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    setIsSubmitting(true);
    try {
      const created = createPlaylist(newPlaylistName.trim(), newPlaylistDesc.trim());
      setNewPlaylistName('');
      setNewPlaylistDesc('');
      setIsModalOpen(false);
      setExpandedPlaylistId(created.id);
    } finally {
      setIsSubmitting(false);
    }
  };

  const storagePercent = Math.min(100, Math.round((offlineStorageBytes / MAX_OFFLINE_BYTES) * 100));
  const offlineTracks = offlineEntries.map((e) => e.track);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Your Library
          </h1>
          <p className="text-xs sm:text-sm text-[#9ca3af] mt-1">
            Playlists, liked songs, and tracks saved for offline listening.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold bg-[#52b788] hover:bg-[#64c898] text-[#08120c] transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>New Playlist</span>
        </button>
      </div>

      {/* Account Card */}
      {status === 'authenticated' && session?.user ? (
        <div className="p-4 rounded-2xl bg-[#14161b] border border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#52b788]/20 text-[#74d3a4] font-bold flex items-center justify-center text-sm">
              {(session.user.name || session.user.email || 'U')[0].toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-semibold text-white">
                {session.user.name || session.user.email}
              </p>
              <p className="text-xs text-[#9ca3af]">
                {session.user.email} • Permanent session active
              </p>
            </div>
          </div>
          <button
            onClick={() => signOut({ callbackUrl: '/' })}
            className="text-xs text-[#9ca3af] hover:text-rose-400 px-3 py-1.5 rounded-lg hover:bg-rose-500/10 transition-colors self-start sm:self-auto"
          >
            Sign Out
          </button>
        </div>
      ) : status === 'unauthenticated' ? (
        <div className="p-4 rounded-2xl bg-[#14161b] border border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#d1d5db]">
          <span>Your playlists and offline downloads are saved right on this device.</span>
          <Link
            href="/login"
            className="text-[#74d3a4] hover:underline font-semibold flex-shrink-0"
          >
            Sign in to sync →
          </Link>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3 overflow-x-auto scrollbar-none">
        {(
          [
            { id: 'playlists', label: 'Playlists', count: playlists.length, icon: ListMusic },
            { id: 'likes', label: 'Liked Songs', count: likedTracks.length, icon: Heart },
            { id: 'offline', label: 'Offline', count: offlineEntries.length, icon: Download },
          ] as const
        ).map(({ id, label, count, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === id
                ? 'bg-[#52b788] text-[#08120c] font-semibold'
                : 'bg-[#171a21] text-[#d1d5db] hover:bg-[#20242e]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
            <span className="font-mono text-[10px] opacity-80">{count}</span>
          </button>
        ))}
      </div>

      {/* Playlists Tab */}
      {activeTab === 'playlists' && (
        playlists.length === 0 ? (
          <div className="text-center py-16 rounded-2xl bg-[#14161b] border border-white/[0.06] max-w-md mx-auto p-6">
            <ListMusic className="w-10 h-10 text-[#6b7280] mx-auto mb-3" />
            <h3 className="text-base font-semibold text-white">No playlists yet</h3>
            <p className="text-xs text-[#9ca3af] mt-1">
              Create calm mixes for coding, studying, or late-night unwinding.
            </p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#52b788] text-[#08120c]"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Playlist
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {playlists.map((playlist) => {
              const isExpanded = expandedPlaylistId === playlist.id;
              const hasTracks = playlist.tracks.length > 0;

              return (
                <div
                  key={playlist.id}
                  className="p-4 rounded-2xl bg-[#14161b] border border-white/[0.06] flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-video w-full rounded-xl overflow-hidden mb-3 bg-[#1e222b] group">
                      <Image
                        src={
                          playlist.coverUrl ||
                          'https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=400&q=80'
                        }
                        alt={playlist.name}
                        fill
                        sizes="(max-width: 768px) 100vw, 350px"
                        className="object-cover"
                      />
                      {hasTracks && (
                        <button
                          onClick={() => playPlaylist(playlist.id)}
                          className="absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[#52b788] text-[#08120c] flex items-center justify-center shadow-lg hover:scale-105 transition-transform"
                          title="Play playlist"
                        >
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </button>
                      )}
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/65 text-[10px] font-mono text-white">
                        {playlist.tracks.length} {playlist.tracks.length === 1 ? 'song' : 'songs'}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-white truncate">
                      {playlist.name}
                    </h3>
                    {playlist.description && (
                      <p className="text-xs text-[#9ca3af] mt-0.5 line-clamp-2">
                        {playlist.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/[0.06]">
                    <div className="flex items-center justify-between text-xs">
                      {hasTracks ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => playPlaylist(playlist.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#52b788] text-[#08120c]"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            Play
                          </button>
                          <button
                            onClick={() => setExpandedPlaylistId(isExpanded ? null : playlist.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[#d1d5db] hover:bg-white/[0.06]"
                          >
                            Tracks
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <Link
                          href="/search"
                          className="inline-flex items-center gap-1 text-xs text-[#9ca3af] hover:text-white"
                        >
                          <Search className="w-3 h-3" />
                          Add songs
                        </Link>
                      )}

                      <button
                        onClick={() => deletePlaylist(playlist.id)}
                        className="p-1.5 rounded-lg text-[#6b7280] hover:text-rose-400 hover:bg-rose-500/10"
                        title="Delete playlist"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {isExpanded && hasTracks && (
                      <div className="mt-3 pt-3 border-t border-white/[0.06] space-y-1 max-h-48 overflow-y-auto pr-1">
                        {playlist.tracks.map((track, idx) => (
                          <div
                            key={`${track.id}-${idx}`}
                            onClick={() => playPlaylist(playlist.id, idx)}
                            className="flex items-center justify-between p-2 rounded-lg text-xs cursor-pointer hover:bg-white/[0.05]"
                          >
                            <div className="min-w-0 flex-1 pr-2">
                              <p className="truncate text-white font-medium">{track.title}</p>
                              <p className="truncate text-[10px] text-[#9ca3af]">
                                {track.artistName}
                              </p>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                removeTrackFromPlaylist(playlist.id, track.id);
                              }}
                              className="p-1 text-[#6b7280] hover:text-rose-400"
                              title="Remove"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Liked Songs Tab */}
      {activeTab === 'likes' && (
        likedTracks.length === 0 ? (
          <div className="text-center py-16 rounded-2xl bg-[#14161b] border border-white/[0.06] max-w-md mx-auto p-6">
            <FolderHeart className="w-10 h-10 text-[#6b7280] mx-auto mb-3" />
            <h3 className="text-base font-semibold text-white">No liked songs yet</h3>
            <p className="text-xs text-[#9ca3af] mt-1">
              Tap the heart icon on any track to save it here.
            </p>
            <Link
              href="/search"
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium bg-white/[0.08] text-white"
            >
              <Search className="w-3.5 h-3.5" />
              Browse Music
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              onClick={() => playTrack(likedTracks[0], likedTracks)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#52b788] text-[#08120c] text-xs font-semibold"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play All Liked
            </button>

            <div className="rounded-2xl bg-[#121419] border border-white/[0.06] divide-y divide-white/[0.04] overflow-hidden">
              {likedTracks.map((track, idx) => {
                const isCurrent = currentTrack?.id === track.id;
                return (
                  <div
                    key={`${track.id}-${idx}`}
                    onClick={() => playTrack(track, likedTracks)}
                    className={`flex items-center justify-between px-4 py-2.5 cursor-pointer ${
                      isCurrent ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-[#1e222b] flex-shrink-0">
                        <Image
                          src={track.coverUrl}
                          alt={track.title}
                          fill
                          sizes="40px"
                          className="object-cover"
                        />
                        {isCurrent && isPlaying && (
                          <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                            <Pause className="w-4 h-4 fill-white text-white" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-white truncate">{track.title}</p>
                        <p className="text-xs text-[#9ca3af] truncate">{track.artistName}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className="text-xs font-mono text-[#6b7280]">
                        {formatTime(track.duration)}
                      </span>
                      <Heart className="w-4 h-4 fill-[#52b788] text-[#52b788]" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}

      {/* Offline Downloads Tab */}
      {activeTab === 'offline' && (
        <div className="space-y-4">
          {/* Storage Usage Card */}
          <div className="p-4 rounded-2xl bg-[#14161b] border border-white/[0.06] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <HardDrive className="w-4 h-4 text-[#52b788]" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    Offline Storage • {formatBytes(offlineStorageBytes)} / {formatBytes(MAX_OFFLINE_BYTES)}
                  </p>
                  <p className="text-[11px] text-[#9ca3af]">
                    {offlineEntries.length} of {MAX_OFFLINE_TRACKS} tracks saved • Upcoming direct-audio songs auto-cache as you listen
                  </p>
                </div>
              </div>

              {offlineEntries.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => playTrack(offlineTracks[0], offlineTracks)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#52b788] text-[#08120c] text-xs font-semibold"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Play All
                  </button>
                  <button
                    onClick={clearOfflineCache}
                    className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-rose-500/15 text-xs text-[#d1d5db] hover:text-rose-300 transition-colors"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </div>

            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#52b788] transition-all duration-300"
                style={{ width: `${storagePercent}%` }}
              />
            </div>
            <p className="text-[11px] text-[#6b7280]">
              Note: Direct audio streams (Saavn, Jamendo, Audius) cache cleanly for offline use. Embedded YouTube streams cannot be stored offline by browsers.
            </p>
          </div>

          {offlineEntries.length === 0 ? (
            <div className="text-center py-14 rounded-2xl bg-[#14161b] border border-white/[0.06] max-w-md mx-auto p-6">
              <Download className="w-9 h-9 text-[#6b7280] mx-auto mb-3" />
              <h3 className="text-base font-semibold text-white">No offline tracks yet</h3>
              <p className="text-xs text-[#9ca3af] mt-1">
                Play any direct-audio song to auto-cache it, or tap the download icon.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#121419] border border-white/[0.06] divide-y divide-white/[0.04] overflow-hidden">
              {offlineEntries.map(({ track, bytes }) => {
                const isCurrent = currentTrack?.id === track.id;
                return (
                  <div
                    key={track.id}
                    onClick={() => playTrack(track, offlineTracks)}
                    className={`flex items-center justify-between gap-3 px-4 py-2.5 cursor-pointer ${
                      isCurrent ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-[#1e222b] flex-shrink-0">
                        <Image
                          src={track.coverUrl}
                          alt={track.title}
                          fill
                          sizes="40px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-medium text-white truncate">{track.title}</p>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#52b788] flex-shrink-0" />
                        </div>
                        <p className="text-xs text-[#9ca3af] truncate">{track.artistName}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className="text-[11px] font-mono text-[#6b7280] hidden sm:inline">
                        {formatBytes(bytes)}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeTrackOffline(track.id);
                        }}
                        className="p-1.5 rounded-lg text-[#6b7280] hover:text-rose-400 hover:bg-rose-500/10"
                        title="Remove offline copy"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create Playlist Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="rounded-2xl p-6 w-full max-w-md border border-white/[0.08] shadow-2xl bg-[#14161b] text-white">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.06]">
              <h3 className="text-base font-bold text-white">Create Playlist</h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-[#9ca3af] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePlaylist} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#d1d5db] mb-1.5">
                  Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Midnight Coding Flow"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e1014] border border-white/[0.08] text-white placeholder-[#6b7280] text-sm focus:outline-none focus:border-[#52b788]/60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#d1d5db] mb-1.5">
                  Description (Optional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Calm tracks for deep focus..."
                  value={newPlaylistDesc}
                  onChange={(e) => setNewPlaylistDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e1014] border border-white/[0.08] text-white placeholder-[#6b7280] text-sm focus:outline-none focus:border-[#52b788]/60"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-medium text-[#9ca3af] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !newPlaylistName.trim()}
                  className="px-5 py-2 rounded-full text-xs font-semibold bg-[#52b788] hover:bg-[#64c898] text-[#08120c] disabled:opacity-50"
                >
                  {isSubmitting ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
