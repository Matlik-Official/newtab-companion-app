import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { playNewYearTune, stopNewYearTune } from "../lib/new-year-tune";
import { playTick } from "../lib/tick-sound";

const COUNT_FROM_S = 60;
const FINALE_S = 10;
const GREETING_S = 60;
/** Someone who opens the app later than this doesn't get the tune. */
const TUNE_WITHIN_MS = 3000;
const IDLE_CHECK_MS = 30_000;

const GOLD = "bg-gradient-to-b from-amber-50 via-amber-200 to-amber-500 bg-clip-text text-transparent";

type Moment = { secondsLeft: number; year: number } | { year: number } | null;

function momentAt(now: Date): Moment {
    const year = now.getFullYear();
    const secondsLeft = Math.ceil((new Date(year + 1, 0, 1).getTime() - now.getTime()) / 1000);
    if (secondsLeft <= COUNT_FROM_S) return { secondsLeft, year: year + 1 };
    const sinceNewYear = (now.getTime() - new Date(year, 0, 1).getTime()) / 1000;
    return sinceNewYear < GREETING_S ? { year } : null;
}

/** Changes exactly on the second, and never sleeps past the start of the countdown. */
function msUntilNextCheck(now: Date, moment: Moment) {
    if (moment) return 1000 - now.getMilliseconds();
    const start = new Date(now.getFullYear() + 1, 0, 1).getTime() - COUNT_FROM_S * 1000;
    return Math.min(IDLE_CHECK_MS, Math.max(start - now.getTime(), 0) + 1);
}

/** A clock face with a mark for each second that is left. */
function Dial({ secondsLeft, year, sound }: { secondsLeft: number; year: number; sound: boolean }) {
    const reducedMotion = useReducedMotion();
    const isFinale = secondsLeft <= FINALE_S;

    useEffect(() => {
        if (sound) playTick(secondsLeft % 2 === 1, isFinale);
    }, [secondsLeft, isFinale, sound]);

    return (
        <motion.div
            className="absolute flex h-[min(58vh,58vw)] w-[min(58vh,58vw)] items-center justify-center"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: isFinale && !reducedMotion ? 1.2 : 1 }}
            exit={{ opacity: 0, scale: reducedMotion ? 1 : 2.2 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
        >
            <svg viewBox="-100 -100 200 200" className="absolute inset-0 h-full w-full overflow-visible">
                {Array.from({ length: COUNT_FROM_S }, (_, i) => {
                    const isLeft = i < secondsLeft;
                    const isLast = i < FINALE_S;
                    return (
                        <line
                            key={i}
                            y1={isLeft ? -84 : -88}
                            y2={-96}
                            transform={`rotate(${i * 6})`}
                            strokeWidth={isLast ? 2.4 : 1.6}
                            strokeLinecap="round"
                            className={`transition-[stroke] duration-500 ${!isLeft ? "stroke-white/15" : isLast ? "stroke-amber-300" : "stroke-white/90"}`}
                        />
                    );
                })}
                {isFinale && !reducedMotion && (
                    <motion.circle
                        key={secondsLeft}
                        r={96}
                        fill="none"
                        strokeWidth={1.5}
                        className="stroke-amber-200"
                        initial={{ opacity: 0.8, scale: 1 }}
                        animate={{ opacity: 0, scale: 1.45 }}
                        transition={{ duration: 0.95, ease: "easeOut" }}
                    />
                )}
            </svg>
            <div className="flex flex-col items-center">
                <AnimatePresence mode="popLayout" initial={false}>
                    <motion.p
                        key={secondsLeft}
                        className={`font-semibold tabular-nums leading-none tracking-tight ${isFinale ? `text-[min(32vh,32vw)] ${GOLD}` : "text-[min(22vh,22vw)] text-white"}`}
                        // The last ten drop in from the front, the others roll past.
                        initial={reducedMotion ? false : isFinale ? { opacity: 0, scale: 1.9 } : { opacity: 0, y: "35%" }}
                        animate={{ opacity: 1, scale: 1, y: "0%" }}
                        exit={reducedMotion ? { opacity: 0, transition: { duration: 0 } } : isFinale ? { opacity: 0, scale: 0.5 } : { opacity: 0, y: "-35%" }}
                        transition={isFinale ? { type: "spring", stiffness: 320, damping: 20 } : { duration: 0.3, ease: "easeOut" }}
                    >
                        {secondsLeft}
                    </motion.p>
                </AnimatePresence>
                {!isFinale && <p className="mt-[1vh] text-[min(3.4vh,3.4vw)] font-medium text-white/80">until {year}</p>}
            </div>
        </motion.div>
    );
}

/** One golden digit, with a gleam that passes over the whole year from left to right. */
function GoldDigit({ digit, index }: { digit: string; index: number }) {
    const reducedMotion = useReducedMotion();
    return (
        <motion.span
            className="block h-[1em] bg-clip-text text-transparent"
            style={{
                backgroundImage: "linear-gradient(110deg, transparent 42%, white 50%, transparent 58%), linear-gradient(to bottom, #fffbeb, #fde68a, #f59e0b)",
                backgroundSize: "300% 100%, 100% 100%",
                backgroundPosition: "100% 0%, 0% 0%",
            }}
            animate={reducedMotion ? undefined : { backgroundPosition: ["100% 0%, 0% 0%", "0% 0%, 0% 0%"] }}
            transition={{ delay: 1.8 + index * 0.16, duration: 1.1, ease: "easeInOut", repeat: Infinity, repeatDelay: 2.6 }}
        >
            {digit}
        </motion.span>
    );
}

/** The old year, whose digits roll over to the new one. */
function Greeting({ year, sound }: { year: number; sound: boolean }) {
    const reducedMotion = useReducedMotion();
    const oldDigits = String(year - 1);

    // Not stopped when this disappears, so it plays on if the user switches screens.
    useEffect(() => {
        if (!sound) stopNewYearTune();
        else if (Date.now() - new Date(year, 0, 1).getTime() < TUNE_WITHIN_MS) playNewYearTune();
    }, [sound, year]);

    return (
        <motion.div className="absolute flex flex-col items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
            <p aria-label="Happy New Year" className="text-[min(8vh,6vw)] font-semibold leading-tight text-white [text-shadow:0_2px_16px_rgb(0_0_0/0.8)]">
                {[..."Happy New Year"].map((letter, i) => (
                    <motion.span
                        key={i}
                        aria-hidden="true"
                        className="inline-block whitespace-pre"
                        initial={reducedMotion ? false : { opacity: 0, y: "60%", scale: 0.6 }}
                        animate={{ opacity: 1, y: "0%", scale: 1 }}
                        transition={{ delay: 1 + i * 0.05, type: "spring", stiffness: 260, damping: 14 }}
                    >
                        {letter}
                    </motion.span>
                ))}
            </p>
            <motion.p
                aria-label={String(year)}
                className="flex text-[min(44vh,34vw)] font-bold tabular-nums leading-none tracking-tight drop-shadow-[0_0_40px_rgb(251_191_36/0.45)]"
                initial={reducedMotion ? false : { scale: 0.7 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 140, damping: 11 }}
            >
                {[...String(year)].map((digit, i) => (
                    <span key={i} aria-hidden="true" className="h-[1em] overflow-hidden">
                        {digit === oldDigits[i] || reducedMotion ? (
                            <GoldDigit digit={digit} index={i} />
                        ) : (
                            <motion.span
                                className="block"
                                initial={{ y: "0%" }}
                                animate={{ y: "-50%" }}
                                transition={{ delay: 0.35, duration: 0.9, ease: [0.7, 0, 0.2, 1] }}
                            >
                                <GoldDigit digit={oldDigits[i]} index={i} />
                                <GoldDigit digit={digit} index={i} />
                            </motion.span>
                        )}
                    </span>
                ))}
            </motion.p>
        </motion.div>
    );
}

/** Counts down the last minute of the year, then wishes a happy new one. */
export default function NewYearCountdown({ sound }: { sound: boolean }) {
    const [moment, setMoment] = useState<Moment>(() => momentAt(new Date()));

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        const check = () => {
            const now = new Date();
            const next = momentAt(now);
            setMoment((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
            timer = setTimeout(check, msUntilNextCheck(now, next));
        };
        check();
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center overflow-hidden text-center">
            <AnimatePresence>
                {moment && (
                    <motion.div
                        key="shade"
                        className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgb(0_0_0/0.65),transparent_65%)]"
                        initial={{ opacity: 0 }}
                        // Lighter at midnight, so it doesn't dull the fireworks.
                        animate={{ opacity: "secondsLeft" in moment ? 1 : 0.5 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 1.2 }}
                    />
                )}
                {moment && ("secondsLeft" in moment ? <Dial key="dial" {...moment} sound={sound} /> : <Greeting key="greeting" year={moment.year} sound={sound} />)}
            </AnimatePresence>
        </div>
    );
}
