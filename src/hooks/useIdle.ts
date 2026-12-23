import { useEffect, useState } from "react";

/** True once there has been no mouse or keyboard activity for `delayMs`. */
export function useIdle(delayMs: number): boolean {
    const [isIdle, setIsIdle] = useState(false);

    useEffect(() => {
        let t: ReturnType<typeof setTimeout>;
        const onActivity = () => {
            setIsIdle(false);
            clearTimeout(t);
            t = setTimeout(() => setIsIdle(true), delayMs);
        };
        const events = ["mousemove", "mousedown", "keydown"] as const;
        events.forEach((e) => window.addEventListener(e, onActivity));
        onActivity();
        return () => {
            clearTimeout(t);
            events.forEach((e) => window.removeEventListener(e, onActivity));
        };
    }, [delayMs]);

    return isIdle;
}
