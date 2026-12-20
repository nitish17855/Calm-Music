import type { Metadata, Viewport } from 'next';
import './globals.css';
import { MoodProvider } from '@/context/MoodContext';
import { PlayerProvider } from '@/context/PlayerContext';
import { PlaylistProvider } from '@/context/PlaylistContext';
import { PwaProvider } from '@/components/pwa/PwaProvider';
import AuthProvider from '@/components/providers/AuthProvider';
import AppShell from '@/components/layout/AppShell';

export const metadata: Metadata = {
  title: 'Calm Music | Ambient Music & Scenic Driving',
  description: 'Relaxing ambient music streaming and 60 FPS interactive canyon driving.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icons/icon.svg',
    apple: '/icons/icon-192x192.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Calm Music',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#0a0b0e',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0a0b0e] text-slate-100 antialiased selection:bg-[#52b788]/30 selection:text-[#d8f3e5]">
        <AuthProvider>
          <MoodProvider>
            <PlayerProvider>
              <PlaylistProvider>
                <PwaProvider>
                  <AppShell>
                    {children}
                  </AppShell>
                </PwaProvider>
              </PlaylistProvider>
            </PlayerProvider>
          </MoodProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
