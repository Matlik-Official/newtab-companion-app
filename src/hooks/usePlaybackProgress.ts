import { useEffect, useState } from "react";
import type { NowPlaying } from "../types/electron";

const TICK_MS = 500;

/** Playback position, estimated between the player updates that arrive every few seconds. */
export function usePlaybackProgress(nowPlaying: NowPlaying | null) {
    const [positionMs, setPositionMs] = useState(nowPlaying?.progressMs ?? 0);

    useEffect(() => {
        const start = nowPlaying?.progressMs ?? 0;
        const receivedAt = Date.now();
        setPositionMs(start);
        if (!nowPlaying?.isPlaying) return;

        const t = setInterval(() => setPositionMs(start + Date.now() - receivedAt), TICK_MS);
        return () => clearInterval(t);
    }, [nowPlaying]);

    const durationMs = nowPlaying?.durationMs ?? 0;
    const clampedMs = Math.min(durationMs, Math.max(0, positionMs));
    return { positionMs: clampedMs, progress: durationMs > 0 ? clampedMs / durationMs : 0 };
}
