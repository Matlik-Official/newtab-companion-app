import type { Settings } from "../types/electron";

export type SettingsTab = "music" | "app" | "badges" | "streaming";
export type SettingName = Exclude<keyof Settings, "unseenSettings">;

/**
 * The tab each setting is on, so the right one is marked when a setting is new.
 * Use null for settings that aren't on the settings screen.
 */
export const SETTING_TABS: Record<SettingName, SettingsTab | null> = {
  preferSpotify: "music",
  preferCider: null, // the other half of preferSpotify
  ciderToken: "music",
  autostart: "app",
  showLyrics: "app",
  matchWallpaper: "app",
  seasonalEffect: "app",
  countdownSound: "app",
  saveActivity: "badges",
  badgeSound: "badges",
  apiPort: null,
  pinnedImage: null,
};
