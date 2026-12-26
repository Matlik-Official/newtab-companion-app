import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Badge } from "../types/electron";
import { playBadgeSound } from "../lib/badge-sound";
import BadgeIcon from "./badge-icon";

const SHOW_MS = 6_000;

type Props = {
    badge: Badge | null;
    sound: boolean;
    onDone: () => void;
    onOpen: () => void;
};

/** Announces an unlocked badge. Waits while the window is hidden in the tray. */
export default function BadgeToast({ badge, sound, onDone, onOpen }: Props) {
    // The badge that already had its sound, so hiding the window doesn't repeat it.
    const playedFor = useRef<Badge | null>(null);

    useEffect(() => {
        if (!badge) return;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const update = () => {
            clearTimeout(timer);
            if (document.hidden) return;
            timer = setTimeout(onDone, SHOW_MS);
            if (playedFor.current === badge) return;
            playedFor.current = badge;
            if (sound) playBadgeSound(badge.hidden);
        };
        update();
        document.addEventListener("visibilitychange", update);
        return () => {
            clearTimeout(timer);
            document.removeEventListener("visibilitychange", update);
        };
    }, [badge, sound, onDone]);

    return (
        <div role="status" className="fixed bottom-4 right-4 z-40 no-drag">
            <AnimatePresence mode="wait">
                {badge && (
                    <motion.button
                        key={badge.id}
                        onClick={onOpen}
                        className={`flex w-72 items-center gap-3 rounded-lg p-3 text-left text-white backdrop-blur-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${badge.hidden ? "bg-gradient-to-br from-fuchsia-950/90 to-violet-950/90 shadow-[0_0_32px_rgb(168_85_247/0.5)] ring-1 ring-violet-300/50" : "bg-black/70 shadow-2xl"}`}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 16 }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                    >
                        <BadgeIcon id={badge.id} unlocked hidden={badge.hidden} />
                        <span className="min-w-0">
                            <span className={`block text-xs ${badge.hidden ? "text-violet-200" : "text-amber-300"}`}>{badge.hidden ? "Hidden badge unlocked" : "Badge unlocked"}</span>
                            <span className="block text-sm font-semibold">{badge.name}</span>
                            <span className="block text-xs text-white/70">{badge.description}</span>
                        </span>
                    </motion.button>
                )}
            </AnimatePresence>
        </div>
    );
}
