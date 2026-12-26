/**
 * @typedef {Object} NowPlaying
 * @property {string} title
 * @property {string} artist
 * @property {string} album
 * @property {string} artworkUrl
 * @property {number} progressMs
 * @property {number} durationMs
 * @property {boolean} isPlaying
 * @property {"spotify"|"cider"|"none"} source
 */

/**
 * @typedef {Object} Settings
 * @property {boolean} preferSpotify
 * @property {boolean} preferCider
 * @property {string} ciderToken
 * @property {boolean} autostart
 * @property {number} apiPort
 * @property {boolean} showLyrics
 * @property {boolean} matchWallpaper
 * @property {string} seasonalEffect
 * @property {boolean} saveActivity
 * @property {boolean} badgeSound
 * @property {boolean} countdownSound Ticks to midnight on New Year's Eve, then plays a tune
 * @property {object|null} pinnedImage
 * @property {string[]} unseenSettings Settings added by an update that the user hasn't looked at yet
 */

/** @type {NowPlaying} */
export const defaultNowPlaying = {
  title: "",
  artist: "",
  album: "",
  artworkUrl: "",
  progressMs: 0,
  durationMs: 0,
  isPlaying: false,
  source: "none"
};

/** @type {Settings} */
export const defaultSettings = {
  preferSpotify: true,
  preferCider: false,
  ciderToken: "",
  autostart: false,
  apiPort: 8787,
  showLyrics: true,
  matchWallpaper: true,
  seasonalEffect: "auto",
  saveActivity: true,
  badgeSound: true,
  countdownSound: true,
  pinnedImage: null,
  unseenSettings: [],
};
