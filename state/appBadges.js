/**
 * What the user did in the app. Only counts, dates and wallpapers are kept,
 * never what they typed.
 * @typedef {Object} Activity
 * @property {number[]} openDays Days the window was opened, oldest first
 * @property {number[]} overlayDays Days the overlay was used in streaming software
 * @property {Record<string, string>} wallpapers Author of every wallpaper seen, by id
 * @property {number[]} pinned Ids of the wallpapers that were pinned
 * @property {Record<string, number>} counts How often something happened, or the most at once
 * @property {string|null} appVersion
 * @property {Record<string, number>} unlocked When each badge was unlocked, by id
 */

/** @returns {Activity} */
export const emptyActivity = () => ({
  openDays: [],
  overlayDays: [],
  wallpapers: {},
  pinned: [],
  counts: {},
  appVersion: null,
  unlocked: {}
});

const count = (name) => ({ counts }) => counts[name] ?? 0;
const wallpapersSeen = ({ wallpapers }) => Object.keys(wallpapers).length;

function mostByOneAuthor({ wallpapers }) {
  const authors = {};
  for (const author of Object.values(wallpapers)) authors[author] = (authors[author] ?? 0) + 1;
  return Math.max(0, ...Object.values(authors));
}

/**
 * Icons are chosen by id in src/components/badge-icon.tsx. `progress` reads how
 * far the user has got. Hidden badges stay secret until they are unlocked.
 */
export const APP_BADGES = [
  // Wallpapers
  { id: "wallpapers-100", name: "Window shopper", description: "See 100 different wallpapers", goal: 100, progress: wallpapersSeen },
  { id: "wallpapers-200", name: "Seen it all", description: "See 200 different wallpapers", goal: 200, progress: wallpapersSeen },
  { id: "photographer", name: "Photographer's friend", description: "See 25 wallpapers by the same person", goal: 25, progress: mostByOneAuthor },
  { id: "pin-1", name: "This one's mine", description: "Choose a wallpaper in the image search", goal: 1, progress: ({ pinned }) => pinned.length },
  { id: "pin-10", name: "Interior designer", description: "Choose 10 different wallpapers", goal: 10, progress: ({ pinned }) => pinned.length },

  // Using the app
  { id: "days-30", name: "Regular", description: "Open the app on 30 different days", goal: 30, progress: ({ openDays }) => openDays.length },
  { id: "anniversary", name: "Happy anniversary", description: "Open the app a year after your first day", goal: 1, progress: ({ openDays }) => (openDays.at(-1) - openDays[0] >= 365 ? 1 : 0) },
  { id: "updated", name: "Fresh paint", description: "Install an update", goal: 1, progress: count("updates") },
  { id: "fullscreen", name: "Big screen", description: "Go fullscreen", goal: 1, progress: count("fullscreen") },

  // Streaming
  { id: "overlay-1", name: "We're live", description: "Use the streamer overlay in OBS or similar", goal: 1, progress: ({ overlayDays }) => overlayDays.length },
  { id: "overlay-20", name: "Full-time streamer", description: "Use the streamer overlay on 20 different days", goal: 20, progress: ({ overlayDays }) => overlayDays.length },

  // Hidden
  { id: "just-looking", hidden: true, name: "Just looking", description: "Opened the badge screen 50 times", goal: 50, progress: count("badgesOpened") },
  { id: "indecisive", hidden: true, name: "Indecisive", description: "Chose 5 wallpapers within a minute", goal: 5, progress: count("mostPinsInMinute") },
  { id: "lyrics-flicker", hidden: true, name: "Make up your mind", description: "Turned lyrics on and off 10 times within a minute", goal: 10, progress: count("mostLyricsInMinute") },
  { id: "hello", hidden: true, name: "Hello?", description: "Left the window open for an hour with nothing playing", goal: 1, progress: count("silentHours") },
  { id: "no-results", hidden: true, name: "Nothing to see here", description: "Searched for a wallpaper that doesn't exist", goal: 1, progress: count("emptySearches") },
  { id: "touch-grass", hidden: true, name: "Touch grass", description: "Kept the app running for 24 hours straight", goal: 1, progress: count("fullDaysRunning") },
  { id: "for-nothing", hidden: true, name: "Badge for nothing", description: "Clicked the version number 7 times", goal: 7, progress: count("versionClicks") }
];
