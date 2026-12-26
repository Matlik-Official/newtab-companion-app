import type { EffectSetting } from "../lib/season";

export interface NowPlaying {
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  progressMs: number;
  durationMs: number;
  isPlaying: boolean;
  source: "spotify" | "cider" | "none";
}

export interface Settings {
  preferSpotify: boolean;
  preferCider: boolean;
  ciderToken: string;
  autostart: boolean;
  apiPort: number;
  showLyrics: boolean;
  /** Pick wallpapers in the colours of the album cover while music plays. */
  matchWallpaper: boolean;
  /** Snow, fireworks and the like over the wallpaper. */
  seasonalEffect: EffectSetting;
  /** Save songs and app use on this computer. Badges are based on them. */
  saveActivity: boolean;
  /** Play a chime when a badge is unlocked. */
  badgeSound: boolean;
  countdownSound: boolean;
  /** Image chosen in search. While set, it replaces the random rotation. */
  pinnedImage: ImageTypes | null;
  /** Settings added by an update that the user hasn't looked at yet. */
  unseenSettings: string[];
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  goal: number;
  progress: number;
  unlockedAt: number | null;
  /** Was a secret until it was unlocked. */
  hidden: boolean;
}

export interface BadgeGroup {
  id: "music" | "app";
  badges: Badge[];
  /** Hidden badges that aren't unlocked yet, and so aren't in `badges`. */
  hiddenCount: number;
}

export interface Achievements {
  songCount: number;
  groups: BadgeGroup[];
}

export type AchievementsUpdate = Achievements & {
  /** Ids of badges that were just unlocked. */
  unlocked: string[];
};

export interface SpotifyStatus {
  connected: boolean;
  /** Set when Spotify refuses the app even though the user is logged in. */
  problem: "owner-premium" | "refused" | null;
}

export interface ElectronAPI {
  ping: () => Promise<string>;
  getSettings: () => Promise<Settings>;
  updateSettings: (payload: Partial<Settings>) => Promise<Settings>;
  getNowPlaying: () => Promise<NowPlaying>;
  getAchievements: () => Promise<AchievementsUpdate>;
  /** Deletes the saved songs, app use and all badges. */
  clearActivity: () => Promise<Achievements>;
  /** Tells the app about something only the window knows. The types are in state/activityStore.js. */
  reportActivity: (type: "wallpaper-seen" | "badges-opened" | "search-empty" | "version-clicked", data?: unknown) => void;
  startSpotifyLogin: () => Promise<{ accessToken: string; refreshToken?: string; expiresAt?: number }>;
  spotifyStatus: () => Promise<SpotifyStatus>;
  spotifyLogout: () => Promise<{ ok: boolean }>;
  appVersion: () => Promise<string>;
  checkForUpdates: () => Promise<{ ok: boolean; info?: unknown; message?: string }>;
  downloadUpdate: () => Promise<{ ok: boolean; message?: string }>;
  installUpdate: () => Promise<{ ok: boolean; message?: string }>;
  openExternal: (url: string) => Promise<{ ok: boolean; message?: string }>;
  windowMinimize: () => Promise<void>;
  windowMaximize: () => Promise<void>;
  windowClose: () => Promise<void>;
  windowTrafficLights: () => Promise<{ visible: boolean; position: { x: number; y: number } | null }>;
  windowSetTrafficLights: (payload: {
    position?: { x: number; y: number };
    visible?: boolean;
  }) => Promise<{ ok: boolean; message?: string; visible?: boolean; position?: { x: number; y: number } | null }>;
  windowToggleTrafficLights: () => Promise<{ ok: boolean; message?: string; visible?: boolean; position?: { x: number; y: number } | null }>;
  windowIsFullscreen: () => Promise<{ fullscreen: boolean }>;
  onNowPlaying: (cb: (data: NowPlaying) => void) => () => void;
  onAchievements: (cb: (data: AchievementsUpdate) => void) => () => void;
  onSettingsUpdated: (cb: (data: Settings) => void) => () => void;
  onWindowTrafficLights: (cb: (data: { visible: boolean; position: { x: number; y: number } | null }) => void) => () => void;
  onWindowFullscreen: (cb: (data: { fullscreen: boolean }) => void) => () => void;
  onUpdateStatus: (cb: (data: unknown) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}


export interface ImageTypes {
  id: number;
  title: string;
  description: string;
  tags: string;
  original_image: string;
  thumbnail_image: string;
  pixelated_image: string;
  author: string;
  author_profile: string;
}
