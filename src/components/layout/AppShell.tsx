"use client";

import React, { createContext, useContext, useState } from 'react';
import { usePlayer } from '@/context/PlayerContext';
import MoodBackground from '@/components/visuals/MoodBackground';
import Navbar from '@/components/layout/Navbar';
import PersistentPlayer from '@/components/player/PersistentPlayer';
import AddToPlaylistModal from '@/components/playlist/AddToPlaylistModal';
import { WifiOff } from 'lucide-react';

interface ZenContextType {
  isZenMode: boolean;
  toggleZenMode: () => void;
  setZenMode: (val: boolean) => void;
}

const ZenContext = createContext<ZenContextType>({
  isZenMode: false,
  toggleZenMode: () => { },
  setZenMode: () => { },
});

export const useZen = () => useContext(ZenContext);

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { audioEnergy, isOffline, offlineTrackIds } = usePlayer();
  const [isZenMode, setIsZenMode] = useState(false);

  return (
    <ZenContext.Provider
      value={{
        isZenMode,
        toggleZenMode: () => setIsZenMode((prev) => !prev),
        setZenMode: setIsZenMode,
      }}
    >
      {/* Ultra-light CSS ambient glow */}
      <MoodBackground audioEnergy={audioEnergy} />

      {/* Spotify-inspired Sidebar (Desktop) & Top/Bottom Nav (Mobile) */}
      <Navbar />

      {/* Offline Banner (only shown when connection drops) */}
      {isOffline && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 lg:left-[calc(50%+120px)] z-50 px-3.5 py-1.5 rounded-full bg-[#1a1d24]/95 border border-amber-400/30 text-amber-200 text-xs font-medium shadow-xl flex items-center gap-2">
          <WifiOff className="w-3.5 h-3.5 text-amber-400" />
          <span>
            Offline mode • {offlineTrackIds.size} saved{' '}
            {offlineTrackIds.size === 1 ? 'track' : 'tracks'} ready
          </span>
        </div>
      )}

      {/* Main Scrollable Content Canvas */}
      <main className="min-h-screen lg:pl-60 pt-14 lg:pt-0 pb-36 lg:pb-28">
        {children}
      </main>

      {/* Persistent Spotify-style Bottom Audio Player */}
      <PersistentPlayer />

      {/* Global Add to Playlist Modal */}
      <AddToPlaylistModal />
    </ZenContext.Provider>
  );
}
