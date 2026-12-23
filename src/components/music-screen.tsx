import { AnimatePresence, motion } from "framer-motion";
import { Music, Pause } from "lucide-react";
import type { NowPlaying } from "../types/electron";
import { usePlaybackProgress } from "../hooks/usePlaybackProgress";
import { MarqueeText } from "./marquee-text";
import SyncedLyrics from "./synced-lyrics";

const SOURCE_NAMES = { spotify: "Spotify", cider: "Cider", none: "" };

function formatTime(ms: number) {
    const total = Math.floor(ms / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = String(total % 60).padStart(2, "0");
    return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/** Blurred copy of the artwork that fills the window behind the player. */
export function MusicBackdrop({ artworkUrl }: { artworkUrl?: string }) {
    return (
        <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
            <AnimatePresence>
                {artworkUrl && (
                    <motion.img
                        key={artworkUrl}
                        src={artworkUrl}
                        alt=""
                        className="absolute inset-0 h-full w-full scale-125 object-cover blur-3xl"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 1, ease: "easeInOut" }}
                    />
                )}
            </AnimatePresence>
            {/* Keeps white text readable over bright artwork. */}
            <div className="absolute inset-0 bg-slate-950/70" />
        </div>
    );
}

export default function MusicScreen({ nowPlaying, showLyrics }: { nowPlaying: NowPlaying | null; showLyrics: boolean }) {
    const { positionMs, progress } = usePlaybackProgress(nowPlaying);

    if (!nowPlaying?.title) {
        return (
            <div className="relative flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
                <Music className="mb-2 h-8 w-8 text-slate-500" />
                <p className="text-lg font-semibold">Nothing playing</p>
                <p className="text-sm text-slate-400">Play a song in Spotify or Cider and it will show up here.</p>
            </div>
        );
    }

    const isPaused = !nowPlaying.isPlaying;

    return (
        <div className="relative flex min-h-0 flex-1 items-center justify-center gap-20 px-12 py-14">
            <div className="w-[340px] shrink-0">
                <div className="relative aspect-square overflow-hidden rounded-xl bg-white/10 shadow-2xl">
                    {nowPlaying.artworkUrl ? (
                        <img
                            src={nowPlaying.artworkUrl}
                            alt=""
                            className={`h-full w-full object-cover transition-opacity duration-300 ${isPaused ? "opacity-40" : ""}`}
                        />
                    ) : (
                        !isPaused && <Music className="absolute inset-0 m-auto h-16 w-16 text-white/40" />
                    )}
                    {isPaused && (
                        <Pause role="img" aria-label="Paused" className="absolute inset-0 m-auto h-14 w-14 fill-current" />
                    )}
                </div>

                <MarqueeText text={nowPlaying.title} className="mt-6 text-2xl font-bold" />
                <p className="mt-1 truncate text-base font-medium text-white/80">{nowPlaying.artist}</p>
                <p className="mt-0.5 truncate text-sm text-white/60">{nowPlaying.album}</p>

                {nowPlaying.durationMs > 0 && (
                    <>
                        <div className="mt-5 h-1 overflow-hidden rounded-full bg-white/20">
                            <div
                                key={`${nowPlaying.title}-${nowPlaying.artist}`}
                                className={`h-full rounded-full transition-[width] duration-500 ease-linear ${isPaused ? "bg-white/50" : "bg-white"}`}
                                style={{ width: `${progress * 100}%` }}
                            />
                        </div>
                        <div className="mt-2 flex justify-between text-xs tabular-nums text-white/70">
                            <span>{formatTime(positionMs)}</span>
                            <span>{SOURCE_NAMES[nowPlaying.source]}</span>
                            <span>{formatTime(nowPlaying.durationMs)}</span>
                        </div>
                    </>
                )}
            </div>

            {/* Renders nothing when the song has no lyrics, which centres the artwork. */}
            {showLyrics && (
                <SyncedLyrics
                    nowPlaying={nowPlaying}
                    animationDuration={0.3}
                    visibleLinesCount={7}
                    className="h-[440px] w-[480px] justify-center gap-4"
                    lineClassName="text-2xl font-bold leading-snug"
                />
            )}
        </div>
    );
}
