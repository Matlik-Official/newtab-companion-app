import { useEffect, useState } from "react";
import type { NowPlaying } from "../types/electron";

const TICK_MS = 500;

/** Playback progress (0–1), estimated between the player updates that arrive every few seconds. */
export function usePlaybackProgress(nowPlaying: NowPlaying | null): number {
    const [positionMs, setPositionMs] = useState(nowPlaying?.progressMs ?? 0);

    useEffect(() => {
        const start = nowPlaying?.progressMs ?? 0;
        const receivedAt = Date.now();
        setPositionMs(start);
        if (!nowPlaying?.isPlaying) return;

        const t = setInterval(() => setPositionMs(start + Date.now() - receivedAt), TICK_MS);
        return () => clearInterval(t);
    }, [nowPlaying]);

    if (!nowPlaying?.durationMs) return 0;
    return Math.min(1, Math.max(0, positionMs / nowPlaying.durationMs));
}
