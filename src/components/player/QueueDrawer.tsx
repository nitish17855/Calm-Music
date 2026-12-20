"use client";

import React from 'react';
import { usePlayer } from '@/context/PlayerContext';
import { X, Play, Trash2, ListMusic, Sparkles, CheckCircle2 } from 'lucide-react';
import { formatTime } from '@/lib/utils';
import Image from 'next/image';

interface QueueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function QueueDrawer({ isOpen, onClose }: QueueDrawerProps) {
  const {
    queue,
    queueIndex,
    currentTrack,
    playTrack,
    removeFromQueue,
    clearQueue,
    isAutoplay,
    toggleAutoplay,
    autoplayPool,
    isTrackCached,
  } = usePlayer();

  if (!isOpen) return null;

  return (
    <div className="fixed bottom-24 lg:bottom-[96px] right-3 lg:right-6 w-[calc(100vw-1.5rem)] sm:w-96 max-h-[72vh] z-50 rounded-2xl bg-[#13161c]/96 backdrop-blur-2xl border border-white/[0.08] shadow-2xl p-4 flex flex-col animate-in fade-in slide-in-from-bottom-3 duration-200">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2">
          <ListMusic className="w-4 h-4 text-[#52b788]" />
          <h3 className="text-sm font-semibold text-white">Up Next</h3>
          <span className="text-xs font-mono text-[#6b7280]">{queue.length}</span>
        </div>

        <div className="flex items-center gap-1">
          {queue.length > 1 && (
            <button
              onClick={clearQueue}
              title="Clear queue"
              className="p-1.5 rounded-lg text-[#9ca3af] hover:text-rose-400 hover:bg-white/[0.06] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9ca3af] hover:text-white hover:bg-white/[0.06] transition-colors"
            aria-label="Close queue"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Smart Autoplay Toggle */}
      <div className="flex items-center justify-between py-2 px-3 mt-3 rounded-xl bg-white/[0.04] text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#52b788]" />
          <span className="font-medium text-white">Smart Autoplay</span>
        </div>
        <button
          onClick={toggleAutoplay}
          className={`w-9 h-5 rounded-full transition-colors relative flex items-center px-0.5 ${isAutoplay ? 'bg-[#52b788]' : 'bg-[#2a2f3a]'
            }`}
          title={isAutoplay ? 'Disable Autoplay' : 'Enable Autoplay'}
        >
          <div
            className={`w-4 h-4 rounded-full bg-white transition-transform ${isAutoplay ? 'translate-x-4' : 'translate-x-0'
              }`}
          />
        </button>
      </div>

      {/* Queue List */}
      <div className="overflow-y-auto mt-3 space-y-1 pr-1 flex-1 min-h-0">
        {queue.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#6b7280]">Queue is empty</div>
        ) : (
          queue.map((track, idx) => {
            const isCurrent = currentTrack?.id === track.id || idx === queueIndex;
            const cached = isTrackCached(track.id);

            return (
              <div
                key={`${track.id}-${idx}`}
                className={`group flex items-center justify-between p-2 rounded-xl transition-colors ${isCurrent
                  ? 'bg-white/[0.09] text-white'
                  : 'hover:bg-white/[0.05] text-[#d1d5db]'
                  }`}
              >
                <div
                  className="flex items-center gap-2.5 overflow-hidden cursor-pointer flex-1"
                  onClick={() => playTrack(track)}
                >
                  <div className="relative w-9 h-9 rounded-lg overflow-hidden flex-shrink-0 bg-[#1e222b]">
                    <Image
                      src={track.coverUrl}
                      alt={track.title}
                      fill
                      sizes="36px"
                      className="object-cover"
                    />
                    {isCurrent && (
                      <div className="absolute inset-0 bg-black/45 flex items-center justify-center text-[#52b788]">
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </div>
                    )}
                  </div>

                  <div className="truncate flex-1">
                    <div className="flex items-center gap-1">
                      <p
                        className={`text-xs font-medium truncate ${isCurrent ? 'text-[#74d3a4]' : 'text-white'
                          }`}
                      >
                        {track.title}
                      </p>
                      {cached && (
                        <CheckCircle2 className="w-3 h-3 text-[#52b788] flex-shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#9ca3af] truncate">{track.artistName}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pl-2 flex-shrink-0">
                  <span className="text-[10px] font-mono text-[#6b7280]">
                    {formatTime(track.duration)}
                  </span>
                  <button
                    onClick={() => removeFromQueue(idx)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-[#6b7280] hover:text-rose-400 transition-opacity"
                    title="Remove from queue"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Smart Autoplay Recommendations Preview */}
      {isAutoplay && autoplayPool.length > 0 && (
        <div className="mt-3 pt-3 border-t border-white/[0.06]">
          <div className="flex items-center justify-between text-[11px] mb-2">
            <span className="font-semibold text-[#d1d5db] flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-[#52b788]" />
              <span>Recommended Next</span>
            </span>
            <span className="text-[10px] text-[#74d3a4] font-mono">
              {autoplayPool.length} queued
            </span>
          </div>

          <div className="space-y-1.5">
            {autoplayPool.slice(0, 2).map((cand) => (
              <button
                key={cand.id}
                onClick={() => playTrack(cand)}
                className="w-full p-2 rounded-xl bg-[#52b788]/[0.08] hover:bg-[#52b788]/[0.14] border border-[#52b788]/15 flex items-center gap-2.5 text-left transition-colors"
              >
                <div className="relative w-8 h-8 rounded-md overflow-hidden flex-shrink-0 bg-[#1e222b]">
                  <Image
                    src={cand.coverUrl}
                    alt={cand.title}
                    fill
                    sizes="32px"
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <p className="text-xs font-medium text-white truncate">{cand.title}</p>
                    {isTrackCached(cand.id) && (
                      <CheckCircle2 className="w-3 h-3 text-[#52b788] flex-shrink-0" />
                    )}
                  </div>
                  <p className="text-[10px] text-[#9ca3af] truncate">
                    {cand.reason || cand.artistName}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
