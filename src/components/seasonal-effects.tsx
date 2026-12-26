import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { createScene } from "../lib/particles";
import { effectFor, isNewYearParty, type Effect, type EffectSetting } from "../lib/season";

const CHECK_DATE_MS = 60_000;
// Slow movement looks the same at half the frames, and costs half as much.
const FRAME_MS = 1000 / 30;

/** Things that glow need a darker wallpaper to show up. */
const DIMMED: Partial<Record<Effect, string>> = {
    fireworks: "bg-black/60",
    fireflies: "bg-black/40",
    embers: "bg-black/40",
};

/** Falling snow and the like. Fills its parent, behind anything that comes after it. */
export default function SeasonalEffects({ setting }: { setting: EffectSetting }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const reducedMotion = useReducedMotion();
    const [seasonal, setSeasonal] = useState(() => effectFor(new Date()));

    useEffect(() => {
        const timer = setInterval(() => setSeasonal(effectFor(new Date())), CHECK_DATE_MS);
        return () => clearInterval(timer);
    }, []);

    const effect = setting === "auto" ? seasonal : setting === "off" ? null : setting;
    const isShown = effect !== null && !reducedMotion;

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (!isShown || !canvas || !ctx) return;

        const scene = createScene(effect, () => isNewYearParty(new Date()));
        let frame = 0;
        let last = performance.now();

        // The browser stops asking for frames while the window is hidden.
        const draw = (now: number) => {
            frame = requestAnimationFrame(draw);
            if (now - last < FRAME_MS - 2) return;
            // After a pause, carry on from the same place instead of jumping.
            const dt = Math.min((now - last) / 1000, 0.1);
            last = now;

            const ratio = Math.min(devicePixelRatio, 2);
            const width = Math.round(canvas.clientWidth * ratio);
            const height = Math.round(canvas.clientHeight * ratio);
            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
            }
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
            scene(ctx, canvas.clientWidth, canvas.clientHeight, dt);
        };
        frame = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(frame);
    }, [effect, isShown]);

    if (!isShown) return null;
    return <canvas ref={canvasRef} aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${DIMMED[effect] ?? ""}`} />;
}
