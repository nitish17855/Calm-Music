"use client";

import React, { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { usePlayer } from '@/context/PlayerContext';
import { usePlaylist } from '@/context/PlaylistContext';
import { usePwa } from '@/components/pwa/PwaProvider';
import {
  Home,
  Search,
  Library,
  Download,
  Music2,
  User,
  ListMusic,
  WifiOff,
  Plus,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/search', label: 'Search', icon: Search },
  { href: '/library', label: 'Library', icon: Library },
  { href: '/library?tab=offline', label: 'Offline', icon: Download },
];

function NavbarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTabParam = searchParams.get('tab');
  const { data: session, status } = useSession();
  const { offlineTrackIds, isOffline } = usePlayer();
  const { playlists, playPlaylist } = usePlaylist();
  const { isInstallable, isInstalled, installApp } = usePwa();

  const offlineCount = offlineTrackIds.size;

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/library?tab=offline') return pathname === '/library' && activeTabParam === 'offline';
    if (href === '/library') return pathname === '/library' && activeTabParam !== 'offline';
    return pathname.startsWith(href);
  };

  return (
    <>
      {/* DESKTOP FIXED LEFT SIDEBAR (lg+) */}
      <aside className="hidden lg:flex fixed top-0 left-0 bottom-[84px] w-60 z-30 flex-col bg-[#08090c] border-r border-white/[0.06] px-3 py-5">
        <Link href="/" className="flex items-center gap-2.5 px-3 mb-7 group">
          <div className="w-8 h-8 rounded-lg bg-[#52b788] flex items-center justify-center text-[#08120c] shadow-sm transition-transform group-hover:scale-105">
            <Music2 className="w-4 h-4 stroke-[2.5]" />
          </div>
          <span className="text-[15px] font-bold tracking-tight text-white">
            Calm Music
          </span>
        </Link>

        <nav className="space-y-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${active
                  ? 'bg-[#171a21] text-white'
                  : 'text-[#9ca3af] hover:text-white hover:bg-white/[0.04]'
                  }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-[18px] h-[18px] ${active ? 'text-[#52b788]' : ''}`} />
                  <span>{label}</span>
                </span>
                {label === 'Offline' && offlineCount > 0 && (
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-[#52b788]/15 text-[#74d3a4]">
                    {offlineCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="my-5 mx-3 h-px bg-white/[0.06]" />

        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between px-3 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
              Playlists
            </span>
            <Link
              href="/library?tab=playlists"
              className="p-1 rounded-md text-[#6b7280] hover:text-white hover:bg-white/[0.06] transition-colors"
              title="Manage playlists"
            >
              <Plus className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
            {playlists.slice(0, 8).map((pl) => (
              <button
                key={pl.id}
                onClick={() => {
                  if (pl.tracks.length > 0) playPlaylist(pl.id);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs text-[#9ca3af] hover:text-white hover:bg-white/[0.04] transition-colors truncate"
                title={pl.tracks.length > 0 ? `Play ${pl.name}` : pl.name}
              >
                <ListMusic className="w-3.5 h-3.5 flex-shrink-0 text-[#6b7280]" />
                <span className="truncate flex-1">{pl.name}</span>
                <span className="text-[10px] font-mono text-[#6b7280]">{pl.tracks.length}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-white/[0.06] space-y-2">
          {isInstallable && !isInstalled && (
            <button
              onClick={installApp}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#52b788]/15 hover:bg-[#52b788]/25 text-[#74d3a4] text-xs font-semibold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
          )}

          {status === 'authenticated' && session?.user ? (
            <Link
              href="/library"
              className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.05] transition-colors"
            >
              <div className="w-8 h-8 rounded-full bg-[#52b788]/20 text-[#74d3a4] flex items-center justify-center text-xs font-bold flex-shrink-0">
                {(session.user.name || session.user.email || 'U')[0].toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">
                  {session.user.name || session.user.email?.split('@')[0]}
                </p>
                <p className="text-[10px] text-[#6b7280] truncate">{session.user.email}</p>
              </div>
            </Link>
          ) : (
            <Link
              href="/login"
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-white text-xs font-semibold transition-colors"
            >
              <User className="w-3.5 h-3.5 text-[#52b788]" />
              <span>Sign in</span>
            </Link>
          )}
        </div>
      </aside>

      {/* MOBILE TOP BAR (< lg) */}
      <header className="lg:hidden fixed top-0 left-0 right-0 h-14 z-30 bg-[#0a0b0e]/90 backdrop-blur-xl border-b border-white/[0.06] px-4 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#52b788] flex items-center justify-center text-[#08120c]">
            <Music2 className="w-3.5 h-3.5 stroke-[2.5]" />
          </div>
          <span className="text-sm font-bold tracking-tight text-white">Calm Music</span>
        </Link>

        <div className="flex items-center gap-2">
          {isOffline && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 text-[10px] font-medium">
              <WifiOff className="w-3 h-3" />
              Offline
            </span>
          )}
          {isInstallable && !isInstalled && (
            <button
              onClick={installApp}
              className="px-2.5 py-1 rounded-full bg-[#52b788]/15 text-[#74d3a4] text-[11px] font-semibold"
            >
              Install
            </button>
          )}
          <Link
            href={status === 'authenticated' ? '/library' : '/login'}
            className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.12] flex items-center justify-center text-xs font-bold text-[#74d3a4]"
            aria-label={status === 'authenticated' ? 'Profile' : 'Sign in'}
          >
            {status === 'authenticated' && session?.user ? (
              (session.user.name || session.user.email || 'U')[0].toUpperCase()
            ) : (
              <User className="w-4 h-4 text-slate-300" />
            )}
          </Link>
        </div>
      </header>

      {/* MOBILE BOTTOM NAVIGATION (< lg) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#08090c]/95 backdrop-blur-xl border-t border-white/[0.06] pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4 h-14">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${active ? 'text-white' : 'text-[#6b7280]'
                  }`}
              >
                <div className="relative">
                  <Icon className={`w-[18px] h-[18px] ${active ? 'text-[#52b788]' : ''}`} />
                  {label === 'Offline' && offlineCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-1 rounded-full bg-[#52b788] text-[#08120c] text-[9px] font-bold flex items-center justify-center">
                      {offlineCount}
                    </span>
                  )}
                </div>
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

export default function Navbar() {
  return (
    <Suspense fallback={null}>
      <NavbarInner />
    </Suspense>
  );
}
