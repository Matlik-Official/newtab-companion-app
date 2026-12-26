import fs from "node:fs/promises";
import path from "node:path";
import { EVENTS } from "./events.js";
import { defaultSettings } from "./types.js";

/**
 * Settings missing from the saved file were added by an update since it was
 * written. A new install has no file, so nothing is marked as new there.
 */
function findUnseen(saved) {
  const known = Array.isArray(saved.unseenSettings) ? saved.unseenSettings : [];
  return Object.keys(defaultSettings).filter(
    (name) => name !== "unseenSettings" && (known.includes(name) || !(name in saved))
  );
}

/**
 * @param {object} params
 * @param {string} params.storageDir
 * @param {import("node:events").EventEmitter} params.eventBus
 */
export function createSettingsStore({ storageDir, eventBus }) {
  const filePath = path.join(storageDir, "settings.json");
  /** @type {import("./types.js").Settings} */
  let cached = { ...defaultSettings };

  async function load() {
    try {
      const buf = await fs.readFile(filePath, "utf8");
      const saved = JSON.parse(buf);
      cached = { ...defaultSettings, ...saved, unseenSettings: findUnseen(saved) };
      // Saving fills in the missing settings, so keep the list of them too.
      if (Object.keys(defaultSettings).some((name) => !(name in saved))) await save(cached);
    } catch (err) {
      cached = { ...defaultSettings };
      await save(cached);
    }
    return cached;
  }

  async function save(settings) {
    cached = { ...defaultSettings, ...settings };
    await fs.mkdir(storageDir, { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(cached, null, 2), "utf8");
    eventBus.emit(EVENTS.SETTINGS_UPDATED, cached);
    return cached;
  }

  return {
    async get() {
      return cached;
    },
    async load() {
      return load();
    },
    /**
     * @param {Partial<import("./types.js").Settings>} next
     */
    async update(next) {
      return save({ ...cached, ...next });
    },
    path: filePath
  };
}
