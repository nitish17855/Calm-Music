"use client";

import React, { createContext, useContext, useState } from 'react';
import { MoodMode, MoodConfig, DrivePerspective } from '@/types';

// Unified calm Spotify-inspired palette across the app
const CALM_CONFIG: MoodConfig = {
  id: 'focus',
  name: 'Calm Sanctuary',
  tagline: 'Peaceful dark listening experience',
  description: 'Minimal charcoal surfaces with serene sage-green accents.',
  icon: 'Compass',
  gradient: {
    from: '#090a0c',
    via: '#0d1110',
    to: '#090a0c',
  },
  accentColor: '#52b788',
  particleColor: 'rgba(82, 183, 136, 0.2)',
  particleCount: 0,
};

export const MOOD_CONFIGS: Record<MoodMode, MoodConfig> = {
  drive: CALM_CONFIG,
  rose: CALM_CONFIG,
  night: CALM_CONFIG,
  rain: CALM_CONFIG,
  focus: CALM_CONFIG,
};

interface MoodContextType {
  mood: MoodMode;
  config: MoodConfig;
  setMood: (mood: MoodMode) => void;
  toggleNextMood: () => void;
  drivePerspective: DrivePerspective;
  setDrivePerspective: (p: DrivePerspective) => void;
  toggleDrivePerspective: () => void;
}

const MoodContext = createContext<MoodContextType | undefined>(undefined);

export function MoodProvider({ children }: { children: React.ReactNode }) {
  const [mood, setMood] = useState<MoodMode>('focus');
  const [drivePerspective, setDrivePerspective] = useState<DrivePerspective>('cockpit');

  return (
    <MoodContext.Provider
      value={{
        mood,
        config: CALM_CONFIG,
        setMood,
        toggleNextMood: () => {},
        drivePerspective,
        setDrivePerspective,
        toggleDrivePerspective: () =>
          setDrivePerspective((p) => (p === 'cockpit' ? 'third-person' : 'cockpit')),
      }}
    >
      {children}
    </MoodContext.Provider>
  );
}

export function useMood() {
  const context = useContext(MoodContext);
  if (!context) {
    throw new Error('useMood must be used within a MoodProvider');
  }
  return context;
}
