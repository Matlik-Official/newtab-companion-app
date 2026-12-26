import fs from "node:fs/promises";
import path from "node:path";
import { createBadgeTracker } from "./achievements.js";
import { EVENTS } from "./events.js";

/** A song counts once it has played this long, or half of it if it's shorter. */
const MIN_LISTENED_MS = 30_000;
/** Longer gaps between readings, such as sleep, aren't listening. */
const MAX_READING_GAP_MS = 15_000;
/** Coming back to the same song after this long is a new play. */
const NEW_PLAY_AFTER_MS = 10 * 60_000;

/** @returns {import("./achievements.js").Play|null} null for a damaged line */
function parsePlay(line) {
  try {
    const play = JSON.parse(line);
    const isValid = play?.title && Number.isFinite(play.startedAt) && Number.isFinite(play.utcOffsetMin);
    return isValid ? play : null;
  } catch {
    return null;
  }
}

/**
 * Saves the songs that were really listened to, and the badges earned from
 * them. The file stays on this computer: the local API doesn't expose it.
 * @param {object} params
 * @param {string} params.storageDir
 * @param {import("node:events").EventEmitter} params.eventBus
 * @param {() => Promise<import("./types.js").Settings>} params.getSettings
 */
export function createListeningStore({ storageDir, eventBus, getSettings }) {
  const filePath = path.join(storageDir, "listening-history.jsonl");
  let badges = createBadgeTracker();
  let songCount = 0;
  let current = null;
  // Writes run one at a time, so a line can't land in the middle of another.
  let writing = Promise.resolve();

  function write(action) {
    const result = writing.then(action);
    writing = result.catch((err) => console.warn("[history] couldn't write", err));
    return result;
  }

  const get = () => ({ songCount, ...badges.get() });

  function add(play) {
    songCount++;
    return badges.add(play);
  }

  async function save(play) {
    const { saveActivity } = await getSettings();
    if (!saveActivity) return;
    // One line per song: a crash can damage the last line at most.
    write(() => fs.appendFile(filePath, `${JSON.stringify(play)}\n`, "utf8")).catch(() => {});
    const unlocked = add(play);
    eventBus.emit(EVENTS.ACHIEVEMENTS, { unlocked });
  }

  function isNewPlay(song, now) {
    if (!current) return true;
    if (current.title !== song.title || current.artist !== song.artist) return true;
    if (now - current.seenAt > NEW_PLAY_AFTER_MS) return true;
    // On repeat, the position jumps back to the start.
    const jumpedBack = current.progressMs - song.progressMs;
    return current.saved && jumpedBack > (song.durationMs ? song.durationMs / 2 : 60_000);
  }

  eventBus.on(EVENTS.NOW_PLAYING, (song) => {
    // An empty reading is a gap between songs, not a song.
    if (!song.title) return;
    const now = Date.now();

    if (isNewPlay(song, now)) {
      current = { title: song.title, artist: song.artist, startedAt: now, listenedMs: 0, saved: false };
    } else if (current.isPlaying && song.isPlaying) {
      current.listenedMs += Math.min(now - current.seenAt, MAX_READING_GAP_MS);
    }
    Object.assign(current, { seenAt: now, progressMs: song.progressMs, isPlaying: song.isPlaying });

    const needed = song.durationMs ? Math.min(MIN_LISTENED_MS, song.durationMs / 2) : MIN_LISTENED_MS;
    if (current.saved || current.listenedMs < needed) return;
    current.saved = true;
    save({
      title: song.title,
      artist: song.artist,
      album: song.album,
      source: song.source,
      durationMs: song.durationMs,
      startedAt: current.startedAt,
      utcOffsetMin: -new Date(current.startedAt).getTimezoneOffset()
    }).catch((err) => console.warn("[history] couldn't save song", err));
  });

  return {
    get,
    async load() {
      let text = "";
      try {
        text = await fs.readFile(filePath, "utf8");
      } catch (err) {
        if (err.code !== "ENOENT") console.warn("[history] couldn't read", err);
      }
      // Finish a line cut off by a crash, so the next song gets its own.
      if (text && !text.endsWith("\n")) await write(() => fs.appendFile(filePath, "\n")).catch(() => {});
      for (const line of text.split("\n")) {
        const play = parsePlay(line);
        if (play) add(play);
      }
    },
    /** Deletes the saved songs and, with them, the badges. */
    async clear() {
      await write(() => fs.rm(filePath, { force: true }));
      badges = createBadgeTracker();
      songCount = 0;
    }
  };
}
