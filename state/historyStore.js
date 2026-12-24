import { EVENTS } from "./events.js";

const MAX_SONGS = 20;

/**
 * Remembers the songs that played before the current one, newest first. Kept
 * in memory only, so it starts empty each time the app starts.
 * @param {import("node:events").EventEmitter} eventBus
 */
export function createHistoryStore(eventBus) {
  /** @type {{title: string, artist: string, artworkUrl: string, endedAt: number}[]} */
  let songs = [];
  let current = null;

  eventBus.on(EVENTS.NOW_PLAYING, ({ title, artist, artworkUrl }) => {
    // An empty reading is a gap between songs, not a song.
    if (!title) return;
    if (current && (current.title !== title || current.artist !== artist)) {
      songs = [{ ...current, endedAt: Date.now() }, ...songs].slice(0, MAX_SONGS);
    }
    current = { title, artist, artworkUrl };
  });

  return { get: () => songs };
}
