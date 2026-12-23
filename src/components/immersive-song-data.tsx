import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Pause } from 'lucide-react';
import { NowPlaying } from '../types/electron';
import { usePlaybackProgress } from '../hooks/usePlaybackProgress';
import { MarqueeText } from './marquee-text';
import SyncedLyrics from './synced-lyrics';

type ImmersiveSongDataProps = {
    nowPlaying: NowPlaying | null;
    showLyrics: boolean;
    animationDuration?: number;
};

export default function ImmersiveSongData({ nowPlaying, showLyrics, animationDuration = 1 }: ImmersiveSongDataProps) {
    const [displayTrack, setDisplayTrack] = useState<NowPlaying | null>(nowPlaying);
    const prefersReducedMotion = useReducedMotion();
    const { progress } = usePlaybackProgress(nowPlaying);
    const isPaused = !!nowPlaying && !nowPlaying.isPlaying;
    const titleContainerRef = useRef<HTMLDivElement | null>(null);
    const [titleScrollDistance, setTitleScrollDistance] = useState(0);

    // Keep the last known track to avoid flicker when data briefly disappears.
    useEffect(() => {
        if (nowPlaying) {
            setDisplayTrack(nowPlaying);
        }
    }, [nowPlaying]);

    const artwork = displayTrack?.artworkUrl || 'https://newtab.matlikofficial.com/logo.png';
    const alt = displayTrack ? `${displayTrack.title} by ${displayTrack.artist}` : 'Now playing artwork';
    const contentKey = displayTrack
        ? `${displayTrack.title}-${displayTrack.artist}-${displayTrack.album}-${displayTrack.artworkUrl}`
        : 'no-track';

    const transition = { duration: animationDuration, ease: [0.25, 0.1, 0.25, 1] as const };

    const baseInitial = prefersReducedMotion
        ? { opacity: 0 }
        : { opacity: 0, x: 40, scale: 0.98, filter: 'blur(6px)' };
    const baseAnimate = prefersReducedMotion
        ? { opacity: 1 }
        : { opacity: 1, x: 0, scale: 1, filter: 'blur(0px)' };
    const baseExit = prefersReducedMotion
        ? { opacity: 0 }
        : { opacity: 0, x: -40, scale: 0.98, filter: 'blur(6px)' };

    const marqueeDuration = Math.max(6, titleScrollDistance / 25);

    return (
        <div className="flex gap-4 h-fit w-fit rounded-lg relative items-center">
            <AnimatePresence mode="popLayout">
                {nowPlaying?.title ? (
                    <div
                        className="relative flex items-center gap-4 h-fit w-fit rounded-lg"
                    >
                        <div className="relative p-4 flex flex-col gap-4 h-full w-fit overflow-hidden rounded-lg bg-black/60 text-white backdrop-blur-md">
                            {/* Lyrics */}
                            {showLyrics && (
                                <SyncedLyrics
                                    nowPlaying={nowPlaying}
                                    animationDuration={0.3}
                                />
                            )}

                            {/* Song data */}
                            <motion.div
                                key={contentKey}
                                initial={baseInitial}
                                animate={baseAnimate}
                                exit={baseExit}
                                transition={transition}
                                className='flex gap-4 items-center'
                            >
                                <div className="relative h-16 w-16 shrink-0">
                                    {/* <img
                                        src={artwork}
                                        alt={alt}
                                        className="absolute inset-0 h-full w-full rounded-full object-cover blur-sm scale-110 opacity-80"
                                    /> */}
                                    <img
                                        src={artwork}
                                        alt={alt}
                                        className={`absolute inset-0 h-full w-full rounded-md object-cover shadow-lg transition-opacity duration-300 ${isPaused ? "opacity-40" : ""}`}
                                    />
                                    {isPaused && (
                                        <Pause
                                            role="img"
                                            aria-label="Paused"
                                            className="absolute inset-0 m-auto h-6 w-6 fill-current"
                                        />
                                    )}
                                </div>
                                <div className="min-w-[220px] max-w-[320px] w-full rounded-l-md rounded-r-full flex flex-col justify-center gap-0.5">
                                    <div ref={titleContainerRef} className="relative overflow-hidden text-xl font-bold">
                                        <MarqueeText text={displayTrack?.title ?? '-'} />
                                    </div>
                                    <p className="text-sm font-semibold opacity-70">
                                        {displayTrack?.artist ?? '-'}
                                    </p>
                                </div>
                            </motion.div>

                            {/* Progress */}
                            {nowPlaying.durationMs > 0 && (
                                <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/20">
                                    <div
                                        key={contentKey}
                                        className={`h-full transition-[width] duration-500 ease-linear ${isPaused ? "bg-white/40" : "bg-white/90"}`}
                                        style={{ width: `${progress * 100}%` }}
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                ) : null}
            </AnimatePresence>
        </div>
    );
}