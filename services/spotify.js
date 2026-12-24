import axios from "axios";
import { default as cuid } from "cuid";
import { ensureAccessToken, hasTokens } from "./spotifyTokens.js";

const debug = (...args) => {
  if (process.env.SPOTIFY_DEBUG === "1") {
    console.log("[spotify]", ...args);
  }
};

/**
 * Spotify answers 403 when it won't serve the app at all, for example when the
 * app's owner has no Premium. Logging in again doesn't help.
 * @returns {"owner-premium" | "refused"}
 */
function refusalReason(data) {
  const message = typeof data === "string" ? data : data?.error?.message || "";
  return /premium/i.test(message) && /owner/i.test(message) ? "owner-premium" : "refused";
}

export function createSpotifyService() {
  let problem = null;
  let lastFailure = null;

  return {
    id: "spotify",
    /** Why Spotify is refusing the app, or null if it isn't. */
    getProblem: () => problem,
    async isAvailable() {
      const hasCreds = await hasTokens();
      debug("token check", hasCreds ? "found" : "missing");
      return hasCreds;
    },
    async getNowPlaying() {
      const token = await ensureAccessToken({
        clientId: process.env.SPOTIFY_CLIENT_ID
      });
      if (!token) {
        console.warn(
          "[spotify] no valid access token. Run Spotify login/link flow from the app."
        );
        return null;
      }

      try {
        debug("calling currently-playing");
        const resp = await axios.get(
          "https://api.spotify.com/v1/me/player/currently-playing",
          {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 10_000
          }
        );
        problem = null;
        lastFailure = null;
        if (resp.status === 204) {
          debug("no content (nothing playing)");
          return null;
        }
        if (!resp.data || !resp.data.item) return null;
        const item = resp.data.item;
        return {
          title: item.name,
          artist: item.artists?.map((a) => a.name).join(", ") || "",
          album: item.album?.name || "",
          artworkUrl: item.album?.images?.[0]?.url || "",
          progressMs: resp.data.progress_ms ?? 0,
          durationMs: item.duration_ms ?? 0,
          isPlaying: resp.data.is_playing ?? false,
          source: "spotify",
          id: cuid()
        };
      } catch (err) {
        const status = err?.response?.status;
        // Offline or a server error says nothing about access, so keep the last answer.
        if (status === 403) problem = refusalReason(err.response.data);
        // This runs every few seconds: only log when the failure changes.
        const failure = String(status ?? err?.code);
        if (failure !== lastFailure) {
          console.warn("[spotify] getNowPlaying failed", failure, err?.response?.data);
          lastFailure = failure;
        }
        return null;
      }
    }
  };
}
