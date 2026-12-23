import axios from "axios";

const API_BASE = process.env.CIDER_API_BASE || "http://localhost:10767/api/v1";
// Positions read closer together than this are too close to compare.
const MIN_COMPARE_MS = 1000;
const debug = (...args) => {
  if (process.env.CIDER_DEBUG === "1") {
    console.log("[cider]", ...args);
  }
};

function mapNowPlaying(info = {}) {
  const artTemplate = info.artwork?.url || "";
  const artworkUrl = artTemplate.replace("{w}", "512").replace("{h}", "512");
  const durationMs =
    typeof info.durationInMillis === "number" ? info.durationInMillis : 0;
  const progressMs =
    typeof info.currentPlaybackTime === "number"
      ? Math.max(0, Math.floor(info.currentPlaybackTime * 1000))
      : 0;
  return {
    title: info.name || "",
    artist: info.artistName || "",
    album: info.albumName || "",
    artworkUrl,
    progressMs,
    durationMs,
    source: "cider"
  };
}

export function createCiderService({ getToken } = {}) {
  // Last position seen, used to spot a pause when Cider doesn't report one.
  let last = null;

  async function get(path) {
    const token = typeof getToken === "function" ? await getToken() : "";
    const headers = token ? { apptoken: token } : {};
    return axios.get(`${API_BASE}/playback/${path}`, { timeout: 500, headers });
  }

  /** @returns {Promise<boolean|null>} null if Cider gives no usable answer */
  async function fetchIsPlaying() {
    try {
      const resp = await get("is-playing");
      return typeof resp.data?.is_playing === "boolean" ? resp.data.is_playing : null;
    } catch (err) {
      debug("is-playing failed", err?.message || err);
      return null;
    }
  }

  /** A song whose position hasn't moved since the previous poll is paused. */
  function isPositionMoving({ title, artist, progressMs }) {
    const now = Date.now();
    const key = `${title}|${artist}`;
    if (last?.key !== key) {
      last = { key, progressMs, at: now, moving: true };
    } else if (now - last.at >= MIN_COMPARE_MS) {
      last = { key, progressMs, at: now, moving: progressMs !== last.progressMs };
    }
    return last.moving;
  }

  async function fetchNowPlaying() {
    const resp = await get("now-playing");
    if (resp.data?.status !== "ok" || !resp.data?.info) {
      debug("unexpected response", resp.data);
      return null;
    }
    return mapNowPlaying(resp.data.info);
  }

  return {
    id: "cider",
    async isAvailable() {
      try {
        const np = await fetchNowPlaying();
        return !!np;
      } catch (err) {
        debug("availability check failed", err?.message || err);
        return false;
      }
    },
    async getNowPlaying() {
      try {
        const [np, reported] = await Promise.all([fetchNowPlaying(), fetchIsPlaying()]);
        if (!np) return null;
        const moving = isPositionMoving(np);
        return { ...np, isPlaying: reported ?? moving };
      } catch (err) {
        debug("getNowPlaying failed", err?.message || err);
        return null;
      }
    }
  };
}
