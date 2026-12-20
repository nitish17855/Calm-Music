"use client";

import React from 'react';

interface MoodBackgroundProps {
  audioEnergy?: number;
}

/**
 * Lightweight, zero-CPU calm ambient backdrop (no heavy canvas or driving loop).
 * Uses subtle radial glow on top of deep matte charcoal for a serene Spotify-like canvas.
 */
export default function MoodBackground({ audioEnergy = 0 }: MoodBackgroundProps) {
  const glowOpacity = Math.min(0.16, 0.08 + audioEnergy * 0.1);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none bg-[#0a0b0e]"
    >
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: `radial-gradient(circle at 18% 0%, rgba(82, 183, 136, ${glowOpacity}) 0%, rgba(16, 22, 20, 0.18) 38%, transparent 70%)`,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 88% 12%, rgba(56, 86, 76, 0.12) 0%, transparent 50%)',
        }}
      />
    </div>
  );
}
