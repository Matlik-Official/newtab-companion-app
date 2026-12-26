import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, MicOff, Music, Newspaper, Search, Settings2, Shuffle, Trophy } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ImageTypes, NowPlaying } from '../types/electron';
import { useOS } from '../hooks/useOS';
import { Button } from './ui/button';
import ImmersiveSongData from './immersive-song-data';
import SyncedLyrics from './synced-lyrics';
import ImageSearch from './image-search';
import SeasonalEffects from './seasonal-effects';
import TopBar, { TopBarButton } from './top-bar';
import { getRandomImage } from '../lib/wallpaper-api';
import { pickMatchingWallpaper, prepareWallpapers, readPalette, type Palette } from '../lib/wallpaper-match';
import type { EffectSetting } from '../lib/season';
import { loadImage, type LoadedImage, type OverlayColors } from '../lib/load-image';

type ImmersivePlayingProps = {
    setShowNewTab: React.Dispatch<React.SetStateAction<boolean>>;
    nowPlaying: NowPlaying | null;
    showLyrics: boolean;
    matchWallpaper: boolean;
    onToggleLyrics: () => void;
    pinnedImage: ImageTypes | null;
    onPinImage: (image: ImageTypes | null) => void;
    onOpenSettings: () => void;
    onOpenBadges: () => void;
    seasonalEffect: EffectSetting;
    hasUnreadNews: boolean;
    hasNewBadges: boolean;
    hasNewSettings: boolean;
    onOpenNews: () => void;
};

export default function ImmersiveScreenSaver({ setShowNewTab, nowPlaying, showLyrics, matchWallpaper, onToggleLyrics, pinnedImage, onPinImage, onOpenSettings, onOpenBadges, seasonalEffect, hasUnreadNews, hasNewBadges, hasNewSettings, onOpenNews }: ImmersivePlayingProps) {
    const os = useOS();

    const refreshIntervalMs = 10_000;
    const fadeDuration = 0.7;          // image fade duration
    const scaleZoom = 1.02;            // image starts/ends slightly larger
    const authorOffsetMs = 1_000;       // early fade out & late fade in timing
    const slowLoadMs = 2_000;           // tell the user if an image takes longer than this

    const [currentImage, setCurrentImage] = useState<LoadedImage>();
    const [nextImage, setNextImage] = useState<LoadedImage>();
    const [isLoading, setIsLoading] = useState(false);
    const [lastSwitchAt, setLastSwitchAt] = useState<number | null>(null);
    const [showSearch, setShowSearch] = useState(false);
    const [isResuming, setIsResuming] = useState(false);
    const [isSlow, setIsSlow] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    const closeSearch = useCallback(() => setShowSearch(false), []);

    // Identifies the latest load, so a superseded download can't replace the image.
    const loadId = useRef(0);

    // Colours of the current album cover, while wallpapers should follow them.
    const [cover, setCover] = useState<{ url: string; palette: Palette } | null>(null);
    // The cover that the latest wallpaper was picked for.
    const pickedFor = useRef<string | null>(null);
    const coverUrl = matchWallpaper ? nowPlaying?.artworkUrl || null : null;

    const [isAuthorVisible, setIsAuthorVisible] = useState(true);
    const [shouldStartImageFade, setShouldStartImageFade] = useState(false);
    const [isFirstLoad, setIsFirstLoad] = useState(true);

const [authorColor, setAuthorColor] = useState<"white" | "black">("white");

    function applyOverlayColors(colors: OverlayColors) {
        setAuthorColor(colors.author);
    }

    // -------------------------------------------------------
    // Fetch + preload image
    // -------------------------------------------------------
    const fetchNewImage = () => {
        if (isLoading || nextImage || pinnedImage) return;
        const id = ++loadId.current;
        const onError = () => {
            if (id === loadId.current) setIsLoading(false);
        };
        setIsLoading(true);
        pickedFor.current = cover?.url ?? null;

        const match = cover && pickMatchingWallpaper(cover.palette);
        (match ? Promise.resolve(match) : getRandomImage())
            .then((image) => {
                if (id === loadId.current) preloadImage(image, id, onError);
            })
            .catch(onError);
    };

    const preloadImage = (image: ImageTypes, id: number, onError: () => void) => {
        loadImage(image)
            .then((loaded) => {
                if (id === loadId.current) setNextImage(loaded);
            })
            .catch(onError);
    };

    // -------------------------------------------------------
    // Follow the album cover's colours
    // -------------------------------------------------------
    useEffect(() => {
        if (!coverUrl) {
            setCover(null);
            return;
        }
        prepareWallpapers();
        let current = true;
        readPalette(coverUrl)
            .then((palette) => { if (current) setCover({ url: coverUrl, palette }); })
            // Without readable colours, the normal rotation carries on.
            .catch(() => { if (current) setCover(null); });
        return () => { current = false; };
    }, [coverUrl]);

    // Drop a wallpaper that is still loading for the previous cover.
    useEffect(() => {
        if (!cover || pinnedImage || nextImage || pickedFor.current === cover.url) return;
        loadId.current++;
        setIsLoading(false);
    }, [cover]);

    // -------------------------------------------------------
    // Show the pinned image, or go back to the random rotation
    // -------------------------------------------------------
    useEffect(() => {
        if (nextImage) return; // mid-transition; runs again once it finishes

        const id = ++loadId.current;
        setIsLoading(false);
        setLoadFailed(false);
        if (!pinnedImage || pinnedImage.id === currentImage?.id) return;

        let retry: ReturnType<typeof setTimeout> | undefined;
        const load = () => preloadImage(pinnedImage, id, () => {
            if (id !== loadId.current) return;
            setLoadFailed(true);
            retry = setTimeout(load, refreshIntervalMs);
        });
        setIsLoading(true);
        load();

        return () => clearTimeout(retry);
    }, [pinnedImage?.id, nextImage]);

    // -------------------------------------------------------
    // Slow-loading message. Only when the user is waiting for an image:
    // the normal rotation loads in the background and stays quiet.
    // -------------------------------------------------------
    const isWaiting = !nextImage && (
        !currentImage || isResuming || (!!pinnedImage && pinnedImage.id !== currentImage.id)
    );

    useEffect(() => {
        setIsSlow(false);
        if (!isWaiting) return;
        const t = setTimeout(() => setIsSlow(true), slowLoadMs);
        return () => clearTimeout(t);
    }, [isWaiting, pinnedImage?.id]);

    useEffect(() => {
        if (nextImage || pinnedImage) setIsResuming(false);
    }, [nextImage, pinnedImage?.id]);

    const loadingMessage = !isWaiting ? null
        : loadFailed ? "Couldn't load the image. Trying again…"
        : isSlow ? "Still loading the image…"
        : null;

    // Ignore downloads that finish after leaving this view.
    useEffect(() => () => { loadId.current++; }, []);

    // -------------------------------------------------------
    // Image + text cinematic timing logic
    // -------------------------------------------------------
    useEffect(() => {
        if (!nextImage) return;

        //
        // FIRST LOAD — immediate fade, no cinematic delays
        //
        if (isFirstLoad) {
            setShouldStartImageFade(true);
            applyOverlayColors(nextImage.colors);
            setIsAuthorVisible(true);

            const timeout = setTimeout(() => {
                setCurrentImage(nextImage);
                setNextImage(undefined);
                setIsLoading(false);
                setLastSwitchAt(Date.now());
                setIsFirstLoad(false);

            }, fadeDuration * 1000);

            return () => clearTimeout(timeout);
        }

        //
        // CINEMATIC MODE (after first fade)
        //

        // 1. Immediately hide author text
        setIsAuthorVisible(false);
        setShouldStartImageFade(false);

        // 2. Wait BEFORE starting image fade
        const beforeFadeTimeout = setTimeout(() => {

            setShouldStartImageFade(true); // now allow fade-in
            applyOverlayColors(nextImage.colors);

            // 3. Wait image fade time
            const afterFadeTimeout = setTimeout(() => {

                // Swap images
                setCurrentImage(nextImage);
                setNextImage(undefined);
                setIsLoading(false);
                setLastSwitchAt(Date.now());

                // 4. Wait BEFORE showing author text again
                setTimeout(() => {
                    setIsAuthorVisible(true);
                }, authorOffsetMs);

            }, fadeDuration * 1000);

            return () => clearTimeout(afterFadeTimeout);

        }, authorOffsetMs);

        return () => clearTimeout(beforeFadeTimeout);

    }, [nextImage]);

    // Count the wallpapers that were really on screen, not those behind the tray.
    useEffect(() => {
        if (!currentImage || document.hidden) return;
        const { id, author } = currentImage;
        window.electronAPI?.reportActivity?.("wallpaper-seen", { id, author });
    }, [currentImage?.id]);

    // -------------------------------------------------------
    // Automatic refresh timer
    // -------------------------------------------------------
    useEffect(() => {
        if (isLoading || nextImage || pinnedImage) return;

        const now = Date.now();
        const elapsed = lastSwitchAt ? now - lastSwitchAt : refreshIntervalMs;
        // A new cover gets a matching wallpaper right away.
        const isNewCover = !!cover && cover.url !== pickedFor.current;
        const wait = lastSwitchAt && !isNewCover ? Math.max(refreshIntervalMs - elapsed, 0) : 0;

        const t = setTimeout(fetchNewImage, wait);
        return () => clearTimeout(t);

    }, [lastSwitchAt, isLoading, nextImage, pinnedImage?.id, cover]);


    return (
        <main className="relative min-h-dvh max-h-dvh w-full bg-slate-950 text-slate-50 flex flex-col overflow-hidden">

            {/* ------------------------------------------
                TOP BAR
            ------------------------------------------- */}
            <TopBar
                left={
                    <motion.p
                        className="text-xs font-medium"
                        initial={{ opacity: 0 }}
                        animate={{
                            opacity: isAuthorVisible ? 0.4 : 0,
                            color: authorColor === "white" ? "#ffffff" : "#000000"
                        }}
                        transition={{ duration: 0.6, ease: "easeInOut" }}
                    >
                        {currentImage?.author ?? ""}
                    </motion.p>
                }
            >
                {pinnedImage && (
                    <TopBarButton
                        label="Resume random images"
                        onClick={() => {
                            setIsResuming(true);
                            onPinImage(null);
                        }}
                    >
                        <Shuffle className="h-4 w-4" />
                    </TopBarButton>
                )}
                <TopBarButton label="Search images" onClick={() => setShowSearch(true)}>
                    <Search className="h-4 w-4" />
                </TopBarButton>
                <TopBarButton label={showLyrics ? "Hide lyrics" : "Show lyrics"} onClick={onToggleLyrics}>
                    {showLyrics ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                </TopBarButton>
                <TopBarButton label={hasUnreadNews ? "What's new (unread)" : "What's new"} dot={hasUnreadNews} onClick={onOpenNews}>
                    <Newspaper className="h-4 w-4" />
                </TopBarButton>
                <TopBarButton label={hasNewBadges ? "Badges (new)" : "Badges"} dot={hasNewBadges} onClick={onOpenBadges}>
                    <Trophy className="h-4 w-4" />
                </TopBarButton>
                <TopBarButton label={hasNewSettings ? "Settings (new)" : "Settings"} dot={hasNewSettings} onClick={onOpenSettings}>
                    <Settings2 className="h-4 w-4" />
                </TopBarButton>
                <TopBarButton label="Open music screen" onClick={() => setShowNewTab(false)}>
                    <Music className="h-4 w-4" />
                </TopBarButton>
            </TopBar>

            <div className='absolute bottom-0 left-0 right-0 flex items-end justify-between z-10 p-4'>
                <div className="shrink-0">
                    {nowPlaying && <ImmersiveSongData nowPlaying={nowPlaying} showLyrics={showLyrics} />}
                </div>
            </div>

            {/* ------------------------------------------
                IMAGE CROSSFADE (Framer Motion)
            ------------------------------------------- */}
            <div className="relative h-svh w-svw overflow-hidden">
                <AnimatePresence>
                    {!currentImage && (
                        <motion.div
                            key="loading"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: fadeDuration, ease: "easeInOut" }}
                            className="absolute inset-0 flex items-center justify-center"
                        >
                            <div className="flex gap-2">
                                {[0, 1, 2].map((i) => (
                                    <motion.div
                                        key={i}
                                        className="w-1.5 h-1.5 rounded-full bg-white/40"
                                        animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.2, 0.8] }}
                                        transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2, ease: "easeInOut" }}
                                    />
                                ))}
                            </div>
                        </motion.div>
                    )}

                    {[currentImage, shouldStartImageFade ? nextImage : null]
                        .filter(Boolean)
                        .map((img) => (
                            <motion.img
                                key={img!.id}
                                crossOrigin={img!.crossOrigin}
                                src={img!.original_image}
                                alt=""
                                className="absolute inset-0 h-full w-full object-cover"
                                initial={{ opacity: 0, scale: scaleZoom }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: scaleZoom }}
                                transition={{ duration: fadeDuration, ease: "easeInOut" }}
                            />
                        ))}
                </AnimatePresence>
                <SeasonalEffects setting={seasonalEffect} />
            </div>

            <div role="status" className="absolute inset-x-0 bottom-6 z-20 flex justify-center pointer-events-none">
                <AnimatePresence>
                    {loadingMessage && (
                        <motion.p
                            className="rounded-full bg-black/60 px-3 py-1.5 text-xs text-white/90 backdrop-blur-sm"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.3, ease: "easeInOut" }}
                        >
                            {loadingMessage}
                        </motion.p>
                    )}
                </AnimatePresence>
            </div>

            {showSearch && (
                <ImageSearch
                    selectedId={pinnedImage?.id ?? null}
                    onSelect={(image) => {
                        onPinImage(image);
                        closeSearch();
                    }}
                    onClose={closeSearch}
                />
            )}
        </main>
    );
}
