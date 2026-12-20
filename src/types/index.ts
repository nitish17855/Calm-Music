export type MoodMode = 'rose' | 'night' | 'rain' | 'focus' | 'drive';
export type DrivePerspective = 'third-person' | 'cockpit';

export interface MoodConfig {
  id: MoodMode;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  gradient: {
    from: string;
    via: string;
    to: string;
  };
  accentColor: string;
  particleColor: string;
  particleCount: number;
}

export interface Track {
  id: string;
  title: string;
  artistName: string;
  albumName?: string;
  duration: number; // in seconds
  audioUrl: string;
  coverUrl: string;
  source: 'jamendo' | 'audius' | 'youtube' | 'custom' | 'local' | 'saavn';
  youtubeId?: string;
  waveform?: number[];
  reason?: string; // Optional recommendation rationale
  playCount?: number; // JioSaavn play_count or YouTube view count
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface SearchResult {
  tracks: Track[];
  source: 'jamendo' | 'audius' | 'youtube' | 'curated';
  total: number;
}

export interface OfflineEntry {
  track: Track;
  bytes: number;
  cachedAt: number;
  lastAccessedAt: number;
}

export interface OfflineStats {
  count: number;
  totalBytes: number;
  maxTracks: number;
  maxBytes: number;
}

export interface TasteProfile {
  artistScores: Record<string, number>;
  keywordScores: Record<string, number>;
  recentTrackIds: string[];
  recentNormTitles: string[];
  recentTracks: Track[];
  skippedTrackCounts: Record<string, number>;
  likedTrackIds: string[];
  totalPlays: number;
}
