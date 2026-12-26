import type { ReactNode } from "react";
import { Minus, Square, X } from "lucide-react";
import { useIdle } from "../hooks/useIdle";
import { useOS } from "../hooks/useOS";

const IDLE_MS = 3_000;

export function TopBarButton({ label, onClick, danger, dot, children }: {
    label: string;
    onClick: () => void;
    danger?: boolean;
    /** Marks that there is something new. */
    dot?: boolean;
    children: ReactNode;
}) {
    return (
        <button
            className={`relative h-8 w-8 flex items-center justify-center rounded-md text-white/80 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${danger ? "hover:bg-rose-500/80" : "hover:bg-white/15"}`}
            onClick={onClick}
            title={label}
            aria-label={label}
        >
            {children}
            {dot && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-sky-400" />}
        </button>
    );
}

/** Top bar shared by both screens: `left` stays visible, the buttons hide while idle. */
export default function TopBar({ left, children }: { left: ReactNode; children: ReactNode }) {
    const api = window.electronAPI;
    const isIdle = useIdle(IDLE_MS);
    const os = useOS();

    return (
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 py-3 drag select-none z-20">
            {left}

            {/* Hidden while idle, but still reachable by keyboard. */}
            <div className={`flex items-center gap-1 rounded-lg bg-black/60 p-1 backdrop-blur-md no-drag transition-opacity duration-500 has-[:focus-visible]:opacity-100 ${isIdle ? "opacity-0" : "opacity-100"}`}>
                {children}

                {/* macOS has its own window buttons. */}
                {os !== "macOS" && (
                    <>
                        <div className="mx-1 h-4 w-px bg-white/20" />
                        <TopBarButton label="Minimize" onClick={() => api?.windowMinimize?.()}>
                            <Minus className="h-4 w-4" />
                        </TopBarButton>
                        <TopBarButton label="Maximize" onClick={() => api?.windowMaximize?.()}>
                            <Square className="h-3.5 w-3.5" />
                        </TopBarButton>
                        <TopBarButton label="Close window" danger onClick={() => api?.windowClose?.()}>
                            <X className="h-4 w-4" />
                        </TopBarButton>
                    </>
                )}
            </div>
        </div>
    );
}
