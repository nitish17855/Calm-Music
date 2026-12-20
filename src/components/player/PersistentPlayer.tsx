"use client";

import React, { useState } from 'react';
import { usePlayer } from '@/context/PlayerContext';
import { formatTime } from '@/lib/utils';
import { isCacheableTrack } from '@/lib/offlineCache';
import Image from 'next/image';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  ListMusic,
  ChevronDown,
  Download,
  CheckCircle2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import QueueDrawer from './QueueDrawer';
import AudioVisualizerBars from '@/components/visuals/AudioVisualizerBars';
import CustomAudioModal from './CustomAudioModal';

export default function PersistentPlayer() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    bufferedPercent,
    volume,
    isMuted,
    repeatMode,
    isShuffle,
    queue,
    togglePlay,
    seek,
    setVolume,
    toggleMute,
    toggleRepeat,
    toggleShuffle,
    nextTrack,
    prevTrack,
    isTrackCached,
    downloadingTrackIds,
    saveTrackOffline,
    removeTrackOffline,
  } = usePlayer();

  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [isMobileExpanded, setIsMobileExpanded] = useState(false);
  const [offlineNote, setOfflineNote] = useState<string | null>(null);

  if (!currentTrack) return null;

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const cached = isTrackCached(currentTrack.id);
  const downloading = downloadingTrackIds.has(currentTrack.id);
  const canCache = isCacheableTrack(currentTrack);

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const newProgress = Math.max(0, Math.min(1, clickX / rect.width));
    seek(newProgress * duration);
  };

  const handleToggleOffline = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (cached) {
      await removeTrackOffline(currentTrack.id);
      setOfflineNote('Removed from offline storage');
    } else {
      const res = await saveTrackOffline(currentTrack);
      setOfflineNote(res.ok ? 'Saved for offline listening' : res.reason || 'Could not save offline');
    }
    setTimeout(() => setOfflineNote(null), 2200);
  };

  return (
    <>
      {/* --------------------------------------------------------------- */}
      {/* MOBILE FLOATING MINI-PLAYER (sits cleanly above bottom nav)     */}
      {/* --------------------------------------------------------------- */}
      <div className="lg:hidden fixed left-2 right-2 bottom-[calc(56px+env(safe-area-inset-bottom)+6px)] z-40 rounded-xl bg-[#181b22]/96 backdrop-blur-2xl border border-white/[0.08] shadow-[0_10px_30px_rgba(0,0,0,0.65)] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-2.5 py-2">
          {/* Artwork & Track Info */}
          <div
            onClick={() => setIsMobileExpanded(true)}
            className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
          >
            <div className="relative w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-[#232732]">
              <Image
                src={currentTrack.coverUrl}
                alt={currentTrack.title}
                fill
                sizes="40px"
                className="object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h4 className="text-xs font-semibold text-white truncate">
                  {currentTrack.title}
                </h4>
                {cached && (
                  <CheckCircle2 className="w-3 h-3 text-[#52b788] flex-shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-[#9ca3af] truncate">
                {currentTrack.artistName}
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={handleToggleOffline}
              className="p-2 text-[#9ca3af] hover:text-white"
              aria-label={cached ? 'Saved offline' : 'Save offline'}
            >
              {downloading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#52b788]" />
              ) : cached ? (
                <CheckCircle2 className="w-4 h-4 text-[#52b788]" />
              ) : (
                <Download className={`w-4 h-4 ${canCache ? '' : 'opacity-40'}`} />
              )}
            </button>

            <button
              onClick={togglePlay}
              className="w-8 h-8 rounded-full bg-[#52b788] text-[#08120c] flex items-center justify-center active:scale-95 transition-transform"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              onClick={nextTrack}
              className="p-1.5 text-[#d1d5db] hover:text-white"
              aria-label="Next track"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Hairline buffer + playback progress bar at bottom edge */}
        <div className="relative w-full h-[2px] bg-white/10">
          <div
            className="absolute top-0 bottom-0 left-0 bg-white/25 transition-all duration-300"
            style={{ width: `${bufferedPercent}%` }}
          />
          <div
            className="absolute top-0 bottom-0 left-0 bg-[#52b788] transition-all duration-150"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* --------------------------------------------------------------- */}
      {/* DESKTOP SPOTIFY-STYLE FULL-WIDTH BOTTOM BAR (lg+)               */}
      {/* --------------------------------------------------------------- */}
      <footer className="hidden lg:flex fixed bottom-0 left-0 right-0 h-[84px] z-40 bg-[#0c0e12]/96 backdrop-blur-2xl border-t border-white/[0.06] px-5 items-center justify-between gap-4">
        {/* Left: Artwork, Track Info & Offline Toggle */}
        <div className="flex items-center gap-3.5 min-w-0 w-[30%] max-w-[340px]">
          <div className="relative w-12 h-12 rounded-lg overflow-hidden flex-shrink-0 bg-[#1c1f27] shadow-md">
            <Image
              src={currentTrack.coverUrl}
              alt={currentTrack.title}
              fill
              sizes="48px"
              className="object-cover"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h4 className="text-sm font-semibold text-white truncate">
                {currentTrack.title}
              </h4>
              {cached && (
                <span title="Available offline">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#52b788] flex-shrink-0" />
                </span>
              )}
            </div>
            <p className="text-xs text-[#9ca3af] truncate mt-0.5">
              {currentTrack.artistName}
            </p>
            {offlineNote && (
              <p className="text-[10px] text-[#74d3a4] truncate mt-0.5">{offlineNote}</p>
            )}
          </div>

          <button
            onClick={handleToggleOffline}
            title={
              cached
                ? 'Saved offline (click to remove)'
                : canCache
                ? 'Download for offline listening'
                : 'YouTube streams cannot be saved offline'
            }
            className={`p-2 rounded-lg transition-colors flex-shrink-0 ${
              cached
                ? 'text-[#52b788] hover:bg-[#52b788]/10'
                : canCache
                ? 'text-[#9ca3af] hover:text-white hover:bg-white/[0.06]'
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
        </div>

        {/* Center: Transport & Buffer-Aware Scrubber */}
        <div className="flex flex-col items-center flex-1 max-w-xl">
          <div className="flex items-center gap-4">
            <button
              onClick={toggleShuffle}
              className={`p-1.5 rounded-lg transition-colors ${
                isShuffle ? 'text-[#52b788]' : 'text-[#9ca3af] hover:text-white'
              }`}
              title="Shuffle"
              aria-label="Shuffle"
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              onClick={prevTrack}
              className="p-1.5 text-[#d1d5db] hover:text-white transition-colors"
              title="Previous"
              aria-label="Previous track"
            >
              <SkipBack className="w-[18px] h-[18px] fill-current" />
            </button>

            <button
              onClick={togglePlay}
              className="w-9 h-9 rounded-full bg-white hover:bg-[#e5e7eb] text-[#0a0b0e] flex items-center justify-center transition-transform hover:scale-105 active:scale-95 shadow-sm"
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              onClick={nextTrack}
              className="p-1.5 text-[#d1d5db] hover:text-white transition-colors"
              title="Next"
              aria-label="Next track"
            >
              <SkipForward className="w-[18px] h-[18px] fill-current" />
            </button>

            <button
              onClick={toggleRepeat}
              className={`p-1.5 rounded-lg transition-colors ${
                repeatMode !== 'off' ? 'text-[#52b788]' : 'text-[#9ca3af] hover:text-white'
              }`}
              title={`Repeat: ${repeatMode}`}
              aria-label="Repeat"
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Progress Bar with visible buffered ahead indicator */}
          <div className="w-full flex items-center gap-2.5 mt-1.5">
            <span className="text-[11px] font-mono text-[#9ca3af] w-9 text-right">
              {formatTime(currentTime)}
            </span>

            <div
              className="relative flex-1 h-4 flex items-center cursor-pointer group"
              onClick={handleSeek}
              role="slider"
              aria-valuenow={currentTime}
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-label="Seek progress"
            >
              <div className="relative w-full h-1 rounded-full bg-white/15 overflow-hidden">
                {/* Downloaded / buffered ahead bar */}
                <div
                  className="absolute inset-y-0 left-0 bg-white/25 transition-all duration-300"
                  style={{ width: `${bufferedPercent}%` }}
                />
                {/* Current playback progress */}
                <div
                  className="absolute inset-y-0 left-0 bg-[#52b788] group-hover:bg-[#64c898] transition-all duration-100"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div
                className="absolute w-3 h-3 rounded-full bg-white shadow opacity-0 group-hover:opacity-100 transition-opacity -translate-x-1/2"
                style={{ left: `${progressPercent}%` }}
              />
            </div>

            <span className="text-[11px] font-mono text-[#9ca3af] w-9">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Right: Equalizer, Volume & Queue */}
        <div className="flex items-center justify-end gap-3 w-[30%] max-w-[300px]">
          <div className="hidden xl:block">
            <AudioVisualizerBars barCount={8} height={18} compact />
          </div>

          <button
            onClick={() => setIsQueueOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              isQueueOpen
                ? 'bg-[#52b788]/15 text-[#74d3a4]'
                : 'text-[#9ca3af] hover:text-white hover:bg-white/[0.06]'
            }`}
            title="Play queue & smart autoplay"
            aria-label="Queue"
          >
            <ListMusic className="w-4 h-4" />
            <span className="font-mono text-[11px]">{queue.length}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleMute}
              className="text-[#9ca3af] hover:text-white transition-colors"
              aria-label={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="w-20 h-1 bg-white/15 rounded-full appearance-none cursor-pointer accent-[#52b788]"
              aria-label="Volume"
            />
          </div>
        </div>
      </footer>

      {/* --------------------------------------------------------------- */}
      {/* MOBILE FULL-SCREEN "NOW PLAYING" SHEET                          */}
      {/* --------------------------------------------------------------- */}
      {isMobileExpanded && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col bg-gradient-to-b from-[#17211e] via-[#0d0f13] to-[#08090c] text-white animate-in fade-in slide-in-from-bottom duration-250 px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <button
              onClick={() => setIsMobileExpanded(false)}
              className="p-2 -ml-2 rounded-full text-[#d1d5db] hover:text-white hover:bg-white/10"
              aria-label="Collapse player"
            >
              <ChevronDown className="w-6 h-6" />
            </button>
            <span className="text-[11px] uppercase tracking-[0.18em] text-[#9ca3af] font-semibold">
              Now Playing
            </span>
            <button
              onClick={() => {
                setIsQueueOpen(true);
                setIsMobileExpanded(false);
              }}
              className="p-2 -mr-2 rounded-full text-[#d1d5db] hover:text-white hover:bg-white/10"
              aria-label="Open queue"
            >
              <ListMusic className="w-5 h-5" />
            </button>
          </div>

          {/* Album Art */}
          <div className="flex-1 flex flex-col items-center justify-center min-h-0">
            <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.6)] border border-white/[0.08]">
              <Image
                src={currentTrack.coverUrl}
                alt={currentTrack.title}
                fill
                sizes="288px"
                className="object-cover"
              />
            </div>

            {currentTrack.reason && (
              <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#52b788]/12 text-[#74d3a4] text-[11px] font-medium">
                <Sparkles className="w-3 h-3" />
                <span>{currentTrack.reason}</span>
              </div>
            )}
          </div>

          {/* Title & Offline Action */}
          <div className="flex items-center justify-between gap-3 mt-6 mb-4">
            <div className="min-w-0 flex-1">
              <h3 className="text-xl font-bold text-white truncate">
                {currentTrack.title}
              </h3>
              <p className="text-sm text-[#9ca3af] truncate mt-0.5">
                {currentTrack.artistName}
              </p>
              {offlineNote && (
                <p className="text-[11px] text-[#74d3a4] mt-1">{offlineNote}</p>
              )}
            </div>

            <button
              onClick={handleToggleOffline}
              className={`p-2.5 rounded-full transition-colors ${
                cached
                  ? 'bg-[#52b788]/15 text-[#52b788]'
                  : 'bg-white/[0.06] text-[#d1d5db]'
              }`}
              aria-label={cached ? 'Remove offline copy' : 'Download offline'}
            >
              {downloading ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#52b788]" />
              ) : cached ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <Download className="w-5 h-5" />
              )}
            </button>
          </div>

          {/* Buffer-Aware Progress Bar */}
          <div className="mb-5">
            <div
              className="relative w-full h-5 flex items-center cursor-pointer"
              onClick={handleSeek}
              role="slider"
              aria-valuenow={currentTime}
              aria-valuemin={0}
              aria-valuemax={duration}
            >
              <div className="relative w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-white/25 transition-all"
                  style={{ width: `${bufferedPercent}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-[#52b788]"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div
                className="absolute w-3.5 h-3.5 rounded-full bg-white shadow -translate-x-1/2"
                style={{ left: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-[#9ca3af]">
              <span>{formatTime(currentTime)}</span>
              <span>
                {cached
                  ? 'Offline ready'
                  : bufferedPercent > 0
                  ? `${bufferedPercent}% buffered`
                  : ''}
              </span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center justify-between px-2">
            <button
              onClick={toggleShuffle}
              className={`p-2 ${isShuffle ? 'text-[#52b788]' : 'text-[#9ca3af]'}`}
              aria-label="Shuffle"
            >
              <Shuffle className="w-5 h-5" />
            </button>

            <button
              onClick={prevTrack}
              className="p-2 text-white"
              aria-label="Previous"
            >
              <SkipBack className="w-7 h-7 fill-current" />
            </button>

            <button
              onClick={togglePlay}
              className="w-16 h-16 rounded-full bg-[#52b788] text-[#08120c] flex items-center justify-center shadow-lg active:scale-95 transition-transform"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-7 h-7 fill-current" />
              ) : (
                <Play className="w-7 h-7 fill-current ml-1" />
              )}
            </button>

            <button
              onClick={nextTrack}
              className="p-2 text-white"
              aria-label="Next"
            >
              <SkipForward className="w-7 h-7 fill-current" />
            </button>

            <button
              onClick={toggleRepeat}
              className={`p-2 ${repeatMode !== 'off' ? 'text-[#52b788]' : 'text-[#9ca3af]'}`}
              aria-label="Repeat"
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-5 h-5" />
              ) : (
                <Repeat className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* Queue Drawer */}
      <QueueDrawer isOpen={isQueueOpen} onClose={() => setIsQueueOpen(false)} />

      {/* Custom Stream Modal */}
      <CustomAudioModal isOpen={isCustomModalOpen} onClose={() => setIsCustomModalOpen(false)} />
    </>
  );
}
