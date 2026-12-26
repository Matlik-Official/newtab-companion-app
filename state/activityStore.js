import fs from "node:fs";
import path from "node:path";
import { forDisplay } from "./achievements.js";
import { APP_BADGES, emptyActivity } from "./appBadges.js";
import { EVENTS } from "./events.js";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** A longer gap between playback readings means the computer was asleep. */
const ASLEEP_AFTER_MS = 5 * MINUTE_MS;

function today() {
  const now = new Date();
  return Math.floor((now.getTime() - now.getTimezoneOffset() * MINUTE_MS) / DAY_MS);
}

/**
 * Keeps track of what the user does in the app, and the badges earned with it.
 * The file stays on this computer: the local API doesn't expose it.
 * @param {object} params
 * @param {string} params.storageDir
 * @param {import("node:events").EventEmitter} params.eventBus
 * @param {() => Promise<import("./types.js").Settings>} params.getSettings
 * @param {string} params.appVersion
 * @param {() => boolean} params.isWindowVisible
 */
export function createActivityStore({ storageDir, eventBus, getSettings, appVersion, isWindowVisible }) {
  const filePath = path.join(storageDir, "activity.json");
  let activity = emptyActivity();
  /** @type {import("./types.js").Settings} */
  let settings;

  // Only for badges about a stretch of time, so these aren't saved.
  let recentPins = [];
  let recentLyrics = [];
  let runningSince = null;
  let silentSince = null;
  let lastReadingAt = null;

  function save() {
    try {
      // Replace the file in one step, so a crash can't leave half of it.
      fs.writeFileSync(`${filePath}.tmp`, JSON.stringify(activity), "utf8");
      fs.renameSync(`${filePath}.tmp`, filePath);
    } catch (err) {
      console.warn("[activity] couldn't write", err);
    }
  }

  /** @param {() => boolean|void} change Returns false if nothing changed */
  function record(change) {
    if (!settings?.saveActivity || change() === false) return;
    const unlocked = APP_BADGES
      .filter(({ id, goal, progress }) => !activity.unlocked[id] && progress(activity) >= goal)
      .map(({ id }) => id);
    for (const id of unlocked) activity.unlocked[id] = Date.now();
    save();
    if (unlocked.length > 0) eventBus.emit(EVENTS.ACHIEVEMENTS, { unlocked });
  }

  function addOnce(list, value) {
    if (list.includes(value)) return false;
    list.push(value);
  }

  const add = (name) => {
    activity.counts[name] = (activity.counts[name] ?? 0) + 1;
  };

  /** Saves the most times something happened within a minute. */
  function addToBurst(times, name) {
    const now = Date.now();
    const recent = [...times.filter((time) => now - time < MINUTE_MS), now];
    record(() => {
      if (recent.length <= (activity.counts[name] ?? 0)) return false;
      activity.counts[name] = recent.length;
    });
    return recent;
  }

  eventBus.on(EVENTS.SETTINGS_UPDATED, (next) => {
    const previous = settings;
    settings = next;
    if (!previous) return;
    if (next.pinnedImage && next.pinnedImage.id !== previous.pinnedImage?.id) {
      record(() => addOnce(activity.pinned, next.pinnedImage.id));
      recentPins = addToBurst(recentPins, "mostPinsInMinute");
    }
    if (next.showLyrics !== previous.showLyrics) {
      recentLyrics = addToBurst(recentLyrics, "mostLyricsInMinute");
    }
  });

  // Playback is read every few seconds, also when nothing plays.
  eventBus.on(EVENTS.NOW_PLAYING, ({ isPlaying }) => {
    const now = Date.now();
    if (lastReadingAt === null || now - lastReadingAt > ASLEEP_AFTER_MS) {
      runningSince = now;
      silentSince = null;
    }
    lastReadingAt = now;

    if (now - runningSince >= DAY_MS) {
      runningSince = now;
      record(() => add("fullDaysRunning"));
    }
    if (isPlaying || !isWindowVisible()) {
      silentSince = null;
    } else {
      silentSince ??= now;
      if (now - silentSince >= HOUR_MS) {
        silentSince = now;
        record(() => add("silentHours"));
      }
    }
  });

  eventBus.on(EVENTS.OVERLAY_USED, () => record(() => addOnce(activity.overlayDays, today())));

  /** Things only the window knows about. */
  const reports = {
    "wallpaper-seen": ({ id, author } = {}) => {
      if (!Number.isInteger(id) || typeof author !== "string" || id in activity.wallpapers) return false;
      activity.wallpapers[id] = author;
    },
    "badges-opened": () => add("badgesOpened"),
    "search-empty": () => add("emptySearches"),
    "version-clicked": () => add("versionClicks")
  };

  return {
    async load() {
      settings = await getSettings();
      try {
        activity = { ...emptyActivity(), ...JSON.parse(fs.readFileSync(filePath, "utf8")) };
      } catch (err) {
        if (err.code !== "ENOENT") console.warn("[activity] couldn't read", err);
      }
      record(() => {
        if (activity.appVersion === appVersion) return false;
        if (activity.appVersion) add("updates");
        activity.appVersion = appVersion;
      });
    },
    get: () =>
      forDisplay(
        APP_BADGES.map(({ progress, ...badge }) => ({
          ...badge,
          best: progress(activity),
          unlockedAt: activity.unlocked[badge.id] ?? null
        }))
      ),
    windowOpened: () => record(() => addOnce(activity.openDays, today())),
    wentFullscreen: () => record(() => add("fullscreen")),
    /** @param {string} type @param {unknown} [data] */
    report(type, data) {
      if (Object.hasOwn(reports, type)) record(() => reports[type](data ?? undefined));
    },
    clear() {
      activity = { ...emptyActivity(), appVersion };
      recentPins = [];
      recentLyrics = [];
      runningSince = silentSince = lastReadingAt = null;
      fs.rmSync(filePath, { force: true });
    }
  };
}
