"use client";

import React from 'react';
import { usePlayer } from '@/context/PlayerContext';

interface AudioVisualizerBarsProps {
  barCount?: number;
  height?: number;
  compact?: boolean;
}

export default function AudioVisualizerBars({
  barCount = 12,
  height = 24,
  compact = false,
}: AudioVisualizerBarsProps) {
  const { frequencyData, isPlaying } = usePlayer();
  const bars = frequencyData.slice(0, barCount);

  return (
    <div
      className={`flex items-end gap-[2.5px] select-none ${
        compact ? 'h-5 px-0.5' : 'h-8 px-1'
      }`}
      aria-hidden="true"
    >
      {bars.map((val, idx) => {
        const normalized = Math.min(1, Math.max(0.14, Math.pow(val, 0.85)));
        const barHeight = Math.round(normalized * height);

        return (
          <div
            key={idx}
            className="w-[3px] rounded-full transition-all duration-100 ease-out bg-[#52b788]"
            style={{
              height: isPlaying ? `${barHeight}px` : '4px',
              opacity: isPlaying ? 0.55 + val * 0.45 : 0.25,
            }}
          />
        );
      })}
    </div>
  );
}
