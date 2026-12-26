import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const COUNT_FROM_S = 60;
const GREETING_S = 60;
const TICK_MS = 200;
const IDLE_CHECK_MS = 30_000;

type Moment = { secondsLeft: number } | { year: number } | null;

function momentAt(now: Date): Moment {
    const year = now.getFullYear();
    const secondsLeft = Math.ceil((new Date(year + 1, 0, 1).getTime() - now.getTime()) / 1000);
    if (secondsLeft <= COUNT_FROM_S) return { secondsLeft };
    const sinceNewYear = (now.getTime() - new Date(year, 0, 1).getTime()) / 1000;
    return sinceNewYear < GREETING_S ? { year } : null;
}

/** Counts down the last minute of the year, then wishes a happy new one. */
export default function NewYearCountdown() {
    const [moment, setMoment] = useState<Moment>(() => momentAt(new Date()));

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        const check = () => {
            const next = momentAt(new Date());
            setMoment((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
            timer = setTimeout(check, next ? TICK_MS : IDLE_CHECK_MS);
        };
        check();
        return () => clearTimeout(timer);
    }, []);

    const isLastTen = moment && "secondsLeft" in moment && moment.secondsLeft <= 10;

    return (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center text-center text-white [text-shadow:0_2px_24px_rgb(0_0_0/0.8)]">
            <AnimatePresence mode="popLayout">
                {moment && (
                    <motion.p
                        // Only the last ten seconds jump in one by one.
                        key={"year" in moment ? "greeting" : isLastTen ? moment.secondsLeft : "counting"}
                        className={`font-bold tabular-nums ${isLastTen ? "text-[12rem] leading-none" : "text-7xl"}`}
                        initial={{ opacity: 0, scale: 1.4 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                    >
                        {"year" in moment ? `Happy New Year ${moment.year}!` : moment.secondsLeft}
                    </motion.p>
                )}
            </AnimatePresence>
        </div>
    );
}
